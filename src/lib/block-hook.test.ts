import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

/** Runs the Claude Code hook as Claude Code does: JSON on stdin. */
const blocked = (tool_input: object, tool_name?: string) =>
	execFileSync("bun", [".claude/hooks/block-sensitive-files.ts"], {
		input: JSON.stringify({ tool_name, tool_input }),
		encoding: "utf8",
	}).includes('"permissionDecision":"deny"');

describe("block-sensitive-files hook", () => {
	it.each([
		{ file_path: "/repo/.env" },
		{ file_path: "/repo/.env.production" },
		{ file_path: "/repo/.dev.vars" },
		{ file_path: "/repo/lefthook.yml" },
		{ command: "cat .dev.vars.production" },
		{ command: "cat .e*" },
		{ command: "cat .dev*" },
		{ command: "head .env?" },
		{ pattern: ".env*" },
		// Wildcards that expand to the files, in the places a shell expands them.
		{ command: "cat .*" },
		{ command: "cat ./.e*" },
		{ command: "cat src/../.env*" },
		{ command: "ls && cat .dev.v*" },
		{ command: "echo $(cat .e*)" },
		{ command: "(cat .e*)" },
		{ command: 'cat ".e*"' },
		{ command: "cat a;cat .e*" },
		{ command: "cat <.e*" },
	])("blocks %o", (input) => {
		expect(blocked(input)).toBe(true);
	});

	it.each([
		{ file_path: "/repo/.env.example" },
		{ file_path: "/repo/src/env.d.ts" },
		{ command: "ls .github/workflows/*.yml" },
		{ command: "bun run check && ls src/*.ts" },
		{ command: "git add . && git status" },
		// Regex fragments inside a command are not globs (these were blocked by mistake).
		{ command: "grep -o 'bindings\\.[a-zA-Z0-9]*(' file.md" },
		{ command: "python3 -c \"re.sub(r'<(a|b)[^>]*>.*?</x>', '', t)\"" },
		{ command: "grep -n -o '.\\{90\\}word.\\{90\\}' file.md" },
		{ command: "sed -E 's#^.*[:/]([^/:]+)$#\\1#' file" },
		{ command: "ls ./* ../*.md" },
	])("allows %o", (input) => {
		expect(blocked(input)).toBe(false);
	});

	it("does not treat a Grep regex as a path", () => {
		expect(blocked({ pattern: ".*TODO" }, "Grep")).toBe(false);
		expect(blocked({ pattern: "foo.[a-z]+" }, "Grep")).toBe(false);
	});

	it("still checks the path that Grep searches", () => {
		expect(blocked({ pattern: "x", path: "/repo/.env" }, "Grep")).toBe(true);
		expect(blocked({ pattern: "x", glob: ".e*" }, "Grep")).toBe(true);
	});

	it("blocks a Glob pattern that reaches the files", () => {
		expect(blocked({ pattern: ".e*" }, "Glob")).toBe(true);
	});
});
