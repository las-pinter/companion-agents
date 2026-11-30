/**
 * The task notes log cap and rotation (platforms/shared/notes/task-log.ts).
 *
 * A `## Log` over 100 non-blank lines folds its oldest whole entries into
 * `<name>.history.md` until 50 lines remain, and leaves one pointer. The
 * fold moves whole entries, keeps the archive in order, and never loses an
 * entry to a failed write.
 *
 * Run: node --experimental-strip-types --test tests/task-log.test.ts
 */

import { describe, test } from "node:test";
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {
	LOG_CAP,
	LOG_FLOOR,
	OLDER_PREFIX,
	archiveText,
	foldTaskLog,
	historyPath,
	isHistoryPath,
	rotateTaskLog,
	rotateTaskLogQuietly,
} from "../platforms/shared/notes/task-log.ts";

function withTemp(fn: (root: string) => void): void {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "companion-agents-task-log-"));
	try {
		fn(root);
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
}

/** One entry: a bullet and its indented continuation lines. */
function entry(label: string, lines = 4): string {
	return [`- ${label}`, ...Array.from({ length: lines - 1 }, (_, index) => `  detail ${index + 1}`)].join("\n");
}

function taskText(entries: string[], after = ""): string {
	return `# Task\n\n- **Status:** open\n\n## Plan\n\n- [ ] step\n\n## Log\n\n${entries.join("\n")}\n${after}`;
}

/** The `## Log` body of a task notes text. */
function logBody(text: string): string {
	const match = /^##[ \t]+Log[ \t]*\n([\s\S]*?)(?=^##[ \t]|(?![\s\S]))/m.exec(text);
	return match ? match[1] : "";
}

function nonBlank(text: string): number {
	return text.split("\n").filter((line) => line.trim() !== "").length;
}

const TODAY = new Date(2026, 10, 30);

describe("task log: paths", () => {
	test("the history file sits beside the task notes", () => {
		assert.equal(historyPath("/n/tasks/2026-01-01-x.md"), "/n/tasks/2026-01-01-x.history.md");
		assert.equal(isHistoryPath("/n/tasks/2026-01-01-x.history.md"), true);
		assert.equal(isHistoryPath("/n/tasks/2026-01-01-x.md"), false);
	});
});

describe("task log: the fold", () => {
	const options = { archiveName: "x.history.md", today: TODAY };

	test("a log at or under the cap does not move", () => {
		const atCap = taskText(Array.from({ length: 25 }, (_, index) => entry(`e${index}`)));
		assert.equal(nonBlank(logBody(atCap)), LOG_CAP);
		assert.equal(foldTaskLog(atCap, options), null);
	});

	test("an over-cap log folds whole entries to the floor and leaves one pointer", () => {
		const text = taskText(Array.from({ length: 30 }, (_, index) => entry(`e${index}`)));
		const folded = foldTaskLog(text, options);
		assert.ok(folded);
		assert.equal(folded.count, 18);
		assert.equal(folded.remaining, 12);
		assert.equal(nonBlank(logBody(folded.text)), LOG_FLOOR - 1);
		assert.match(folded.text, /- Older entries: 18 folded to `x\.history\.md` on 2026-11-30\./);
		assert.ok(!folded.text.includes("- e0\n"));
		assert.ok(folded.text.includes("- e18\n"));
		assert.equal(nonBlank(logBody(folded.text)), 1 + 12 * 4);
		assert.ok(folded.entries.indexOf("- e0") < folded.entries.indexOf("- e17"));
	});

	test("a long entry moves whole and keeps its continuation lines", () => {
		const entries = [entry("long", 10), ...Array.from({ length: 29 }, (_, index) => entry(`e${index}`))];
		const folded = foldTaskLog(taskText(entries), options);
		assert.ok(folded);
		assert.ok(folded.entries.includes("  detail 9"));
		assert.ok(!folded.text.includes("  detail 9"));
	});

	test("a second fold replaces the pointer instead of counting it as an entry", () => {
		const first = foldTaskLog(taskText(Array.from({ length: 30 }, (_, index) => entry(`e${index}`))), options);
		assert.ok(first);
		const grown = first.text.replace(/\n$/, "") + "\n" + Array.from({ length: 30 }, (_, index) => entry(`f${index}`)).join("\n") + "\n";
		const second = foldTaskLog(grown, options);
		assert.ok(second);
		assert.equal(second.count, 30);
		assert.equal(second.remaining, 12);
		assert.equal(second.text.split(OLDER_PREFIX).length - 1, 1);
		assert.match(second.text, /- Older entries: 30 folded to `x\.history\.md` on 2026-11-30\./);
		assert.ok(second.entries.includes("- e18"));
		assert.ok(!second.entries.includes(OLDER_PREFIX));
		assert.ok(second.text.includes("- f18"));
	});

	test("folding the folded text again changes nothing", () => {
		const folded = foldTaskLog(taskText(Array.from({ length: 30 }, (_, index) => entry(`e${index}`))), options);
		assert.ok(folded);
		assert.equal(foldTaskLog(folded.text, options), null);
	});

	test("a custom cap and floor fold to the floor", () => {
		const text = taskText(Array.from({ length: 4 }, (_, index) => entry(`e${index}`, 3)));
		const folded = foldTaskLog(text, { ...options, cap: 10, floor: 5 });
		assert.ok(folded);
		assert.equal(folded.count, 3);
		assert.equal(folded.remaining, 1);
		assert.equal(nonBlank(logBody(folded.text)), 1 + 3);
	});

	test("a missing section or a preface before the first bullet does not fold", () => {
		assert.equal(foldTaskLog("# Task\n\n## Plan\n\n- [ ] step\n", options), null);
		const preface = `# Task\n\n## Log\n\nIntro line\n\n${Array.from({ length: 40 }, (_, index) => entry(`e${index}`)).join("\n")}\n`;
		assert.equal(foldTaskLog(preface, options), null);
	});
});

describe("task log: the archive", () => {
	test("the first fold writes the header; a later fold appends", () => {
		const first = archiveText("", "- e0\n- e1", "Task", "2026-01-01-task.md");
		assert.equal(first, "# Task — history\n\nOlder entries folded out of `2026-01-01-task.md`. Oldest first.\n\n- e0\n- e1\n");
		const second = archiveText(first, "- e2", "Task", "2026-01-01-task.md");
		assert.ok(second.endsWith("- e1\n\n- e2\n"));
	});
});

describe("task log: the rotation", () => {
	test("the history file is written beside the task and the hot log is bounded", () => {
		withTemp((root) => {
			const task = path.join(root, "2026-01-01-task.md");
			const text = taskText(Array.from({ length: 30 }, (_, index) => entry(`e${index}`)));
			fs.writeFileSync(task, text);
			const result = rotateTaskLog(task, { today: TODAY });
			assert.ok(result);
			assert.equal(result.folded, 18);
			assert.equal(result.archive, historyPath(task));

			const archive = fs.readFileSync(historyPath(task), "utf8");
			assert.match(archive, /^# Task — history\n\nOlder entries folded out of `2026-01-01-task\.md`\. Oldest first\./);
			assert.ok(archive.indexOf("- e0") < archive.indexOf("- e17"));
			const hot = fs.readFileSync(task, "utf8");
			assert.ok(!hot.includes("- e0\n"));
			assert.ok(hot.includes("- e18\n"));
			assert.match(hot, /- Older entries: 18 folded to `2026-01-01-task\.history\.md` on 2026-11-30\./);
			assert.equal(rotateTaskLog(task, { today: TODAY }), null);
		});
	});

	test("an existing archive keeps its text and gains the folded entries", () => {
		withTemp((root) => {
			const task = path.join(root, "t.md");
			fs.writeFileSync(task, taskText(Array.from({ length: 30 }, (_, index) => entry(`e${index}`))));
			const archive = historyPath(task);
			fs.writeFileSync(archive, "# Older\n\n- old entry\n");
			assert.ok(rotateTaskLog(task, { today: TODAY }));
			const text = fs.readFileSync(archive, "utf8");
			assert.ok(text.startsWith("# Older\n\n- old entry\n"));
			assert.ok(text.includes("- e0"));
		});
	});

	test("a failed task write leaves the task unchanged; the archive keeps the entries", () => {
		withTemp((root) => {
			const task = path.join(root, "t.md");
			const text = taskText(Array.from({ length: 30 }, (_, index) => entry(`e${index}`)));
			fs.writeFileSync(task, text);
			let writes = 0;
			assert.throws(() =>
				rotateTaskLog(task, {
					today: TODAY,
					write: (file, content) => {
						writes += 1;
						if (writes === 2) throw new Error("disk full");
						fs.writeFileSync(file, content);
					},
				}),
			);
			assert.equal(fs.readFileSync(task, "utf8"), text);
			assert.ok(fs.readFileSync(historyPath(task), "utf8").includes("- e0"));
		});
	});

	test("a fold failure is reported and never thrown", () => {
		withTemp((root) => {
			const task = path.join(root, "t.md");
			const text = taskText(Array.from({ length: 30 }, (_, index) => entry(`e${index}`)));
			fs.writeFileSync(task, text);
			const original = process.stderr.write;
			let reported = "";
			process.stderr.write = ((chunk: string | Uint8Array) => {
				reported += String(chunk);
				return true;
			}) as typeof process.stderr.write;
			try {
				assert.equal(
					rotateTaskLogQuietly(task, {
						today: TODAY,
						write: () => {
							throw new Error("disk full");
						},
					}),
					null,
				);
			} finally {
				process.stderr.write = original;
			}
			assert.match(reported, /task log fold skipped: disk full/);
			assert.equal(fs.readFileSync(task, "utf8"), text);
		});
	});

	test("a missing task file is a no-op", () => {
		withTemp((root) => {
			assert.equal(rotateTaskLog(path.join(root, "missing.md"), { today: TODAY }), null);
		});
	});
});
