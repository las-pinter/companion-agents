/**
 * Git for the Kiro review brief. The git options live in
 * `shared/review/change.ts`, which the Pi adapter uses too.
 */

import { spawnSync } from "node:child_process";
import { GIT_OPTIONS } from "../../shared/review/change.ts";

/** The output of one git call. */
export interface GitResult {
	status: number;
	stdout: string;
	stderr: string;
}

/** Run git in a folder; a missing git binary is a failed call, not an exception. */
export function git(cwd: string, args: string[]): GitResult {
	const run = spawnSync("git", ["-C", cwd, ...GIT_OPTIONS, ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
	return { status: run.status ?? 1, stdout: run.stdout ?? "", stderr: run.stderr ?? "" };
}
