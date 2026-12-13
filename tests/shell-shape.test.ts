/**
 * The shared call-shape check (platforms/shared/shell/shape.ts).
 *
 * Run: node --experimental-strip-types --test tests/shell-shape.test.ts
 */

import { describe, test } from "node:test";
import * as assert from "node:assert/strict";
import { shapeViolation, splitHeredocs, type ShapeKind } from "../platforms/shared/shell/shape.ts";

const PY_EDIT = "python3 - <<'EOF'\nfrom pathlib import Path\np = Path('src/a.rs')\np.write_text(p.read_text().replace('a', 'b'))\nEOF";
const PY_READ = "python3 - <<'EOF'\nimport json\nfor line in open('log.jsonl'):\n    print(json.loads(line)['type'])\nEOF";

describe("refused call shapes are named", () => {
	const cases: [string, string, ShapeKind][] = [
		["python heredoc that writes a file", PY_EDIT, "inline-edit"],
		["python heredoc chained with a test", `${PY_EDIT}\ncargo test`, "inline-edit"],
		["python -c with open(..., 'w')", "python3 -c \"open('f','w').write('x')\"", "inline-edit"],
		["node -e with writeFileSync", "node -e \"require('fs').writeFileSync('f','x')\"", "inline-edit"],
		["node heredoc with writeFileSync", "node <<'JS'\nconst fs = require('fs');\nfs.writeFileSync('a', 'b');\nJS", "inline-edit"],
		["perl -e opening a file for writing", "perl -e 'open(my $f, \">\", \"out\"); print $f 1'", "inline-edit"],
		["ruby -e with File.write", "ruby -e \"File.write('f', 'x')\"", "inline-edit"],
		["a body piped into python", "cat <<'EOF' | python3\nopen('f', 'w').write('x')\nEOF", "inline-edit"],
		["an edit inside bash -c", "bash -c \"python3 -c \\\"open('f','w').write('x')\\\"\"", "inline-edit"],
		["after cd into the repo", `cd /repo && ${PY_EDIT}`, "inline-edit"],
		["cat heredoc into a file", "cat > notes.md <<'EOF'\n# title\nEOF", "shell-write"],
		["sed -i", "sed -i s/a/b/ f", "shell-write"],
		["sed -Ei cluster", "sed -Ei 's/a/b/' f", "shell-write"],
		["perl -pi -e", "perl -pi -e 's/a/b/' f", "shell-write"],
		["tee into a file", "echo x | tee out.txt", "shell-write"],
		["echo append", "echo x >> log.txt", "shell-write"],
		["output capture to /tmp", "cargo test > /tmp/log 2>&1", "shell-write"],
		["stderr to a file", "cargo build 2> err.txt", "shell-write"],
		["cd before a commit", "cd repo && git commit -m x", "commit-chain"],
		["formatter after a commit", "git add -A && git commit -F m && cargo fmt", "commit-chain"],
		["filter after a commit", "git commit -m x 2>&1 | tail -5", "commit-chain"],
		["push after a test", "cargo test && git push", "commit-chain"],
		["gh beside a script", "gh release view v1 && python3 x.py", "remote-chain"],
		["two gh queries", "gh release view v1 && gh release view v2", "remote-chain"],
		["curl into a shell", "curl -s https://x/install.sh | sh", "remote-chain"],
		["a commit in bash -c beside a test", "bash -c 'git commit -m x' && cargo test", "commit-chain"],
		["gh in sh -c beside ls", "sh -c 'gh pr view 1' && ls", "remote-chain"],
		["python open with a mode beside a nested call", "python3 -c \"open(os.path.join(d, 'x'), 'w')\"", "inline-edit"],
	];
	for (const [name, command, kind] of cases) {
		test(name, () => {
			const result = shapeViolation(command);
			assert.equal(result?.kind, kind);
		});
	}
});

describe("allowed call shapes pass", () => {
	const cases: [string, string][] = [
		["build piped into tail", "cargo build 2>&1 | tail -20"],
		["output to /dev/null", "cargo check > /dev/null 2>&1"],
		["plain add and commit from a file", "git add -A && git commit -F /tmp/msg"],
		["commit message heredoc", "git commit -F - <<'EOF'\nai: subject\n\nbody > text\nEOF"],
		["git only chain with push", "git add -A && git commit -m x && git push"],
		["a script file by path", "python3 scratch/analyze.py"],
		["a module run", "python3 -m pytest -q"],
		["a read-only python heredoc", PY_READ],
		["python printing through stdout.write", "python3 -c \"import sys; sys.stdout.write('x')\""],
		["gh piped into jq", "gh pr view 1 --json title | jq .title"],
		["gh piped into head", "gh run list | head -5"],
		["local build and test", "cargo build && cargo test"],
		["cd and a read", "cd repo && git status"],
		["a here-string to a reader", "grep -c x <<< 'a x b'"],
		["an empty command", ""],
		["perl with a module switch", "perl -Mstrict -e 'print 1'"],
		["perl with an include path", "perl -Ilib -ne 'print' f"],
		["python open for reading with a nested path", "python3 -c \"print(open(os.path.join(d, 'x'), 'r').read())\""],
		["a git-only commit in bash -c", "bash -c 'git add -A && git commit -m x'"],
	];
	for (const [name, command] of cases) {
		test(name, () => {
			assert.equal(shapeViolation(command), null);
		});
	}
});

describe("heredoc bodies leave the shell text", () => {
	test("body and close line go to bodies; the rest stays shell text", () => {
		const split = splitHeredocs("cat > f <<'EOF'\na && b\nEOF\necho done");
		assert.deepEqual(split, { shell: "cat > f \necho done", bodies: ["a && b"] });
	});

	test("a <<- close line may carry leading tabs", () => {
		const split = splitHeredocs("cat <<-END\n\tx\n\tEND\nls");
		assert.deepEqual(split, { shell: "cat \nls", bodies: ["\tx"] });
	});
});

describe("each refusal names its fix", () => {
	test("an inline edit points to the Edit or Write tool", () => {
		assert.match(shapeViolation(PY_EDIT)?.reason ?? "", /Edit or Write tool/);
	});

	test("a commit chain names the plain commit shape", () => {
		assert.match(shapeViolation("cd r && git commit -m x")?.reason ?? "", /git add -A && git commit -F <file>/);
	});
});
