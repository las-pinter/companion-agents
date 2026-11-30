/**
 * The Pi adapter's post-compaction fold (platforms/pi/scripts/compaction.ts).
 *
 * The extension's `session_compact` handler calls `rotateAfterCompaction`
 * with the manifest's task notes. The task log stays bounded on Pi as it does
 * on Claude and Kiro.
 *
 * Run: node --experimental-strip-types --test tests/pi-compaction.test.ts
 */

import { describe, test } from "node:test";
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { rotateAfterCompaction } from "../platforms/pi/scripts/compaction.ts";

function withTemp(fn: (root: string) => void): void {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "companion-agents-pi-compaction-"));
	try {
		fn(root);
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
}

describe("pi compaction: the task log fold", () => {
	test("an over-cap task log folds into the history file", () => {
		withTemp((root) => {
			const task = path.join(root, "tasks", "2026-01-01-task.md");
			fs.mkdirSync(path.dirname(task), { recursive: true });
			const log = Array.from({ length: 30 }, (_, index) => [`- e${index}`, "  detail 1", "  detail 2", "  detail 3"].join("\n"));
			fs.writeFileSync(task, `# Task\n\n- **Status:** open\n\n## Log\n\n${log.join("\n")}\n`);

			const result = rotateAfterCompaction(task);
			assert.ok(result);
			assert.equal(result.folded, 18);
			const hot = fs.readFileSync(task, "utf8");
			assert.match(hot, /- Older entries: 18 folded to `2026-01-01-task\.history\.md`/);
			const archive = fs.readFileSync(path.join(root, "tasks", "2026-01-01-task.history.md"), "utf8");
			assert.ok(archive.includes("- e0\n"));
		});
	});

	test("no task notes is a no-op", () => {
		assert.equal(rotateAfterCompaction(""), null);
	});
});
