/**
 * The shell command lists the Kiro agent profiles carry (issue #46).
 *
 * A Kiro shell `match` is a glob on the command text; Kiro splits a compound
 * command before matching and resolves effects as deny > ask > allow, so an
 * `ask` glob wins over a broad `allow` of the same program. The PermissionRequest
 * gate (`scripts/gate.ts`) reads the same risky forms by words through the
 * shared classifier and never allows one, so the ask reaches the owner.
 *
 * The PermissionRequest hook runs only when the policy would prompt, so a risky
 * form these globs miss runs under the broad `allow` of its program (`sed *`,
 * `node *`, `curl *`) and the shared classifier never sees it. The globs are a
 * text approximation of `platforms/shared/shell/danger.ts`, not a copy.
 *
 * A machine-specific allow (a cluster context, a namespace) belongs in the
 * owner's `~/.kiro/settings/permissions.yaml`, not here.
 */

/** Wrap each command so it matches bare and with arguments. */
function withArgs(commands: string[]): string[] {
	return commands.flatMap((command) => [command, `${command} *`]);
}

/** The risky forms of the companion's everyday commands: always asked. */
export const RISKY_GLOBS = [
	"*find *-exec*",
	"*find *-ok*",
	"*find *-delete*",
	"*find *-fprint*",
	"*find *-fls*",
	"*sed *-i*",
	"*sed *--in-place*",
	"*sed *-Ei*",
	"*sed *-ri*",
	"*sed *-ni*",
	"*sed *-si*",
	"*sed *-zi*",
	"*sed *s/*/*/e'*",
	"*sed *s/*/*/w *",
	"*awk *system*",
	"*awk *getline*",
	'*awk *> "*',
	'*awk *| "*',
	"*node -e*",
	"*node --eval*",
	"*node -p*",
	"*node --print*",
	// A short-flag cluster (`node -pe`); a broader `node -*e*` would also catch
	// `node --experimental-strip-types`, which runs the adapter scripts.
	"*node -pe*",
	"*node -ep*",
	"*xargs *rm *",
	"*xargs *mv *",
	"*xargs *sh *",
	"*xargs *bash *",
	"*xargs *kill*",
	"*xargs *chmod*",
	"*xargs *chown*",
	"*xargs *dd *",
	"*xargs *git *",
	"*xargs *kubectl *",
	...["-T", "--upload-file", "-d", "--data", "-F", "--form", "-X", "--request", "-o", "-O", "--output", "--remote-name", "--json", "-K", "--config"].flatMap((flag) => [
		`curl *${flag}*`,
		`* curl *${flag}*`,
	]),
	"*git reflog expire*",
	"*git reflog delete*",
	"*kubectl get*secret*-o*",
	"*kubectl get*secret*--output*",
	"*kubectl describe*secret*",
];

/** Text and file reads every agent may run. */
const READ_TOOLS = withArgs([
	"date", "pgrep", "cut", "ls", "cat", "head", "tail", "sort", "uniq", "tr", "wc", "grep", "rg", "stat", "file",
	"diff", "which", "echo", "printf", "realpath", "dirname", "basename", "sha256sum", "md5sum", "jq", "find",
]);

/** Cluster reads. */
const KUBECTL_READS = [
	"kubectl get", "kubectl describe", "kubectl logs", "kubectl top", "kubectl explain", "kubectl api-resources",
	"kubectl api-versions", "kubectl version", "kubectl cluster-info", "kubectl config current-context",
	"kubectl config get-contexts", "kubectl auth can-i", "kubectl rollout status", "kubectl rollout history",
];

/** Git reads. */
const GIT_READS = [
	"git status", "git diff", "git log", "git show", "git rev-parse", "git ls-files", "git blame", "git grep",
	"git reflog", "git shortlog", "git describe", "git rev-list", "git merge-base", "git name-rev", "git cat-file",
	"git ls-tree", "git check-ignore", "git for-each-ref", "git show-ref", "git stash list", "git worktree list",
	"git config --get", "git config --list", "git help", "git remote get-url", "git tag -l",
];

/** Bare forms that only list. */
const LISTINGS = [
	"pwd", "git branch", "git branch -a", "git branch -v", "git branch -vv", "git branch --show-current",
	"git remote", "git remote -v", "git tag", "git --version", "npm --version",
];

/** The reads a `timeout` prefix may wrap. */
const TIMEOUT_READS = ["pgrep", "tail", "grep", "rg", "find", ...KUBECTL_READS, "git status", "git diff", "git log", "git show", "git blame", "git grep", "git ls-files", "git rev-list", "git shortlog"];

/** Shell state with no effect outside the session. */
const SHELL_STATE = ["cd", "cd *", "export", "export *", "sleep", "sleep *", "TZ=* date", "TZ=* date *"];

/** The read-only commands both agents may run silently. */
export const SHARED_READS = [
	...READ_TOOLS,
	...withArgs(KUBECTL_READS),
	...withArgs(GIT_READS),
	...withArgs(["jira issue view", "jira issue list"]),
	...LISTINGS,
	...TIMEOUT_READS.flatMap((command) => [`timeout * ${command}`, `timeout * ${command} *`]),
	...SHELL_STATE.filter((command) => !command.startsWith("export")),
];

/** The companion's extra commands: text tools that can write, the network, and scripts. */
export const COMPANION_EXTRA = [
	...withArgs(["mkdir", "cp", "tee", "awk", "sed", "xargs", "curl", "node", "npm test", "npm run", "npx tsc", "npx shellcheck"]),
	...["curl", "npm test", "npm run", "npx tsc", "npx shellcheck"].flatMap((command) => [`timeout * ${command}`, `timeout * ${command} *`]),
	"nohup npm test",
	"nohup npm test *",
	"nohup npm run *",
	"nohup node --test *",
	"nohup npx tsc *",
	"nohup kubectl logs *",
	"export",
	"export *",
];
