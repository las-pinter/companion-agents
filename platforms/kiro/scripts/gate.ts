/**
 * The Kiro commit doctrine, in two hook shapes.
 *
 * The doctrine lives in `AGENTS.md`; the classification of a command into
 * history / publish / write / support / ungated lives in
 * `platforms/shared/shell/gates.ts`, shared with the Claude and Pi adapters.
 *
 *   permission (companion)  PermissionRequest: return an allow decision for git
 *                           work: a commit, a plain push, `gh pr create`.
 *                           Anything else returns no decision, so Kiro shows its
 *                           own prompt: an unmatched call is ask.
 *   pretool (reviewer)      PreToolUse: block every history, publish, or write
 *                           segment, and every risky form, the gate can see.
 *                           Reads pass.
 *   pretool (companion)     PreToolUse: block a refused call shape
 *                           (platforms/shared/shell/shape.ts: an inline script
 *                           edit, a shell file write, a commit or remote
 *                           command chained with other work). Everything else
 *                           passes to the permission hook.
 *
 * A git command is allowed only when every segment is history or an inert
 * support part; one ungated segment next to it leaves the call to Kiro's
 * prompt, exactly like the Claude doctrine. A risky form (`git reflog
 * expire`, `sed -i`, ...) is never allowed here, so the agent's `ask` rule for
 * it reaches the owner.
 */

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { pathToFileURL } from "node:url";
import { riskyForm } from "../../shared/shell/danger.ts";
import { gateCommand, insideDir, SUPPORT, UNGATED, type GateHit, type Hit } from "../../shared/shell/gates.ts";
import { shapeViolation } from "../../shared/shell/shape.ts";
import { projectDir } from "../../shared/notes/notes-paths.ts";
import { appendDecision } from "./state.ts";
import { kiroHome as resolveKiroHome, stateDir as stateDirOf } from "./paths.ts";
import { option } from "../../shared/argv.ts";

export type AgentProfile = "companion" | "reviewer";
export type Verdict = "allow" | "ask" | "deny";

/** Why the doctrine stops a reviewer's shell write or history command. */
export const HISTORY_DENY =
	"only the companion writes git history or runs a gh pr / release / run write; suggest a commit instead";
/** Why a publish command asks the owner. */
export const PUBLISH_ASK =
	"a force push or ref deletion, a gh pr / release / run write other than pr create, a git config override, or a wrapped git command needs your approval";
/** Why a risky form of an everyday command asks the owner. */
const riskyAsk = (form: string): string => `${form} can change files, run code, or send data, so it needs your approval`;
/** Why a command that is not git work asks the owner. */
export const UNGATED_ASK = "this command is not git work, so it needs your approval";
/** Why a command that mixes gated and ungated segments asks. */
const MIXED_ASK = "this command mixes a history command with another segment, so it needs your approval";

/** One gate decision. */
export interface Decision {
	verdict: Verdict;
	reason: string;
}

/** What the gate needs to decide a command. */
export interface GateContext {
	cwd: string;
	stateDir: string;
	sessionId?: string;
	/** The project notes folder, resolved lazily; a cd into it is a session directory. */
	notesDir?: () => string;
	/** The current time, injected by the tests. */
	now?: Date;
}

/** Why a gated reviewer segment is denied. */
function denyReason(hits: Hit[]): string {
	if (hits.includes("publish")) return HISTORY_DENY;
	if (hits.includes("history")) return HISTORY_DENY;
	return "this agent is read-only: it may not change files or remote state from the shell";
}

/**
 * The doctrine decision for one shell command.
 *
 * A companion write segment is ungated: the companion may write. The reviewer
 * may not.
 */
export function commandDecision(profile: AgentProfile, command: string, ctx: GateContext): Decision {
	// A cd is a session directory inside the cwd or the project notes folder.
	const notes = { path: undefined as string | undefined };
	const notesDir = (): string => (notes.path ??= ctx.notesDir ? ctx.notesDir() : "");
	const isSessionDir = (path: string): boolean => {
		if (insideDir(path, ctx.cwd)) return true;
		const dir = notesDir();
		return dir !== "" && insideDir(path, dir);
	};
	const raw = gateCommand(command, 0, { cwd: ctx.cwd, isSessionDir });
	const hits = profile === "companion" ? raw.map((hit) => (hit === "write" ? UNGATED : hit)) : raw;
	const gated = hits.filter((hit): hit is GateHit => hit !== UNGATED && hit !== SUPPORT);
	const risky = riskyForm(command);

	if (profile === "reviewer") {
		if (gated.length > 0) return { verdict: "deny", reason: denyReason(gated) };
		if (risky !== null) return { verdict: "deny", reason: `this agent is read-only: ${risky} can change files, run code, or send data` };
		return { verdict: "allow", reason: "no gated segment" };
	}

	// A refused call shape is denied before any ask: the companion's allow
	// globs (`sed *`, `cat *`, `tee *`) skip the permission prompt, so only the
	// PreToolUse hook can stop it, and the reason tells the agent what to use.
	const shape = shapeViolation(command);
	if (shape !== null) return { verdict: "deny", reason: shape.reason };
	// A risky form asks even beside git work, so the `ask` rule it matches is
	// never answered by this hook, and the owner sees which form it is.
	if (risky !== null) return { verdict: "ask", reason: riskyAsk(risky) };
	if (gated.includes("publish")) return { verdict: "ask", reason: PUBLISH_ASK };
	if (gated.length === 0) return { verdict: "ask", reason: UNGATED_ASK };
	const plainHistory = gated.every((hit) => hit === "history") && !hits.includes(UNGATED);
	if (!plainHistory) return { verdict: "ask", reason: MIXED_ASK };
	return { verdict: "allow", reason: "a git command" };
}

/** The decision for one hook event, with the event's guards applied. */
export function hookDecision(profile: AgentProfile, input: Record<string, unknown>, ctx: GateContext): Decision | null {
	const tool = typeof input.tool_name === "string" ? input.tool_name : "";
	if (tool !== "execute_bash" && tool !== "execute_pwsh") return null;
	const toolInput = input.tool_input && typeof input.tool_input === "object" ? (input.tool_input as Record<string, unknown>) : {};
	const command = typeof toolInput.command === "string" ? toolInput.command : "";
	if (!command) return null;
	return commandDecision(profile, command, ctx);
}

/** The PermissionRequest stdout for a decision; an ask is no output. */
export function permissionOutput(decision: Decision): string {
	if (decision.verdict === "allow") {
		return JSON.stringify({ hookSpecificOutput: { decision: { behavior: "allow" } } });
	}
	if (decision.verdict === "deny") {
		return JSON.stringify({ hookSpecificOutput: { decision: { behavior: "deny", message: decision.reason } } });
	}
	return "";
}

/** The PreToolUse result: exit 2 and stderr for a deny, exit 0 otherwise. */
export function preToolResult(decision: Decision): { exitCode: number; stderr: string } {
	if (decision.verdict === "deny") {
		return { exitCode: 2, stderr: `companion-agents doctrine: ${decision.reason}\n` };
	}
	return { exitCode: 0, stderr: "" };
}

/** Log the decision the way the retro reads it. */
export function logDecision(profile: AgentProfile, tool: string, command: string, decision: Decision, ctx: GateContext): void {
	if (decision.verdict === "allow" && !process.env.COMPANION_AGENTS_DEBUG) return;
	appendDecision(ctx.stateDir, {
		at: (ctx.now ?? new Date()).toISOString(),
		session: ctx.sessionId,
		agent: profile,
		tool,
		verdict: decision.verdict,
		reason: decision.reason,
		command,
	});
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
	const mode = process.argv[2];
	const profile = process.argv[3] === "reviewer" ? "reviewer" : "companion";
	const input = JSON.parse(readFileSync(0, "utf8")) as Record<string, unknown>;
	const home = option("home", process.argv) ?? homedir();
	const kiro = option("kiro-home", process.argv) ?? resolveKiroHome(process.env, home);
	const cwd = typeof input.cwd === "string" && input.cwd ? input.cwd : process.cwd();
	const ctx: GateContext = {
		cwd,
		stateDir: stateDirOf(kiro),
		sessionId: typeof input.session_id === "string" ? input.session_id : undefined,
		notesDir: () => projectDir(cwd, home),
	};
	const decision = hookDecision(profile, input, ctx);
	if (!decision) process.exit(0);
	// The companion's PreToolUse hook only blocks a refused call shape; every
	// other verdict belongs to its PermissionRequest hook, which logs it.
	if (mode === "pretool" && profile === "companion" && decision.verdict !== "deny") process.exit(0);
	const tool = typeof input.tool_name === "string" ? input.tool_name : "shell";
	const toolInput = input.tool_input && typeof input.tool_input === "object" ? (input.tool_input as Record<string, unknown>) : {};
	logDecision(profile, tool, typeof toolInput.command === "string" ? toolInput.command : "", decision, ctx);
	if (mode === "pretool") {
		const result = preToolResult(decision);
		if (result.stderr) process.stderr.write(result.stderr);
		process.exit(result.exitCode);
	}
	if (mode === "permission") {
		const output = permissionOutput(decision);
		if (output) process.stdout.write(`${output}\n`);
	}
}
