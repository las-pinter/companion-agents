#!/usr/bin/env node
// compact — compaction recovery hooks for the companion.
//
//   compact.mjs pre     PreCompact: scan the transcript, save a reload manifest,
//                       and print instructions for the summary (stdout).
//   compact.mjs post    PostCompact: keep the summary for the session log, and
//                       log one metrics line (task notes and plugin data).
//   compact.mjs reload  SessionStart (compact): send the reload list as
//                       additional context.
//
// The manifest holds the skills the session invoked, the active task notes
// file (the last one the session wrote under <project notes>/tasks/), and
// the reference documents to read again: the project rules and summary, the
// study the task notes link, the pinned documents, and other project notes
// the session read. Working source files are not reloaded.
//
// State lives in $CLAUDE_PLUGIN_DATA/compact/ (a temp folder when unset):
//   <session>.json           the reload manifest
//   <session>.summaries.md   every compact summary of the session
//   metrics.ndjson           one line per compaction, for tuning the threshold
//
// Only the companion (agent_type companion-agents:companion) gets any effect.

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { lastDistinct, MAX_SKILLS, reloadContext as sharedReloadContext, reloadFiles, summaryInstructions, toolCalls } from "../../shared/compaction/manifest.ts";
import { safeId } from "../../shared/notes/session-log.ts";
import { rotateTaskLogQuietly } from "../../shared/notes/task-log.ts";
import { projectDir } from "./notes-paths.mjs";
import { hookStartDir, readTranscript, toEntries } from "./transcript.ts";

export { readTranscript, summaryInstructions };

const AGENT_TYPE = "companion-agents:companion";
/** The skills root for the installed plugin. */
export const SKILLS_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../content/skills");

/** The state folder for compaction files. */
export function stateDir(env = process.env) {
	return join(env.CLAUDE_PLUGIN_DATA || join(tmpdir(), "companion-agents"), "compact");
}

/**
 * The Claude Code skill step. Claude Code re-attaches the invoked skills after
 * a compaction (an `invoked_skills` reminder), but not every one of them, so
 * the step stays and names the reminder as the reason to skip a file.
 */
export const CLAUDE_SKILLS_STEP =
	"2. Re-read these skills (their `SKILL.md`), except one whose full text the invoked-skills reminder after this compaction already holds:";

/**
 * True when a plugin skill runs forked (`context: fork` in its frontmatter):
 * its text ran in a subagent, never in this context, so there is nothing to
 * reload, and re-invoking it would start its work.
 */
export function isForkedSkill(name, root = SKILLS_ROOT) {
	const file = join(root, name.replace(/^companion-agents:/, ""), "SKILL.md");
	if (!existsSync(file)) return false;
	const frontmatter = /^---\n([\s\S]*?)\n---/.exec(readFileSync(file, "utf8"));
	return frontmatter !== null && /^context:\s*fork\s*$/m.test(frontmatter[1]);
}

/** The text of an entry's message content, string or blocks. */
function entryText(entry) {
	const content = entry.message?.content;
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";
	return content
		.filter((block) => block?.type === "text" && typeof block.text === "string")
		.map((block) => block.text)
		.join("\n");
}

/**
 * The skills a session invoked, in order: a `Skill` tool call, or a typed
 * `/companion-agents:<skill>` command, which Claude Code records as user text
 * with a `<command-name>` marker instead of a tool call.
 */
function skillNames(entries) {
	const names = [];
	for (const entry of entries) {
		if (entry.type === "assistant" && !entry.isSidechain && Array.isArray(entry.message?.content)) {
			for (const block of entry.message.content) {
				const skill = block?.input?.skill;
				// Only this plugin's skills have a file under content/skills; a
				// foreign Skill call is not a reload target, and re-invoking it
				// would start work.
				if (block?.type === "tool_use" && block.name === "Skill" && typeof skill === "string" && skill.startsWith("companion-agents:")) {
					names.push(skill);
				}
			}
		}
		for (const match of entryText(entry).matchAll(/<command-name>\/companion-agents:([a-z0-9-]+)<\/command-name>/g)) {
			names.push(`companion-agents:${match[1]}`);
		}
	}
	return names;
}

/**
 * The reload manifest for a transcript and a project notes folder. The task
 * notes file and the documents come from the shared choice; the skills come
 * from Claude Code's own records of them.
 */
export function buildManifest(entries, notesDir, sessionId = "") {
	const calls = toolCalls(toEntries(entries));
	const pathsOf = (names) => calls.filter((call) => names.includes(call.name) && typeof call.arguments.path === "string").map((call) => call.arguments.path);
	const skills = lastDistinct(
		skillNames(entries).filter((name) => !isForkedSkill(name)),
		MAX_SKILLS,
	);
	const files = reloadFiles(notesDir, sessionId, pathsOf(["write", "edit"]), pathsOf(["read"]));
	return { ...files, skills, scan: { entries: entries.length, toolUses: calls.length, lastReplyTokens: lastReplyTokens(entries) } };
}

/** The SessionStart (compact) context: what to reload, in order. */
export function reloadContext(manifest) {
	const skills = manifest.skills.map((name) => join(SKILLS_ROOT, name.replace(/^companion-agents:/, ""), "SKILL.md"));
	return sharedReloadContext({ taskNotes: manifest.taskNotes, skills, docs: manifest.docs }, CLAUDE_SKILLS_STEP);
}

/**
 * The context size of the last main-chain reply: its input, cache, and output
 * tokens, or null. Read at PreCompact. No compaction hook can read the
 * compact_boundary entry, because Claude Code writes it after PostCompact and
 * SessionStart (compact) have run; this count is a lower bound of the size
 * that triggered the compaction (tool results after the last reply are not in
 * it).
 */
export function lastReplyTokens(entries) {
	const reply = entries.findLast(
		(entry) => entry.type === "assistant" && !entry.isSidechain && typeof entry.message?.usage?.input_tokens === "number",
	);
	if (!reply) return null;
	const usage = reply.message.usage;
	const count = (value) => (typeof value === "number" ? value : 0);
	return count(usage.input_tokens) + count(usage.cache_read_input_tokens) + count(usage.cache_creation_input_tokens) + count(usage.output_tokens);
}

/** Append one line to the `## Log` section of a task notes file. */
export function appendLog(path, line) {
	if (!path || !existsSync(path)) return false;
	const text = readFileSync(path, "utf8");
	const entry = `- ${line}`;
	const next = /^##\s+Log\s*$/m.test(text)
		? text.replace(/^(##\s+Log\s*\n)([\s\S]*?)(?=^##\s|(?![\s\S]))/m, (_all, head, body) => `${head}${body.replace(/\s*$/, "\n")}${entry}\n`)
		: `${text.replace(/\s*$/, "\n")}\n## Log\n\n${entry}\n`;
	writeFileSync(path, next);
	return true;
}

/** "YYYY-MM-DD HH:MM" in local time. */
function stamp(date = new Date()) {
	const pad = (n) => String(n).padStart(2, "0");
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** The test seam: a `--home=<path>` hook argument, which a settings env block cannot set. */
export function homeArg(argv = process.argv) {
	const arg = argv.find((value) => value.startsWith("--home="));
	return arg ? arg.slice("--home=".length) : undefined;
}

function run(mode, input) {
	const dir = stateDir();
	mkdirSync(dir, { recursive: true });
	const id = safeId(input.session_id);
	const manifestFile = join(dir, `${id}.json`);
	const notesDir = projectDir(hookStartDir(input), homeArg());

	const sessionId = typeof input.session_id === "string" ? input.session_id : "";

	if (mode === "pre") {
		const manifest = buildManifest(readTranscript(input.transcript_path), notesDir, sessionId);
		writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
		if (manifest.scan.entries > 0 && manifest.scan.toolUses === 0) {
			process.stderr.write(
				`companion-agents: the transcript holds ${manifest.scan.entries} entries but no tool calls; the reload list may be incomplete\n`,
			);
		}
		process.stdout.write(summaryInstructions(manifest));
		return;
	}

	const manifest = existsSync(manifestFile)
		? JSON.parse(readFileSync(manifestFile, "utf8"))
		: buildManifest(readTranscript(input.transcript_path), notesDir, sessionId);

	if (mode === "post") {
		const replyTokens = manifest.scan?.lastReplyTokens ?? null;
		const tokens = replyTokens ? `, last reply ${replyTokens} tokens` : "";
		if (typeof input.compact_summary === "string" && input.compact_summary) {
			appendFileSync(join(dir, `${id}.summaries.md`), `\n## ${stamp()} (${input.trigger})\n\n${input.compact_summary.trim()}\n`);
		}
		appendFileSync(
			join(dir, "metrics.ndjson"),
			`${JSON.stringify({ at: new Date().toISOString(), session: input.session_id, trigger: input.trigger, lastReplyTokens: replyTokens, entries: manifest.scan?.entries ?? null, toolUses: manifest.scan?.toolUses ?? null, skills: manifest.skills.length, docs: manifest.docs.length })}\n`,
		);
		appendLog(manifest.taskNotes, `${stamp()} — compaction (${input.trigger}${tokens}); reload: ${manifest.skills.length} skills, ${manifest.docs.length} docs`);
		// Append first, then fold: the new line is the newest entry and stays.
		rotateTaskLogQuietly(manifest.taskNotes);
		return;
	}

	if (mode === "reload") {
		process.stdout.write(
			JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: reloadContext(manifest) } }),
		);
	}
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const input = JSON.parse(readFileSync(0, "utf8"));
	if (input.agent_type === AGENT_TYPE) run(process.argv[2], input);
}
