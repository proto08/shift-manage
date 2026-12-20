import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

// What CI passes in (GitHub forbids secret names that start with GITHUB_).
const ALL = {
	BETTER_AUTH_URL: "https://example.invalid",
	BETTER_AUTH_SECRET: 'has$dollar"quote',
	GH_OAUTH_CLIENT_ID: "id",
	GH_OAUTH_CLIENT_SECRET: "secret",
};

// What the Worker receives.
const UPLOADED = {
	BETTER_AUTH_URL: ALL.BETTER_AUTH_URL,
	BETTER_AUTH_SECRET: ALL.BETTER_AUTH_SECRET,
	GITHUB_CLIENT_ID: ALL.GH_OAUTH_CLIENT_ID,
	GITHUB_CLIENT_SECRET: ALL.GH_OAUTH_CLIENT_SECRET,
};

let dir: string;
beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), "worker-secrets-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** Runs the script with only the given variables, as CI would. */
const run = (env: Record<string, string>) => {
	const file = join(dir, "out.json");
	const result = spawnSync("bun", ["scripts/worker-secrets.ts", file], {
		env: { PATH: process.env.PATH ?? "", ...env },
		encoding: "utf8",
	});
	return { status: result.status, stderr: result.stderr, file };
};

describe("worker-secrets script", () => {
	it("writes every secret under its Worker name, keeping special characters", () => {
		const r = run(ALL);
		expect(r.status).toBe(0);
		expect(JSON.parse(readFileSync(r.file, "utf8"))).toEqual(UPLOADED);
	});

	it("writes nothing and exits 3 when none are set", () => {
		const r = run({});
		expect(r.status).toBe(3);
		expect(existsSync(r.file)).toBe(false);
	});

	it("refuses when only some are set, naming the missing ones", () => {
		const { GH_OAUTH_CLIENT_SECRET: _omit, ...partial } = ALL;
		const r = run({ ...partial, BETTER_AUTH_SECRET: "" });
		expect(r.status).toBe(1);
		expect(r.stderr).toContain("BETTER_AUTH_SECRET");
		expect(r.stderr).toContain("GH_OAUTH_CLIENT_SECRET");
		expect(existsSync(r.file)).toBe(false);
	});
});
