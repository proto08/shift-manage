// PostToolUse hook: format a file right after Claude edits it, with the same
// oxfmt settings as `bun run check`. Never blocks an edit: it always exits 0.
// Lint and type errors are left to `bun run check`, lefthook and CI.

const raw = await Bun.stdin.text();

let filePath: unknown;
try {
	filePath = JSON.parse(raw).tool_input?.file_path;
} catch {
	process.exit(0);
}

if (typeof filePath !== "string") process.exit(0);

// Only the extensions oxfmt formats in this repo. Generated files and docs are
// skipped by the ignorePatterns in .oxfmtrc.json.
if (!/\.(ts|tsx|js|mjs|json|jsonc|css|md)$/.test(filePath)) process.exit(0);
if (!(await Bun.file(filePath).exists())) process.exit(0);

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
await Bun.spawn(["bunx", "oxfmt", filePath], {
	cwd: root,
	stdout: "ignore",
	stderr: "ignore",
}).exited;

process.exit(0);
