/**
 * The Kiro adapter's state file under `<payload>/state/`.
 *
 *   decisions.ndjson   one line per gate decision that asked or denied (and
 *                      every allow when COMPANION_AGENTS_DEBUG is set)
 */

import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

/** One gate decision line. */
export interface DecisionRecord {
	at: string;
	session?: string;
	agent: string;
	tool: string;
	verdict: string;
	reason: string;
	command?: string;
}

/** The decisions log file. */
export const decisionsFile = (stateDir: string): string => join(stateDir, "decisions.ndjson");

/** Append one decision line; a log failure never blocks a tool call. */
export function appendDecision(stateDir: string, record: DecisionRecord): void {
	try {
		mkdirSync(stateDir, { recursive: true });
		appendFileSync(decisionsFile(stateDir), `${JSON.stringify(record)}\n`);
	} catch {
		// The log is evidence, not a gate.
	}
}
