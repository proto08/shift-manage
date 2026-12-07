import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

/** Runs the Claude Code hook as Claude Code does: JSON on stdin. */
const blocked = (tool_input: object) =>
	execFileSync("bun", [".claude/hooks/block-sensitive-files.ts"], {
		input: JSON.stringify({ tool_input }),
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
	])("blocks %o", (input) => {
		expect(blocked(input)).toBe(true);
	});

	it.each([
		{ file_path: "/repo/.env.example" },
		{ file_path: "/repo/src/env.d.ts" },
		{ command: "ls .github/workflows/*.yml" },
		{ command: "bun run check && ls src/*.ts" },
		{ command: "git add . && git status" },
	])("allows %o", (input) => {
		expect(blocked(input)).toBe(false);
	});
});
