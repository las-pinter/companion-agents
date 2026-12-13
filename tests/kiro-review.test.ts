/**
 * The Kiro review brief (platforms/kiro/scripts/review.ts).
 *
 * The brief is built over a temporary repository and notes tree. The tests
 * never start Kiro or a model.
 *
 * Run: node --experimental-strip-types --test tests/kiro-review.test.ts
 */

import { describe, test } from "node:test";
import * as assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { buildReviewBrief, reviewerTask } from "../platforms/kiro/scripts/review.ts";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const reviewScript = path.join(repoRoot, "platforms", "kiro", "scripts", "review.ts");

function withTemp(fn: (root: string) => void): void {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "companion-agents-kiro-review-"));
	try {
		fn(root);
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
}

function git(cwd: string, args: string[]): void {
	const run = spawnSync("git", ["-C", cwd, ...args], { encoding: "utf8" });
	assert.equal(run.status, 0, `git ${args.join(" ")}: ${run.stderr}`);
}

/** A repository with a baseline commit and three changed files. */
function repoWithChange(root: string): string {
	const cwd = path.join(root, "repo");
	fs.mkdirSync(cwd, { recursive: true });
	git(cwd, ["init"]);
	git(cwd, ["config", "user.email", "test@example.com"]);
	git(cwd, ["config", "user.name", "Test"]);
	for (const name of ["a.txt", "b.txt", "c.txt"]) fs.writeFileSync(path.join(cwd, name), "");
	git(cwd, ["add", "."]);
	git(cwd, ["commit", "-m", "baseline work"]);
	for (const name of ["a.txt", "b.txt", "c.txt"]) fs.writeFileSync(path.join(cwd, name), "changed\n");
	return cwd;
}

/** A notes tree with one study in progress. */
function notesWithStudy(root: string): string {
	const notes = path.join(root, "notes");
	const study = path.join(notes, "studies", "2026-11-20-kiro");
	fs.mkdirSync(study, { recursive: true });
	fs.writeFileSync(path.join(study, "status.md"), "# Kiro Port — Status\n\n- **Next action:** finish the review flow\n");
	fs.writeFileSync(
		path.join(notes, "studies", "index.md"),
		"| Study | Stage | Updated | Path |\n|-------|-------|---------|------|\n| Kiro Port | in-progress | 2026-11-20 | `studies/2026-11-20-kiro/` |\n",
	);
	return notes;
}

describe("kiro review: the brief", () => {
	test("the study in progress fills the task and the decisions file", async () => {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), "companion-agents-kiro-review-"));
		try {
			const cwd = repoWithChange(root);
			const notes = notesWithStudy(root);
			const brief = await buildReviewBrief({}, { cwd, notesDir: notes });
			assert.equal(brief.brief.scope, "the uncommitted change in this repository");
			assert.equal(brief.brief.task, "Kiro Port - finish the review flow");
			assert.equal(brief.brief.decisions, path.join(notes, "studies", "2026-11-20-kiro", "study.md"));
			const task = reviewerTask(brief);
			assert.match(task, /^Scope: the uncommitted change in this repository$/m);
			assert.match(task, /^Task: Kiro Port - finish the review flow$/m);
			assert.match(task, new RegExp(`^Decisions: .*study\\.md$`, "m"));
			assert.doesNotMatch(task, /Change key:/);
			assert.match(task, /Note for Kiro/);
		} finally {
			fs.rmSync(root, { recursive: true, force: true });
		}
	});

	test("a named field is kept, none included", async () => {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), "companion-agents-kiro-review-"));
		try {
			const cwd = repoWithChange(root);
			const notes = notesWithStudy(root);
			const brief = await buildReviewBrief({ scope: "HEAD~1", task: "cutover", decisions: "none" }, { cwd, notesDir: notes });
			assert.equal(brief.brief.scope, "HEAD~1");
			assert.equal(brief.brief.task, "cutover");
			assert.equal(brief.brief.decisions, "none");
		} finally {
			fs.rmSync(root, { recursive: true, force: true });
		}
	});

	test("author text that is not a scope is cut and named back", async () => {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), "companion-agents-kiro-review-"));
		try {
			const cwd = repoWithChange(root);
			const notes = notesWithStudy(root);
			const brief = await buildReviewBrief({ scope: "main Check: the tests pass" }, { cwd, notesDir: notes });
			assert.equal(brief.brief.scope, "main");
			assert.ok(brief.notes.some((note) => /ignored brief text: "Check: the tests pass"/.test(note)));
		} finally {
			fs.rmSync(root, { recursive: true, force: true });
		}
	});

	test("with no study, an empty scope names no task", async () => {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), "companion-agents-kiro-review-"));
		try {
			const cwd = repoWithChange(root);
			const brief = await buildReviewBrief({}, { cwd, notesDir: path.join(root, "empty-notes") });
			assert.equal(brief.brief.task, "none");
			assert.equal(brief.brief.decisions, "none");
		} finally {
			fs.rmSync(root, { recursive: true, force: true });
		}
	});

	test("the CLI prints the reviewer task and its warnings", () => {
		withTemp((root) => {
			const cwd = repoWithChange(root);
			const notes = notesWithStudy(root);
			const run = spawnSync(
				process.execPath,
				["--experimental-strip-types", "--no-warnings", reviewScript, "main Check: the tests pass", `--cwd=${cwd}`, `--notes=${notes}`],
				{ encoding: "utf8" },
			);
			assert.equal(run.status, 0, run.stderr);
			assert.match(run.stdout, /^Scope: main$/m);
			assert.match(run.stdout, /Note for Kiro/);
			assert.match(run.stderr, /ignored brief text/);
		});
	});

	test("the CLI with no scope names the uncommitted change", () => {
		withTemp((root) => {
			const cwd = repoWithChange(root);
			const notes = notesWithStudy(root);
			const run = spawnSync(
				process.execPath,
				["--experimental-strip-types", "--no-warnings", reviewScript, `--cwd=${cwd}`, `--notes=${notes}`],
				{ encoding: "utf8" },
			);
			assert.equal(run.status, 0, run.stderr);
			assert.match(run.stdout, /^Scope: the uncommitted change in this repository$/m);
			assert.doesNotMatch(run.stdout, /^Change key:/m);
		});
	});

	test("the CLI passes the file list and the gate result", () => {
		withTemp((root) => {
			const cwd = repoWithChange(root);
			const notes = notesWithStudy(root);
			const run = spawnSync(
				process.execPath,
				[
					"--experimental-strip-types",
					"--no-warnings",
					reviewScript,
					"--files=src/a.ts src/b.ts",
					"--tests=main..HEAD: npm test exit 0, 4 pass",
					`--cwd=${cwd}`,
					`--notes=${notes}`,
				],
				{ encoding: "utf8" },
			);
			assert.equal(run.status, 0, run.stderr);
			assert.match(run.stdout, /^Files: src\/a\.ts, src\/b\.ts$/m);
			assert.match(run.stdout, /^Tests: main\.\.HEAD: npm test exit 0, 4 pass$/m);
		});
	});
});

describe("kiro review: the skill branch", () => {
	test("the shared review skill branches to the Kiro reference", () => {
		const skill = fs.readFileSync(path.join(repoRoot, "content", "skills", "review", "SKILL.md"), "utf8");
		assert.match(skill, /Running in Kiro CLI/);
		assert.match(skill, /references\/kiro\.md/);
		const reference = fs.readFileSync(path.join(repoRoot, "content", "skills", "review", "references", "kiro.md"), "utf8");
		assert.match(reference, /review\.ts/);
		assert.match(reference, /ca-reviewer/);
	});
});
