/**
 * Session facts for `/retro`.
 *
 * The retro is print-only: it writes nothing durable. This module gathers what
 * the session actually did — the tools it called, the files it changed, the
 * elapsed-time split, the compactions, the reviews, and every permission
 * decision — so the model can review the session against evidence instead of
 * its own memory.
 */

import { toolCalls, type EntryLike } from "../compaction/manifest.ts";

export { toolCalls };

/** One line of the decisions log. */
export interface DecisionLine {
	at?: string;
	session?: string;
	agent?: string;
	tool?: string;
	verdict?: string;
	source?: string;
	reason?: string;
	matched?: string;
}

export interface FactsInput {
	entries: EntryLike[];
	/** The decisions log lines for this session only. */
	decisions: DecisionLine[];
	/** The session log paths this session wrote, when known. */
	sessionLogs?: string[];
}

/** Parse the JSONL decisions log; a bad line is skipped, not fatal. */
export function parseDecisions(text: string): DecisionLine[] {
	const lines: DecisionLine[] = [];
	for (const line of text.split("\n")) {
		if (!line.trim()) continue;
		try {
			const parsed = JSON.parse(line) as DecisionLine;
			if (parsed && typeof parsed === "object") lines.push(parsed);
		} catch {
			// A log line is best effort: one truncated write must not break the retro.
		}
	}
	return lines;
}

/** The lines that belong to one session. */
export function sessionDecisions(lines: DecisionLine[], session: string): DecisionLine[] {
	return lines.filter((line) => line.session === session);
}

const cap = (items: string[], max: number): string[] => (items.length <= max ? items : [...items.slice(0, max), `… and ${items.length - max} more`]);

/** The cap on activities printed; the rest fold into `other`. */
export const ACTIVITY_CAP = 5;

/** One timed activity bucket. */
export interface Activity {
	/** `model`, `reviewer`, `unattributed`, or `tool <name>`. */
	label: string;
	/** Elapsed milliseconds in the bucket. */
	ms: number;
}

/** The elapsed-time split for one session. */
export interface ActivityReport {
	/** The first to last valid timestamp. */
	elapsedMs: number;
	/** The largest buckets, capped at `ACTIVITY_CAP`. */
	activities: Activity[];
	/** Milliseconds in the buckets past the cap. */
	otherMs: number;
}

/** A timestamp in milliseconds, or null when it is missing or unreadable. */
function msOf(value: unknown): number | null {
	if (typeof value === "number" && Number.isFinite(value)) return value;
	if (typeof value !== "string" || value === "") return null;
	const ms = Date.parse(value);
	return Number.isNaN(ms) ? null : ms;
}

/** The bucket a gap belongs to, from the entry it ends at. */
function bucketOf(entry: EntryLike): { key: string; label: string } {
	if (entry.customType === "companion-agents:review" || entry.customType === "companion-agents:review-end") {
		return { key: "reviewer", label: "reviewer" };
	}
	if (entry.customType === "companion-agents:review-start") return { key: "model", label: "model" };
	if (entry.type === "message" && entry.message?.role === "toolResult") {
		const name = typeof entry.message.toolName === "string" && entry.message.toolName !== "" ? entry.message.toolName : "tool";
		return { key: `tool:${name}`, label: `tool ${name}` };
	}
	if (entry.type === "message" && entry.message?.role === "assistant") return { key: "model", label: "model" };
	return { key: "unattributed", label: "unattributed" };
}

/**
 * The elapsed-time split, or null when the entries carry fewer than two
 * increasing timestamps. A missing or bad timestamp is skipped; an
 * out-of-order one is skipped so the buckets never exceed the elapsed span.
 */
export function activityReport(entries: EntryLike[]): ActivityReport | null {
	let first: number | null = null;
	let prev: number | null = null;
	const totals = new Map<string, Activity>();
	for (const entry of entries) {
		const at = msOf(entry.timestamp);
		if (at === null) continue;
		if (prev !== null && at < prev) continue;
		if (first === null) first = at;
		if (prev !== null) {
			const bucket = bucketOf(entry);
			const total = totals.get(bucket.key) ?? { label: bucket.label, ms: 0 };
			total.ms += at - prev;
			totals.set(bucket.key, total);
		}
		prev = at;
	}
	if (first === null || prev === null || prev <= first) return null;
	const sorted = [...totals.values()].sort((a, b) => b.ms - a.ms || a.label.localeCompare(b.label));
	return {
		elapsedMs: prev - first,
		activities: sorted.slice(0, ACTIVITY_CAP).map(({ label, ms }) => ({ label, ms })),
		otherMs: sorted.slice(ACTIVITY_CAP).reduce((sum, activity) => sum + activity.ms, 0),
	};
}

/** A compact duration: `45s`, `12m 40s`, `1h 2m`. */
export function formatDuration(ms: number): string {
	const seconds = Math.max(0, Math.round(ms / 1000));
	if (seconds < 1) return "<1s";
	if (seconds < 60) return `${seconds}s`;
	const minutes = Math.floor(seconds / 60);
	const rest = seconds % 60;
	if (minutes < 60) return rest === 0 ? `${minutes}m` : `${minutes}m ${rest}s`;
	const hours = Math.floor(minutes / 60);
	const restMinutes = minutes % 60;
	return restMinutes === 0 ? `${hours}h` : `${hours}h ${restMinutes}m`;
}

/** An integer percentage of the elapsed span. */
function share(ms: number, total: number): string {
	return `${Math.round((ms / total) * 100)}%`;
}

/** A compact, honest report of what the session did. */
export function summarizeSession(input: FactsInput): string {
	const calls = toolCalls(input.entries);
	const byTool = new Map<string, number>();
	for (const call of calls) byTool.set(call.name, (byTool.get(call.name) ?? 0) + 1);
	const toolLines = [...byTool.entries()]
		.sort((a, b) => b[1] - a[1])
		.slice(0, 8)
		.map(([name, count]) => `${name} ×${count}`);

	const changed = [
		...new Set(
			calls
				.filter((call) => ["write", "edit", "patch", "apply_patch"].includes(call.name))
				.map((call) => (typeof call.arguments.path === "string" ? call.arguments.path : ""))
				.filter((path) => path !== ""),
		),
	];
	const compactions = input.entries.filter((entry) => entry.type === "compaction").length;
	const reviews = input.entries
		.filter((entry) => entry.customType === "companion-agents:review")
		.map((entry) => (entry.data as { verdict?: unknown } | undefined)?.verdict)
		.filter((verdict): verdict is string => typeof verdict === "string");

	const verdicts = new Map<string, number>();
	for (const decision of input.decisions) {
		const key = decision.verdict ?? "unknown";
		verdicts.set(key, (verdicts.get(key) ?? 0) + 1);
	}
	const notable = input.decisions
		.filter((decision) => decision.verdict === "ask" || decision.verdict === "deny")
		.map((decision) => `${decision.verdict} ${decision.tool ?? "?"} — ${decision.reason ?? ""}`);

	const lines = [
		"## Session facts",
		"",
		`- tool calls: ${calls.length}${toolLines.length ? ` (${toolLines.join(", ")})` : ""}`,
		`- files changed: ${changed.length}`,
		...cap(changed, 20).map((path) => `  - ${path}`),
	];
	const activity = activityReport(input.entries);
	if (activity) {
		lines.push(`- elapsed: ${formatDuration(activity.elapsedMs)}`);
		for (const item of activity.activities) {
			lines.push(`  - ${item.label}: ${formatDuration(item.ms)} (${share(item.ms, activity.elapsedMs)})`);
		}
		if (activity.otherMs > 0) lines.push(`  - other: ${formatDuration(activity.otherMs)} (${share(activity.otherMs, activity.elapsedMs)})`);
	}
	lines.push(
		`- compactions: ${compactions}`,
		`- independent reviews: ${reviews.length}${reviews.length ? ` (${reviews.join(", ")})` : ""}`,
		`- permission decisions: ${input.decisions.length}${input.decisions.length ? ` (${[...verdicts.entries()].map(([verdict, count]) => `${verdict} ${count}`).join(", ")})` : ""}`,
	);
	if (notable.length > 0) {
		lines.push("- asks and denials:", ...cap(notable, 10).map((line) => `  - ${line}`));
	}
	if (input.sessionLogs && input.sessionLogs.length > 0) {
		lines.push("- session logs:", ...cap(input.sessionLogs, 5).map((path) => `  - ${path}`));
	}
	return lines.join("\n");
}

/** The instruction the retro run gets on top of the facts. */
export const RETRO_INSTRUCTION = [
	"Run a blameless retro on this session, print only: what was supposed to happen, what happened, what was right and wrong, the environment findings from the seven categories, and the actions worth taking.",
	"Use the facts below as evidence. Write nothing durable: no session log, no notes, no commit.",
].join("\n");

/**
 * The retro message for an adapter that sends the facts itself: the skill
 * holds the sweep, the finding format, and the routing, so it is named first.
 */
export function retroMessage(skillFile: string, facts: string): string {
	return `Read the retro skill at ${skillFile} and follow it.\n${RETRO_INSTRUCTION}\n\n${facts}`;
}
