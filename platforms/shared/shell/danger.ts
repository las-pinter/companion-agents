/**
 * Risky forms: the dangerous shapes of commands that are otherwise everyday
 * reads or text tools. Each adapter asks the owner before one runs, even for
 * the companion, which runs git work silently.
 *
 * The list follows the Kiro permission set (issue #46), read by words instead
 * of by glob, so `curl https://x/api-docs` is not a `-d` upload:
 *
 *   find   -exec, -execdir, -ok, -okdir, -delete, -fprint*, -fls
 *   sed    an in-place flag (-i, --in-place, a cluster such as -Ei), or a
 *          script whose `s` command carries the `e` or `w` flag
 *   awk    a program that calls system(), reads with getline, or prints into
 *          a file or a pipe (`print > $1`, `print | "cmd"`)
 *   node   -e, --eval, -p, --print, and a short cluster such as -pe
 *   xargs  running rm, mv, sh, bash, kill, chmod, chown, dd, git, or kubectl
 *   curl   an upload, a request body, a method, a file output, or a config
 *          file (-T, -d, -F, -X, -o, -O, -K and their long forms, --json)
 *   git    reflog expire, reflog delete
 *   kubectl  reading a secret: `get` with an output format, or `describe`
 *
 * A prefix (`sudo`, `timeout 5`, `env X=1`) and a `bash -c` payload are read
 * through. A command the parser cannot read is checked line by line. A
 * substitution body (`$(...)`) is not read; the gates raise that form already.
 */

import { basename } from "node:path";
import { normalizeHeredocs } from "./heredoc.ts";
import { parseShellCommand } from "./shell-parse.ts";
import { shellWords } from "./shell-words.ts";
import { gitSubcommand, PREFIX_COMMANDS, PREFIX_VALUE_OPTIONS, SHELLS } from "./gates.ts";

const MAX_DEPTH = 4;
const FIND_RISKY = /^-(exec|execdir|ok|okdir|delete|fprint|fprint0|fprintf|fls)$/;
const AWK_NAMES = new Set(["awk", "gawk", "mawk", "nawk"]);
/** `system(`, `getline`, or a `print` / `printf` into a file or a pipe, quoted target or not. */
const AWK_RISKY = /\bsystem\s*\(|\bgetline\b|\bprintf?\b[^;}]*(>|\|)/;
const NODE_RISKY = new Set(["--eval", "--print"]);
/** A short-flag word that holds `e` or `p`: `-e`, `-p`, `-pe`. */
const NODE_SHORT_RISKY = /^-[^-]*[ep]/;
const XARGS_RISKY = new Set(["rm", "mv", "sh", "bash", "kill", "chmod", "chown", "dd", "git", "kubectl"]);
/** `-K` / `--config` reads options, a body or an output included, from a file. */
const CURL_SHORT_RISKY = /[TdFXoOK]/;
const CURL_LONG_RISKY = ["--upload-file", "--data", "--form", "--request", "--output", "--remote-name", "--json", "--config"];
const KUBECTL_VALUE_OPTIONS = new Set(["-n", "--namespace", "--context", "--kubeconfig", "--cluster", "--user", "-s", "--server", "--as"]);

/** True when a sed script word is an `s` command with the `e` or `w` flag. */
function sedScriptRisky(word: string): boolean {
	const match = /^s(.)/.exec(word);
	if (!match) return false;
	const delim = match[1];
	// Walk past the pattern and the replacement, honoring backslash escapes.
	let parts = 0;
	let i = 2;
	for (; i < word.length && parts < 2; i++) {
		if (word[i] === "\\") i++;
		else if (word[i] === delim) parts++;
	}
	if (parts < 2) return false;
	return /^[gpiImM0-9]*[ew]/.test(word.slice(i));
}

/** The option name of a word, without a `=value` part. */
function longName(word: string): string {
	return word.split("=")[0];
}

/** The risky form one plain command (no prefix) makes, or null. */
function commandForm(command: string, args: string[]): string | null {
	if (command === "find") {
		const hit = args.find((arg) => FIND_RISKY.test(arg));
		return hit ? `find ${hit}` : null;
	}
	if (command === "sed") {
		if (args.some((arg) => (/^-[^-]/.test(arg) && arg.slice(1).includes("i")) || longName(arg) === "--in-place")) return "sed -i";
		if (args.some((arg) => !arg.startsWith("-") && sedScriptRisky(arg))) return "sed s///e or s///w";
		return null;
	}
	if (AWK_NAMES.has(command)) {
		return args.some((arg) => !arg.startsWith("-") && AWK_RISKY.test(arg)) ? "awk system, getline, or file output" : null;
	}
	if (command === "node") {
		const hit = args.find((arg) => NODE_RISKY.has(longName(arg)) || NODE_SHORT_RISKY.test(arg));
		return hit ? `node ${longName(hit)}` : null;
	}
	if (command === "curl") {
		const hit = args.find(
			(arg) =>
				(arg.startsWith("--") && CURL_LONG_RISKY.some((name) => longName(arg).startsWith(name))) ||
				(/^-[^-]/.test(arg) && CURL_SHORT_RISKY.test(arg.slice(1))),
		);
		return hit ? `curl ${longName(hit)}` : null;
	}
	if (command === "git") {
		const { sub, rest } = gitSubcommand(args);
		const action = rest.find((arg) => !arg.startsWith("-"));
		return sub === "reflog" && (action === "expire" || action === "delete") ? `git reflog ${action}` : null;
	}
	if (command === "kubectl") return kubectlForm(args);
	return null;
}

/** `kubectl get secret -o ...` or `kubectl describe secret`, or null. */
function kubectlForm(args: string[]): string | null {
	const words: string[] = [];
	const options: string[] = [];
	for (let i = 0; i < args.length; i++) {
		const arg = args[i];
		if (arg.startsWith("-")) {
			options.push(arg);
			if (!arg.includes("=") && KUBECTL_VALUE_OPTIONS.has(arg)) i++;
			continue;
		}
		words.push(arg);
	}
	const verb = words[0];
	const secret = words.slice(1).some((word) => /(^|,)secrets?(\/|,|$)/.test(word));
	if (!secret) return null;
	if (verb === "describe") return "kubectl describe secret";
	const output = options.some((arg) => /^-o/.test(arg) || longName(arg) === "--output");
	return verb === "get" && output ? "kubectl get secret -o" : null;
}

/** The risky form of one segment's words, reading through prefixes and `sh -c`. */
function wordsForm(input: string[], depth: number): string | null {
	let words = input;
	while (words[0] === "cd") words = words[2] === "&&" ? words.slice(3) : [];
	for (;;) {
		while (words.length > 0 && /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[0])) words = words.slice(1);
		if (words.length === 0) return null;
		const command = basename(words[0]);
		if (PREFIX_COMMANDS.has(command)) {
			words = words.slice(1);
			const valued = PREFIX_VALUE_OPTIONS[command];
			while (words.length > 0 && words[0].startsWith("-")) words = words.slice(valued?.has(words[0]) ? 2 : 1);
			if (command === "timeout" && words.length > 0) words = words.slice(1);
			if (command === "xargs" && words.length > 0 && XARGS_RISKY.has(basename(words[0]))) return `xargs ${basename(words[0])}`;
			continue;
		}
		if (SHELLS.has(command)) {
			const flag = words.findIndex((word) => /^-[a-z]*c[a-z]*$/.test(word));
			if (flag < 0 || flag + 1 >= words.length) return null;
			return depth >= MAX_DEPTH ? "a nested shell" : riskyForm(words[flag + 1], depth + 1);
		}
		return commandForm(command, words.slice(1));
	}
}

/** The first risky form a shell command holds, or null. */
export function riskyForm(command: string, depth = 0): string | null {
	const text = normalizeHeredocs(command);
	const parsed = parseShellCommand(text);
	const segments = parsed.unsupported ? text.split("\n") : parsed.segments;
	for (const segment of segments) {
		const inner = segment.trim().replace(/^[({]\s*/, "").replace(/\s*[)}]$/, "");
		const form = wordsForm(shellWords(inner), depth);
		if (form !== null) return form;
	}
	return null;
}
