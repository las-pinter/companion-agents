/**
 * The Kiro review brief: what the ca-reviewer sub-agent is asked to review.
 *
 *   node review.ts ["<scope>"] [--scope=..] [--task=..] [--decisions=..]
 *                   [--cwd=..] [--home=..] [--notes=..]
 *
 * The output is the reviewer task. The companion passes it verbatim to the
 * `ca-reviewer` sub-agent; the reviewer reads the change from git itself.
 *
 * The three fields and their derivation are shared with the Pi adapter. This
 * file only reads the Kiro repository, the notes tree, and git.
 */

import { homedir } from "node:os";
import { pathToFileURL } from "node:url";
import { NO_VALUE, parseReviewArgs, prepareBrief, promptForBrief, type Brief, type BriefInput, type GitRun } from "../../shared/review/brief.ts";
import { projectDir } from "../../shared/notes/notes-paths.ts";
import { git } from "./change.ts";
import { option } from "../../shared/argv.ts";

/** The brief and the notes for the author. */
export interface ReviewBrief {
	brief: Brief;
	/** One line per fact the author should hear: dropped text, derived fields. */
	notes: string[];
}

/** Ask git in the repository for the shared brief builder. */
function runGit(cwd: string): GitRun {
	return async (args) => {
		const result = git(cwd, args);
		return { code: result.status, stdout: result.stdout };
	};
}

/** Build the brief from the author's input and the project notes. */
export async function buildReviewBrief(
	input: BriefInput,
	options: { cwd: string; notesDir: string; dropped?: string },
): Promise<ReviewBrief> {
	const prepared = await prepareBrief(input, { notesDir: options.notesDir, git: runGit(options.cwd), dropped: options.dropped });
	return { brief: prepared.brief, notes: prepared.notes };
}

/** The reviewer task: the shared prompt. */
export function reviewerTask(brief: ReviewBrief): string {
	return promptForBrief(brief.brief, "Kiro");
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
	const args = process.argv.slice(2);
	const positional = args.filter((value) => !value.startsWith("--")).join(" ").trim();
	// A labelled argument is parsed into fields; a bare one stays raw so the
	// shared builder cuts it once and can name what it dropped.
	const labelled = /(^|\s)(scope|task|decisions)=/.test(positional);
	const parsed =
		positional === ""
			? { input: {} as BriefInput, dropped: "" }
			: labelled
				? parseReviewArgs(positional)
				: { input: { scope: positional } as BriefInput, dropped: "" };
	const input: BriefInput = { ...parsed.input };
	const scope = option("scope", process.argv);
	const task = option("task", process.argv);
	const decisions = option("decisions", process.argv);
	if (scope !== undefined) input.scope = scope;
	if (task !== undefined) input.task = task;
	if (decisions !== undefined) input.decisions = decisions;
	const cwd = option("cwd", process.argv) ?? process.cwd();
	const home = option("home", process.argv) ?? homedir();
	const notesDir = option("notes", process.argv) ?? projectDir(cwd, home);
	const brief = await buildReviewBrief(input, { cwd, notesDir, dropped: parsed.dropped });
	for (const note of brief.notes) process.stderr.write(`companion-agents: ${note}\n`);
	if (brief.brief.task === NO_VALUE) process.stderr.write("companion-agents: the brief names no task\n");
	process.stdout.write(`${reviewerTask(brief)}\n`);
}
