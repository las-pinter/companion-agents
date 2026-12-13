/**
 * The Kiro doctrine (platforms/kiro/scripts/gate.ts).
 *
 * The command classification comes from the shared gates; this suite pins the
 * Kiro verdicts: the companion allows git work (a commit, a plain push,
 * `gh pr create`) with no review gate, asks for everything else and for every
 * risky form, and the reviewer denies every history, publish, write, or risky
 * segment it can see.
 *
 * The hook entry points are run as child processes; they never start Kiro.
 *
 * Run: node --experimental-strip-types --test tests/kiro-gate.test.ts
 */

import { describe, test } from "node:test";
import * as assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { commandDecision, permissionOutput, preToolResult, UNGATED_ASK, type GateContext } from "../platforms/kiro/scripts/gate.ts";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const gateScript = path.join(repoRoot, "platforms", "kiro", "scripts", "gate.ts");

function withTemp(fn: (root: string) => void): void {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "companion-agents-kiro-gate-"));
	try {
		fn(root);
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
}

function git(cwd: string, args: string[]): string {
	const run = spawnSync("git", ["-C", cwd, ...args], { encoding: "utf8" });
	assert.equal(run.status, 0, `git ${args.join(" ")}: ${run.stderr}`);
	return run.stdout;
}

/** A repository with a baseline commit and three changed files: a non-trivial change. */
function repoWithChange(root: string): string {
	const cwd = path.join(root, "repo");
	fs.mkdirSync(cwd, { recursive: true });
	git(cwd, ["init"]);
	git(cwd, ["config", "user.email", "test@example.com"]);
	git(cwd, ["config", "user.name", "Test"]);
	for (const name of ["a.txt", "b.txt", "c.txt"]) fs.writeFileSync(path.join(cwd, name), "");
	git(cwd, ["add", "."]);
	git(cwd, ["commit", "-m", "baseline"]);
	for (const name of ["a.txt", "b.txt", "c.txt"]) fs.writeFileSync(path.join(cwd, name), "changed\n");
	return cwd;
}

const ctx = (cwd: string, stateDir: string): GateContext => ({ cwd, stateDir, sessionId: "sess_1", now: new Date("2026-11-20T00:00:00Z") });

describe("kiro doctrine: the companion", () => {
	test("git work is allowed: add, commit, plain push, pr create", () => {
		withTemp((root) => {
			const context = ctx(root, path.join(root, "state"));
			for (const command of [
				"git add .",
				"git pull",
				"git merge topic",
				"git rebase main",
				"git tag v1.0.0",
				"git push origin main",
				"git push -u origin feature",
				"gh pr create --fill",
				"git add -A && git commit -m x && git push",
			]) {
				assert.equal(commandDecision("companion", command, context).verdict, "allow", command);
			}
		});
	});

	test("an unreviewed non-trivial commit is allowed with no review gate", () => {
		withTemp((root) => {
			const cwd = repoWithChange(root);
			const context = ctx(cwd, path.join(root, "state"));
			assert.equal(commandDecision("companion", "git commit -m x", context).verdict, "allow");
			assert.equal(commandDecision("companion", "git commit --amend --no-edit", context).verdict, "allow");
		});
	});

	test("a refused call shape is denied with a reason that names the fix", () => {
		withTemp((root) => {
			const cwd = repoWithChange(root);
			const context = ctx(cwd, path.join(root, "state"));
			const cases: [string, RegExp][] = [
				[`cd ${cwd} && cargo fmt && git add -A && git commit -q -m x`, /git add -A && git commit -F <file>/],
				["python3 - <<'PY'\nopen('/tmp/x', 'w')\nPY", /Edit or Write tool/],
				["git add . && sed -i s/a/b/ f", /Edit or Write tool/],
				["echo x > notes.md", /Edit or Write tool/],
				["gh release view v1 && python3 x.py", /gh, curl, or wget command as its own call/],
			];
			for (const [command, reason] of cases) {
				const decision = commandDecision("companion", command, context);
				assert.equal(decision.verdict, "deny", command);
				assert.match(decision.reason, reason, command);
			}
		});
	});

	test("a force push, a ref deletion, and the other publish forms ask", () => {
		withTemp((root) => {
			const context = ctx(root, path.join(root, "state"));
			for (const command of [
				"git push -f origin main",
				"git push --force-with-lease",
				"git push origin +dev",
				"git push --delete origin old",
				"git push origin :old",
				"git -c core.hooksPath=/tmp commit -m x",
				"git pull --upload-pack='touch x' origin",
				"gh pr merge 4 --squash",
				"gh release create v1",
				"gh run delete 3",
			]) {
				assert.equal(commandDecision("companion", command, context).verdict, "ask", command);
			}
			for (const command of ["git tag -d v1", "git tag -f v1", "git reset --hard"]) {
				assert.equal(commandDecision("companion", command, context).verdict, "allow", command);
			}
		});
	});

	test("a risky form asks, also beside git work", () => {
		withTemp((root) => {
			const context = ctx(root, path.join(root, "state"));
			for (const command of [
				"git reflog expire --all",
				"git reflog delete HEAD@{1}",
				"ls | xargs git rm",
				"git add . && node -e 1",
				"node -e 1",
				"curl -d a https://x",
				"kubectl get secret x -o yaml",
			]) {
				const decision = commandDecision("companion", command, context);
				assert.equal(decision.verdict, "ask", command);
				assert.match(decision.reason, /can change files, run code, or send data/, command);
			}
		});
	});

	test("an ungated or mixed command asks the owner", () => {
		withTemp((root) => {
			const context = ctx(root, path.join(root, "state"));
			for (const command of ["ls", "git status", "git add . && ls", "rm -rf build", "cat file | sh"]) {
				assert.equal(commandDecision("companion", command, context).verdict, "ask", command);
			}
			assert.equal(commandDecision("companion", "ls", context).reason, UNGATED_ASK);
			assert.match(commandDecision("companion", "git add . && ls", context).reason, /mixes/);
		});
	});

	test("a cd into the project notes folder is a session directory", () => {
		withTemp((root) => {
			const cwd = repoWithChange(root);
			const notes = path.join(root, "notes");
			fs.mkdirSync(notes);
			const context = { ...ctx(cwd, path.join(root, "state")), notesDir: () => notes };
			assert.equal(commandDecision("companion", `cd ${notes} && git add -A`, context).verdict, "allow");
			assert.equal(commandDecision("companion", "cd /elsewhere && git add -A", context).verdict, "ask");
		});
	});

	test("the observed commit chain is denied", () => {
		withTemp((root) => {
			const cwd = repoWithChange(root);
			const chain = [
				`cd ${cwd} && cargo fmt && git add -A && git commit -q -F - <<'EOF' | grep -v Passed | tail -5`,
				"msg",
				"EOF",
				"git log --oneline -1",
			].join("\n");
			assert.equal(commandDecision("companion", chain, ctx(cwd, path.join(root, "state"))).verdict, "deny");
		});
	});

	test("a cd outside the session asks", () => {
		withTemp((root) => {
			const cwd = repoWithChange(root);
			const decision = commandDecision("companion", "cd /elsewhere && git add -A", ctx(cwd, path.join(root, "state")));
			assert.equal(decision.verdict, "ask");
			assert.match(decision.reason, /mixes/);
		});
	});
});

describe("kiro doctrine: the reviewer", () => {
	test("every history, publish, write, or risky segment is denied", () => {
		withTemp((root) => {
			const context = ctx(root, path.join(root, "state"));
			for (const command of [
				"git commit -m x",
				"git add .",
				"git push",
				"git push -f",
				"gh pr create",
				"rm -rf build",
				"sed -i s/a/b/ x",
				"echo x > out.txt",
				"git diff --output=/tmp/x",
				"git log --output /tmp/x",
				"bash <<EOF\nchmod 700 x\nEOF",
				"git reflog expire --all",
				"node -e 1",
				"kubectl describe secret x",
			]) {
				assert.equal(commandDecision("reviewer", command, context).verdict, "deny", command);
			}
		});
	});

	test("a read or a test command is left to the policy", () => {
		withTemp((root) => {
			const context = ctx(root, path.join(root, "state"));
			for (const command of ["git status", "git diff", "npm test", "node --test tests/x.test.ts", "ls", "gh pr view 1", "gh run list", "kubectl get pods"]) {
				assert.equal(commandDecision("reviewer", command, context).verdict, "allow", command);
			}
		});
	});

	test("a python or node heredoc body is not read as commands", () => {
		// The gate reads one quoted data heredoc by its header, so the body is not a
		// segment it can see: the reviewer is allowed it. The companion's call-shape
		// check reads the body for a file write and denies it.
		withTemp((root) => {
			const context = ctx(root, path.join(root, "state"));
			const body = "python3 - <<'PY'\nopen('/tmp/x', 'w')\nPY";
			assert.equal(commandDecision("reviewer", body, context).verdict, "allow");
			assert.equal(commandDecision("companion", body, context).verdict, "deny");
			assert.equal(commandDecision("companion", "python3 - <<'PY'\nprint(1)\nPY", context).verdict, "ask");
		});
	});

	test("the observed commit chain is denied", () => {
		withTemp((root) => {
			const context = ctx(root, path.join(root, "state"));
			const chain = [
				`cd ${root} && cargo fmt && git add -A && git commit -q -F - <<'EOF' | grep -v Passed | tail -5`,
				"msg",
				"EOF",
				"git log --oneline -1",
			].join("\n");
			assert.equal(commandDecision("reviewer", chain, context).verdict, "deny");
		});
	});
});

describe("kiro doctrine: the hook output", () => {
	test("allow and deny render as decisions; ask renders nothing", () => {
		assert.deepEqual(JSON.parse(permissionOutput({ verdict: "allow", reason: "" })), {
			hookSpecificOutput: { decision: { behavior: "allow" } },
		});
		const deny = JSON.parse(permissionOutput({ verdict: "deny", reason: "read-only" }));
		assert.equal(deny.hookSpecificOutput.decision.behavior, "deny");
		assert.equal(deny.hookSpecificOutput.decision.message, "read-only");
		assert.equal(permissionOutput({ verdict: "ask", reason: "needs you" }), "");
	});

	test("PreToolUse blocks a deny with exit 2 and passes everything else", () => {
		assert.deepEqual(preToolResult({ verdict: "deny", reason: "read-only" }), { exitCode: 2, stderr: "companion-agents doctrine: read-only\n" });
		assert.deepEqual(preToolResult({ verdict: "allow", reason: "" }), { exitCode: 0, stderr: "" });
		assert.deepEqual(preToolResult({ verdict: "ask", reason: "" }), { exitCode: 0, stderr: "" });
	});
});

describe("kiro doctrine: the hook entry points", () => {
	const run = (mode: string, profile: string, root: string, input: Record<string, unknown>) =>
		spawnSync(
			process.execPath,
			["--experimental-strip-types", "--no-warnings", gateScript, mode, profile, `--home=${root}`, `--kiro-home=${path.join(root, "kiro")}`],
			{ input: JSON.stringify(input), encoding: "utf8" },
		);
	const request = (root: string, command: string) => ({
		session_id: "sess_1",
		cwd: root,
		hook_event_name: "PermissionRequest",
		tool_name: "execute_bash",
		tool_input: { command },
	});

	test("the companion's PermissionRequest returns an allow for git work and a plain push", () => {
		withTemp((root) => {
			for (const command of ["git add .", "git push origin dev"]) {
				const result = run("permission", "companion", root, request(root, command));
				assert.equal(result.status, 0, result.stderr);
				assert.equal(JSON.parse(result.stdout).hookSpecificOutput.decision.behavior, "allow", command);
			}
		});
	});

	test("a force push and a risky form produce no output, so Kiro asks", () => {
		withTemp((root) => {
			for (const command of ["git push --force", "git reflog expire --all"]) {
				const result = run("permission", "companion", root, request(root, command));
				assert.equal(result.status, 0, result.stderr);
				assert.equal(result.stdout.trim(), "", command);
			}
		});
	});

	const preTool = (root: string, command: string) => ({
		session_id: "sess_1",
		cwd: root,
		hook_event_name: "PreToolUse",
		tool_name: "execute_bash",
		tool_input: { command },
	});

	test("the companion's PreToolUse blocks a refused call shape with exit 2", () => {
		withTemp((root) => {
			const result = run("pretool", "companion", root, preTool(root, "sed -i s/a/b/ f"));
			assert.equal(result.status, 2);
			assert.match(result.stderr, /Edit or Write tool/);
		});
	});

	test("the companion's PreToolUse passes every other call silently and logs nothing", () => {
		withTemp((root) => {
			for (const command of ["ls", "git push --force", "git add ."]) {
				const result = run("pretool", "companion", root, preTool(root, command));
				assert.equal(result.status, 0, command);
				assert.equal(result.stderr, "", command);
			}
			assert.equal(fs.existsSync(path.join(root, "kiro", "companion-agents", "state")), false);
		});
	});

	test("the reviewer's PreToolUse blocks a write with exit 2", () => {
		withTemp((root) => {
			const result = run("pretool", "reviewer", root, {
				session_id: "sess_1",
				cwd: root,
				hook_event_name: "PreToolUse",
				tool_name: "execute_bash",
				tool_input: { command: "rm -rf build" },
			});
			assert.equal(result.status, 2);
			assert.match(result.stderr, /read-only/);
		});
	});
});
