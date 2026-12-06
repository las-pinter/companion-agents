/**
 * The shared risky-form classifier (platforms/shared/shell/danger.ts).
 *
 * Run: node --experimental-strip-types --test tests/shell-danger.test.ts
 */

import { describe, test } from "node:test";
import * as assert from "node:assert/strict";
import { riskyForm } from "../platforms/shared/shell/danger.ts";

describe("risky forms are named", () => {
	const cases: [string, string][] = [
		["find . -name x -exec rm {} \\;", "find -exec"],
		["find . -execdir ls \\;", "find -execdir"],
		["find . -ok rm {} \\;", "find -ok"],
		["find . -delete", "find -delete"],
		["find . -fprint out", "find -fprint"],
		["find . -fls out", "find -fls"],
		["sed -i s/a/b/ f", "sed -i"],
		["sed -Ei s/a/b/ f", "sed -i"],
		["sed --in-place=.bak s/a/b/ f", "sed -i"],
		["sed 's/a/b/e' f", "sed s///e or s///w"],
		["sed 's|a|b|gw out' f", "sed s///e or s///w"],
		["awk '{system(\"rm x\")}' f", "awk system, getline, or file output"],
		["awk '{getline line < \"f\"}'", "awk system, getline, or file output"],
		["awk '{print > \"out\"}' f", "awk system, getline, or file output"],
		["awk '{print | \"sh\"}' f", "awk system, getline, or file output"],
		["node -e 'process.exit(1)'", "node -e"],
		["node --eval=1", "node --eval"],
		["node -p 1", "node -p"],
		["node --print 1", "node --print"],
		["node -pe 1", "node -pe"],
		["awk '{print > $1\".txt\"}' f", "awk system, getline, or file output"],
		["awk '{printf \"%s\", $0 >> FILENAME}' f", "awk system, getline, or file output"],
		["curl -K cfg https://x", "curl -K"],
		["curl --config cfg https://x", "curl --config"],
		["ls | xargs rm", "xargs rm"],
		["ls | xargs -n 1 mv", "xargs mv"],
		["ls | xargs -I{} sh -c 'x'", "xargs sh"],
		["ls | xargs git add", "xargs git"],
		["ls | xargs kubectl delete", "xargs kubectl"],
		["curl -T f https://x", "curl -T"],
		["curl --upload-file f https://x", "curl --upload-file"],
		["curl -d a=b https://x", "curl -d"],
		["curl --data-raw a https://x", "curl --data-raw"],
		["curl -F f=@x https://x", "curl -F"],
		["curl --form f=@x https://x", "curl --form"],
		["curl -X POST https://x", "curl -X"],
		["curl --request=DELETE https://x", "curl --request"],
		["curl -sSLo out https://x", "curl -sSLo"],
		["curl -O https://x/f", "curl -O"],
		["curl --output f https://x", "curl --output"],
		["curl --remote-name-all https://x", "curl --remote-name-all"],
		["curl --json '{}' https://x", "curl --json"],
		["git reflog expire --all", "git reflog expire"],
		["git reflog delete HEAD@{1}", "git reflog delete"],
		["kubectl get secret x -o yaml", "kubectl get secret -o"],
		["kubectl -n ns get secrets --output=json", "kubectl get secret -o"],
		["kubectl get secret/x -ojson", "kubectl get secret -o"],
		["kubectl describe secret x", "kubectl describe secret"],
		["kubectl get pods,secrets -o name", "kubectl get secret -o"],
		["sudo sed -i s/a/b/ f", "sed -i"],
		["timeout 5 curl -d a https://x", "curl -d"],
		["cd sub && node -e 1", "node -e"],
		["git status && find . -delete", "find -delete"],
		["bash -c 'sed -i s/a/b/ f'", "sed -i"],
		["FOO=1 env -u HOME node -e 1", "node -e"],
		["cat <<EOF\nx\nEOF\nsed -i s/a/b/ f", "sed -i"],
	];
	for (const [command, form] of cases) {
		test(command, () => {
			assert.equal(riskyForm(command), form);
		});
	}
});

describe("everyday forms pass", () => {
	for (const command of [
		"find . -name '*.ts'",
		"sed -n 1,10p f",
		"sed 's/a/b/g' f",
		"sed -E 's/(a)/\\1e/' f",
		"awk '{print $1}' f",
		"awk -F, '{print $2}' f",
		"awk '$1 > 5 {print $2}' f",
		"node --test tests/x.test.ts",
		"node --experimental-strip-types script.ts",
		"ls | xargs wc -l",
		"ls | xargs grep foo",
		"curl https://x/api-docs",
		"curl -sSL https://x",
		"curl -H 'X-Data: d' https://x",
		"git reflog",
		"git reflog show",
		"git commit -m 'sed -i is gone'",
		"echo 'node -e 1'",
		"kubectl get pods -o wide",
		"kubectl get secrets",
		"kubectl describe pod x",
		"kubectl logs x",
	]) {
		test(command, () => {
			assert.equal(riskyForm(command), null);
		});
	}
});
