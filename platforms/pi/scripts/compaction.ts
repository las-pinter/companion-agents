/**
 * Post-compaction work for the Pi adapter.
 *
 * The extension's `session_compact` handler calls this after the summary
 * lands. The fold is the same one Claude and Kiro run, so a long session
 * keeps a bounded task log on every adapter.
 */

import { rotateTaskLogQuietly, type RotateResult } from "../../shared/notes/task-log.ts";

/** Fold the task notes log after a compaction; null when nothing moves. */
export function rotateAfterCompaction(taskNotes: string): RotateResult | null {
	return rotateTaskLogQuietly(taskNotes);
}
