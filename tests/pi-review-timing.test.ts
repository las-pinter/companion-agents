/**
 * The Pi reviewer run's timing markers (platforms/pi/scripts/review-run.ts).
 *
 * A start entry opens the span before the setup, and an end entry closes it on
 * every path, so the retro can time the reviewer rather than the turn that
 * launched it.
 *
 * Run: node --experimental-strip-types --test tests/pi-review-timing.test.ts
 */

import { describe, test } from "node:test";
import * as assert from "node:assert/strict";
import { executeReview } from "../platforms/pi/scripts/review-run.ts";

describe("pi review: the reviewer run is timed", () => {
	const diff = ["diff --git a/src/a.ts b/src/a.ts", "--- a/src/a.ts", "+++ b/src/a.ts", "@@ -1 +1 @@", "-a", "+b", ""].join("\n");

	function harness(stdout: string) {
		const appended: string[] = [];
		const exec = async (command: string, args: string[]) => {
			if (command !== "git") return { code: 0, stdout, stderr: "", killed: false };
			if (args[0] === "diff") return { code: 0, stdout: diff, stderr: "", killed: false };
			return { code: 0, stdout: "", stderr: "", killed: false };
		};
		const reviews = new Map<string, string>();
		const pi = { exec, appendEntry: (type: string) => appended.push(type) } as unknown as Parameters<typeof executeReview>[0];
		const session = { env: { cwd: "/repo", notesDir: "/notes" }, reviews } as unknown as Parameters<typeof executeReview>[1];
		return { pi, session, appended, reviews };
	}

	test("a working-tree review is bounded by a start and an end, and unlocks the commit", async () => {
		const { pi, session, appended, reviews } = harness("## Verdict\nApprove - fine.");
		const result = await executeReview(pi, session, { input: {} });
		assert.equal(result.verdict, "Approve");
		assert.deepEqual(appended, ["companion-agents:review-start", "companion-agents:review", "companion-agents:review-end"]);
		assert.equal(reviews.size, 1);
	});

	test("a ref review records the run but unlocks no commit", async () => {
		const { pi, session, appended, reviews } = harness("## Verdict\nApprove - fine.");
		const result = await executeReview(pi, session, { input: { scope: "main" } });
		assert.equal(result.key, "");
		assert.deepEqual(appended, ["companion-agents:review-start", "companion-agents:review", "companion-agents:review-end"]);
		assert.equal(reviews.size, 0);
	});

	test("a verdict-less run still closes its span", async () => {
		const { pi, session, appended, reviews } = harness("Summary\nLooks fine to me.");
		const result = await executeReview(pi, session, { input: {} });
		assert.equal(result.verdict, null);
		assert.deepEqual(appended, ["companion-agents:review-start", "companion-agents:review-end"]);
		assert.equal(reviews.size, 0);
	});
});
