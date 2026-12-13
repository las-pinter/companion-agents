/**
 * Call shape: the shell call forms the companion may not send.
 *
 * The owner reviews one action per call, and an edit through the shell skips
 * the Edit tool's match check: a missed `str.replace` exits 0 and a failed
 * multi-file script leaves a half-changed tree. Four kinds are refused:
 *
 *   inline-edit   a python / node / perl / ruby program given inline (a
 *                 heredoc body, `-c`, `-e`) whose text writes a file
 *   shell-write   `sed -i`, `perl -i`, `tee`, or an output redirect to a file;
 *                 `2>&1` and `> /dev/null` change no file and pass
 *   commit-chain  `git commit` or `git push` beside any command that is not git
 *   remote-chain  `gh`, `curl`, or `wget` beside anything but a read filter
 *
 * Allowed on purpose: a quoted heredoc that feeds `git commit -F -` (one git
 * command, no file), a script file run by path (its text was shown in a Write
 * call), and local chains such as `cargo build && cargo test`.
 *
 * The write test on inline code reads words, not a program: code that builds
 * the call from parts passes. The adapters deny on a hit; a miss falls back to
 * their usual verdicts.
 */

import { basename } from "node:path";
import { gitSubcommand, PREFIX_COMMANDS, PREFIX_VALUE_OPTIONS, SHELLS } from "./gates.ts";
import { isInertFilter } from "./inert.ts";
import { writesFile } from "./scan.ts";
import { parseShellCommand } from "./shell-parse.ts";
import { shellWords } from "./shell-words.ts";

export type ShapeKind = "inline-edit" | "shell-write" | "commit-chain" | "remote-chain";

export interface ShapeViolation {
	kind: ShapeKind;
	reason: string;
}

export const SHAPE_REASONS: Record<ShapeKind, string> = {
	"inline-edit":
		"edit files with the Edit or Write tool, not an inline python, node, perl, or ruby program; to run a script, write it to a file with Write and run that file",
	"shell-write":
		"write files with the Edit or Write tool; a shell redirect to a file, tee, sed -i, and perl -i are refused, so let command output come back in the result",
	"commit-chain":
		"send git commit or git push as its own call of git commands only, such as `git add -A && git commit -F <file>`; run cd, builds, tests, and filters in separate calls",
	"remote-chain":
		"send a gh, curl, or wget command as its own call; only a pipe into jq, grep, head, tail, wc, sort, or uniq may follow it",
};

const INTERPRETERS = /^(python(\d+(\.\d+)?)?|node|perl|ruby)$/;
const REMOTE = new Set(["gh", "curl", "wget"]);
/** Flags that take inline code as their value, per interpreter family. */
const CODE_FLAGS = /^-([a-zA-Z]*[ceE]|-eval|-print)$/;

/**
 * Words in inline code that write a file. Python, Node, Perl, and Ruby forms;
 * a read-only script names none of them.
 */
const WRITE_WORDS = new RegExp(
	[
		String.raw`\.write_(text|bytes)\(`,
		// `sys.stdout.write(` prints; only a write on another object counts.
		String.raw`(?<!std(out|err))\.write\(`,
		// The mode is a top-level argument of open(): a nested call such as
		// `join(d, 'x')` is read as one unit, so its strings are not a mode.
		String.raw`\bopen\((?:[^()]|\([^()]*\))*?,\s*(mode\s*=\s*)?['"][wax]b?\+?['"]\s*[,)]`,
		String.raw`\.open\(\s*['"][wax]`,
		String.raw`\bshutil\.(copy|copyfile|move|rmtree)\b`,
		String.raw`\bos\.(remove|unlink|rename|replace)\(`,
		String.raw`\b(writeFileSync|writeFile|appendFileSync|appendFile|createWriteStream|copyFileSync|renameSync|rmSync|unlinkSync)\b`,
		String.raw`\bFile\.(write|open\([^)]*['"][wa])`,
		String.raw`\bIO\.write\b`,
		String.raw`\bopen\s*\(?\s*(my\s+)?\$?\w*\s*,?\s*['"]?\+?>`,
	].join("|"),
);

const MAX_DEPTH = 4;

/** A command with its heredoc bodies taken out: the shell text and the bodies. */
interface Split {
	shell: string;
	bodies: string[];
}

/**
 * Take every `<<` heredoc body out of the command. The token goes from the
 * shell text, the body lines go to `bodies`, and the close line goes too. A
 * here-string (`<<<`) stays in the shell text. A heredoc with no close line
 * keeps the rest of the command as its body.
 */
export function splitHeredocs(command: string): Split {
	const lines = command.split("\n");
	const shell: string[] = [];
	const bodies: string[] = [];
	for (let i = 0; i < lines.length; i++) {
		const { text, tokens } = heredocTokens(lines[i]);
		shell.push(text);
		for (const token of tokens) {
			const body: string[] = [];
			i++;
			while (i < lines.length) {
				const line = token.stripTabs ? lines[i].replace(/^\t+/, "") : lines[i];
				if (line === token.delimiter) break;
				body.push(lines[i]);
				i++;
			}
			bodies.push(body.join("\n"));
		}
	}
	return { shell: shell.join("\n"), bodies };
}

/** The heredoc tokens on one line, outside quotes, and the line without them. */
function heredocTokens(line: string): { text: string; tokens: { delimiter: string; stripTabs: boolean }[] } {
	const tokens: { delimiter: string; stripTabs: boolean }[] = [];
	let text = "";
	let quote: "'" | '"' | null = null;
	for (let i = 0; i < line.length; i++) {
		const ch = line[i];
		if (quote) {
			if (ch === quote) quote = null;
			else if (ch === "\\" && quote === '"') text += line[i++];
			text += ch;
			continue;
		}
		if (ch === "\\") {
			text += ch + (line[i + 1] ?? "");
			i++;
			continue;
		}
		if (ch === "'" || ch === '"') {
			quote = ch;
			text += ch;
			continue;
		}
		if (ch === "<" && line[i + 1] === "<" && line[i + 2] !== "<") {
			const match = /^<<(-?)[ \t]*(?:'([^']*)'|"([^"]*)"|\\?([A-Za-z0-9_]+))/.exec(line.slice(i));
			if (match) {
				tokens.push({ delimiter: match[2] ?? match[3] ?? match[4] ?? "", stripTabs: match[1] === "-" });
				i += match[0].length - 1;
				continue;
			}
		}
		if (ch === "<" && line[i + 1] === "<" && line[i + 2] === "<") {
			text += "<<<";
			i += 2;
			continue;
		}
		text += ch;
	}
	return { text, tokens };
}

/**
 * One segment read for its program: the words after wrappers are removed. A
 * shell given a script (`bash -c '...'`) carries that script as `payload`.
 */
interface Part {
	raw: string;
	program: string;
	args: string[];
	payload: string | null;
}

function readPart(segment: string): Part {
	const words = unwrapWords(shellWords(segment.trim().replace(/^[({]\s*/, "").replace(/\s*[)}]$/, "")));
	const program = words.length > 0 ? basename(words[0]) : "";
	if (SHELLS.has(program) && /^-[a-z]*c[a-z]*$/.test(words[1] ?? "")) {
		return { raw: segment, program, args: [], payload: words[2] ?? "" };
	}
	return { raw: segment, program, args: words.slice(1), payload: null };
}

/**
 * The words without env assignments and prefix commands (`sudo`, `timeout 5`).
 * The same walk as `unwrapSegment`, kept on words so quoted code stays whole.
 */
function unwrapWords(input: string[]): string[] {
	let words = input;
	for (;;) {
		while (words.length > 0 && /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[0])) words = words.slice(1);
		const command = words.length > 0 ? basename(words[0]) : "";
		if (!PREFIX_COMMANDS.has(command)) return words;
		words = words.slice(1);
		const valued = PREFIX_VALUE_OPTIONS[command];
		while (words.length > 0 && words[0].startsWith("-")) words = words.slice(valued?.has(words[0]) ? 2 : 1);
		if (command === "timeout" && words.length > 0) words = words.slice(1);
	}
}

/** True when the interpreter words run inline code rather than a script file. */
function inlineCode(part: Part): string | null {
	for (let i = 0; i < part.args.length; i++) {
		const arg = part.args[i];
		if (CODE_FLAGS.test(arg)) return part.args[i + 1] ?? "";
		if (arg === "-") return "";
		if (!arg.startsWith("-")) return null;
	}
	// No script argument: the program reads its code from stdin.
	return "";
}

function isSedInPlace(part: Part): boolean {
	return part.args.some((arg) => (/^-[^-]/.test(arg) && arg.slice(1).includes("i")) || arg.split("=")[0] === "--in-place");
}

/**
 * True when a perl switch cluster holds `-i`. Reading stops at a switch that
 * takes the rest of the word as its value (`-Mstrict`, `-Ilib`, `-e`), so a
 * module or path name is not read as switches.
 */
function isPerlInPlace(part: Part): boolean {
	return part.args.some((arg) => {
		if (!/^-[a-zA-Z]/.test(arg)) return false;
		for (const letter of arg.slice(1)) {
			if (letter === "i") return true;
			if ("MmIeEx".includes(letter)) return false;
		}
		return false;
	});
}

function isGit(part: Part, subs: Set<string>): boolean {
	return part.program === "git" && subs.has(gitSubcommand(part.args).sub);
}

function isReadFilter(part: Part): boolean {
	if (part.program === "jq") return !part.args.some((arg) => arg === "-i" || arg === "--in-place");
	return isInertFilter(part.program, part.args);
}

/** The parts of one command and its heredoc bodies. */
function readCommand(command: string): { parts: Part[]; bodies: string[] } {
	const { shell, bodies } = splitHeredocs(command);
	const parsed = parseShellCommand(shell);
	const segments = parsed.unsupported ? [shell] : parsed.rawSegments;
	return { parts: segments.map(readPart), bodies };
}

/**
 * The parts with each shell wrapper replaced by the parts of its script, so a
 * chain test sees `bash -c 'git commit -m x' && cargo test` as git beside cargo.
 */
function flatParts(parts: Part[], depth: number): Part[] {
	return parts.flatMap((part) =>
		part.payload !== null && depth < MAX_DEPTH ? flatParts(readCommand(part.payload).parts, depth + 1) : [part],
	);
}

/** The first shape the companion may not send, or null. */
export function shapeViolation(command: string, depth = 0): ShapeViolation | null {
	const { parts, bodies } = readCommand(command);
	const hit = (kind: ShapeKind): ShapeViolation => ({ kind, reason: SHAPE_REASONS[kind] });

	// A shell given a script runs that script: read it as a command of its own.
	if (depth < MAX_DEPTH) {
		for (const part of parts) {
			const inner = part.payload ? shapeViolation(part.payload, depth + 1) : null;
			if (inner) return inner;
		}
	}

	// An interpreter that reads stdin gets any body of the command: its own
	// heredoc, or one piped in (`cat <<'EOF' | python3`).
	for (const part of parts) {
		if (!INTERPRETERS.test(part.program)) continue;
		const code = inlineCode(part);
		if (code === null) continue;
		if (WRITE_WORDS.test(code) || (code === "" && bodies.some((body) => WRITE_WORDS.test(body)))) return hit("inline-edit");
	}

	for (const part of parts) {
		if (writesFile(part.raw) || part.program === "tee") return hit("shell-write");
		if (part.program === "sed" && isSedInPlace(part)) return hit("shell-write");
		if (part.program === "perl" && isPerlInPlace(part)) return hit("shell-write");
	}

	const flat = flatParts(parts, depth);
	if (flat.some((part) => isGit(part, new Set(["commit", "push"]))) && flat.some((part) => part.program !== "git")) {
		return hit("commit-chain");
	}

	const remote = flat.filter((part) => REMOTE.has(part.program));
	if (remote.length > 0 && (remote.length > 1 || flat.some((part) => !REMOTE.has(part.program) && !isReadFilter(part)))) {
		return hit("remote-chain");
	}
	return null;
}
