/**
 * The task notes log cap and rotation.
 *
 * A task notes file keeps a bounded `## Log`: when the section passes
 * `LOG_CAP` non-blank lines, the oldest whole entries move to
 * `<name>.history.md` beside the file until `LOG_FLOOR` lines remain. The
 * history file is cold: no lookup lists it and no reload reads it.
 *
 * Each adapter calls `rotateTaskLog` from its PostCompact path. The
 * task-notes skill states the same rule, so the agent folds at append time
 * when no compaction has run. A fold moves a top-level bullet and its
 * indented continuation lines together; an entry is never cut in half.
 */

import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";

/** The line cap on the `## Log` section. */
export const LOG_CAP = 100;
/** The line floor a fold leaves behind. */
export const LOG_FLOOR = 50;
/** The prefix of the pointer line that names the archive. */
export const OLDER_PREFIX = "- Older entries: ";

/**
 * The history path beside a task notes path: `<name>.history.md`.
 *
 * The dot sits outside the kebab-case task slug alphabet, so a task named
 * `...-history.md` is never mistaken for an archive.
 */
export function historyPath(taskPath: string): string {
	return join(dirname(taskPath), `${basename(taskPath, ".md")}.history.md`);
}

/** True for a history archive path. */
export function isHistoryPath(path: string): boolean {
	return basename(path).endsWith(".history.md");
}

/** One top-level bullet and its indented continuation lines. */
export interface LogEntry {
	/** The entry text, with trailing blank lines removed. */
	text: string;
	/** Its non-blank line count. */
	lines: number;
}

interface LogSection {
	/** The text up to and including the `## Log` heading line. */
	before: string;
	/** The section body, from the heading to the next `##` heading. */
	body: string;
	/** The next section, or the empty string at end of file. */
	after: string;
}

/** Split a task notes text around its `## Log` section, or return null. */
function logSection(text: string): LogSection | null {
	const heading = /^##[ \t]+Log[ \t]*$/m.exec(text);
	if (!heading) return null;
	const lineEnd = text.indexOf("\n", heading.index + heading[0].length);
	if (lineEnd === -1) return { before: text, body: "", after: "" };
	const rest = text.slice(lineEnd + 1);
	const next = rest.search(/^##[ \t]/m);
	const end = next === -1 ? text.length : lineEnd + 1 + next;
	return { before: text.slice(0, lineEnd + 1), body: text.slice(lineEnd + 1, end), after: text.slice(end) };
}

interface ParsedLog {
	entries: LogEntry[];
	/** True when the section already holds a pointer line. */
	pointer: boolean;
	/** True when a non-blank line sits before the first bullet. */
	preamble: boolean;
}

/** The entries and pointer of a log body, oldest first. */
function parseLog(body: string): ParsedLog {
	const lines = body.split("\n");
	const firstBullet = lines.findIndex((line) => line.startsWith("- "));
	const preamble = lines.slice(0, firstBullet === -1 ? lines.length : firstBullet).some((line) => line.trim() !== "");
	const entries: LogEntry[] = [];
	let current: string[] | null = null;
	const flush = (): void => {
		if (current === null) return;
		const text = current.join("\n").replace(/\s+$/, "");
		current = null;
		if (text === "" || text.startsWith(OLDER_PREFIX)) return;
		entries.push({ text, lines: text.split("\n").filter((line) => line.trim() !== "").length });
	};
	for (const line of lines) {
		if (line.startsWith("- ")) {
			flush();
			current = [line];
		} else if (current !== null) {
			current.push(line);
		}
	}
	flush();
	return { entries, pointer: lines.some((line) => line.startsWith(OLDER_PREFIX)), preamble };
}

/** The local `YYYY-MM-DD` date of a `Date`. */
function day(date: Date): string {
	const pad = (n: number): string => String(n).padStart(2, "0");
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The task title: its first `# ` heading, or the file name. */
function taskTitle(text: string, taskPath: string): string {
	const match = /^#[ \t]+(.+)$/m.exec(text);
	return (match ? match[1] : basename(taskPath, ".md")).trim();
}

/** What a fold produced. */
export interface FoldedLog {
	/** The whole file text with the `## Log` section folded. */
	text: string;
	/** The folded entries, oldest first. */
	entries: string;
	/** How many entries moved to the archive. */
	count: number;
	/** How many entries remain in the hot log. */
	remaining: number;
}

/** The options a fold reads. */
export interface FoldOptions {
	/** The archive file name the pointer names. */
	archiveName: string;
	/** The date for the pointer. */
	today: Date;
	/** The line cap; defaults to `LOG_CAP`. */
	cap?: number;
	/** The line floor; defaults to `LOG_FLOOR`. */
	floor?: number;
}

/**
 * Fold a task notes text's log, or return null when nothing moves.
 *
 * A section with a line before the first bullet is left alone: folding
 * around a preface could split or drop it, and the task-notes format has
 * none.
 */
export function foldTaskLog(text: string, options: FoldOptions): FoldedLog | null {
	const section = logSection(text);
	if (!section) return null;
	const parsed = parseLog(section.body);
	if (parsed.preamble) return null;
	const cap = options.cap ?? LOG_CAP;
	const floor = options.floor ?? LOG_FLOOR;
	const lines = parsed.entries.reduce((total, entry) => total + entry.lines, 0) + (parsed.pointer ? 1 : 0);
	if (lines <= cap) return null;

	// The new pointer replaces the old one; without one it adds a line.
	let remaining = lines + (parsed.pointer ? 0 : 1);
	let count = 0;
	while (count < parsed.entries.length && remaining > floor) {
		remaining -= parsed.entries[count].lines;
		count += 1;
	}
	if (count === 0) return null;

	const folded = parsed.entries.slice(0, count);
	const kept = parsed.entries.slice(count);
	const pointer = `${OLDER_PREFIX}${folded.length} folded to \`${options.archiveName}\` on ${day(options.today)}.`;
	const keptText = kept.map((entry) => entry.text).join("\n\n");
	const body = `\n${pointer}\n\n${keptText ? `${keptText}\n\n` : ""}`;
	return {
		text: `${section.before}${body}${section.after}`,
		entries: folded.map((entry) => entry.text).join("\n\n"),
		count: folded.length,
		remaining: kept.length,
	};
}

/** The archive text after a fold: a new header, or the old text plus the entries. */
export function archiveText(existing: string, entries: string, title: string, taskName: string): string {
	if (existing.trim() === "") {
		return `# ${title} — history\n\nOlder entries folded out of \`${taskName}\`. Oldest first.\n\n${entries}\n`;
	}
	return `${existing.replace(/\s*$/, "\n\n")}${entries}\n`;
}

/** What a rotation did. */
export interface RotateResult {
	/** How many entries moved to the archive. */
	folded: number;
	/** The archive path. */
	archive: string;
	/** How many entries remain in the hot log. */
	remaining: number;
}

/** The options a rotation reads. */
export interface RotateOptions {
	/** The line cap; defaults to `LOG_CAP`. */
	cap?: number;
	/** The line floor; defaults to `LOG_FLOOR`. */
	floor?: number;
	/** The date for the pointer; defaults to today. */
	today?: Date;
	/** The write seam; tests replace it to prove a failed write loses nothing. */
	write?: (path: string, text: string) => void;
}

/** Fold a task notes file's log into its history file, or return null. */
export function rotateTaskLog(taskPath: string, options: RotateOptions = {}): RotateResult | null {
	if (!taskPath || !existsSync(taskPath)) return null;
	const text = readFileSync(taskPath, "utf8");
	const archive = historyPath(taskPath);
	const folded = foldTaskLog(text, {
		archiveName: basename(archive),
		today: options.today ?? new Date(),
		cap: options.cap,
		floor: options.floor,
	});
	if (!folded) return null;
	const existing = existsSync(archive) ? readFileSync(archive, "utf8") : "";
	const write = options.write ?? writeAtomic;
	// The archive lands first: a failed task write can duplicate entries on a
	// retry, never lose them.
	write(archive, archiveText(existing, folded.entries, taskTitle(text, taskPath), basename(taskPath)));
	write(taskPath, folded.text);
	return { folded: folded.count, archive, remaining: folded.remaining };
}

/**
 * Fold a task log as housekeeping.
 *
 * A failed fold must not block the caller's work: the compaction reload, the
 * session end, or the agent's turn. The error goes to stderr and the caller
 * continues; a fold is idempotent, so skipping it on error is safe.
 */
export function rotateTaskLogQuietly(taskPath: string, options: RotateOptions = {}): RotateResult | null {
	try {
		return rotateTaskLog(taskPath, options);
	} catch (error) {
		process.stderr.write(`companion-agents: task log fold skipped: ${(error as Error).message}\n`);
		return null;
	}
}

/** Write beside the target, then rename, so a reader never sees half a file. */
function writeAtomic(path: string, text: string): void {
	const temp = `${path}.tmp-${process.pid}-${Date.now()}`;
	writeFileSync(temp, text);
	renameSync(temp, path);
}
