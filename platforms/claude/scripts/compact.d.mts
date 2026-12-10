// Types for compact.mjs, so the TypeScript tests can import it.

export interface Scan {
	/** Parsed transcript entries, good and bad lines alike. */
	entries: number;
	/** Main-chain tool calls the scan found. */
	toolUses: number;
	/** Input, cache, and output tokens of the last main-chain reply, or null; absent in a manifest an older version saved. */
	lastReplyTokens?: number | null;
}

export interface Manifest {
	taskNotes: string;
	skills: string[];
	docs: string[];
	/** The scan counts recorded before the compaction, for the canary and metrics. */
	scan: Scan;
}
export function stateDir(env?: NodeJS.ProcessEnv): string;
export const SKILLS_ROOT: string;
export const CLAUDE_SKILLS_STEP: string;
export function isForkedSkill(name: string, root?: string): boolean;
export function readTranscript(path: string | undefined): Record<string, unknown>[];
export function buildManifest(entries: Record<string, unknown>[], notesDir: string, sessionId?: string): Manifest;
export function summaryInstructions(manifest: Pick<Manifest, "taskNotes">): string;
export function reloadContext(manifest: Manifest): string;
export function lastReplyTokens(entries: Record<string, unknown>[]): number | null;
export function appendLog(path: string, line: string): boolean;
export function homeArg(argv?: string[]): string | undefined;
