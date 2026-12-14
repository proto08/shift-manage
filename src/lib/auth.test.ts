import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import { afterEach, expect, it, vi } from "vitest";
import * as schema from "#/db/schema";
import { createAuth } from "#/lib/auth";

const sqlite = new DatabaseSync(":memory:");
for (const file of readdirSync("drizzle").filter((f) => f.endsWith(".sql"))) {
	for (const stmt of readFileSync(`drizzle/${file}`, "utf8").split(
		"--> statement-breakpoint",
	)) {
		sqlite.exec(stmt);
	}
}

vi.mock("cloudflare:workers", () => ({
	env: {
		BETTER_AUTH_URL: "http://localhost:3000",
		BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret",
		GITHUB_CLIENT_ID: "client-id",
		GITHUB_CLIENT_SECRET: "client-secret",
	},
}));
vi.mock("#/db", () => ({
	getDb: () =>
		drizzle(
			async (sql, params, method) => {
				const stmt = sqlite.prepare(sql);
				stmt.setReturnArrays(true);
				const args = params as SQLInputValue[];
				if (method === "run") {
					stmt.run(...args);
					return { rows: [] };
				}
				const rows = stmt.all(...args) as unknown as unknown[][];
				return { rows: (method === "get" ? rows[0] : rows) as unknown[] };
			},
			{ schema },
		),
}));

const rows = (table: string) => sqlite.prepare(`select * from ${table}`).all();

afterEach(() => vi.unstubAllGlobals());

it("signs in without storing email, tokens, IP address or user agent", async () => {
	vi.stubGlobal("fetch", async (input: string | URL | Request) => {
		const url = input instanceof Request ? input.url : String(input);
		if (url.includes("/login/oauth/access_token"))
			return Response.json({ access_token: "gho_token", token_type: "bearer" });
		if (url.endsWith("/user/emails"))
			return Response.json({ message: "Not Found" }, { status: 404 });
		return Response.json({
			id: 42,
			login: "octocat",
			name: "Real Name",
			email: "public@example.com",
			avatar_url: "https://example.com/a.png",
		});
	});
	const auth = createAuth();
	const headers = {
		"user-agent": "test-agent",
		"x-forwarded-for": "203.0.113.7",
	};

	const start = await auth.api.signInSocial({
		body: { provider: "github", callbackURL: "/" },
		headers,
		returnHeaders: true,
	});
	const url = new URL(start.response.url as string);
	expect(url.searchParams.get("scope") ?? "").toBe("");

	const cookie = start.headers
		.getSetCookie()
		.map((c) => c.split(";")[0])
		.join("; ");
	const res = await auth.handler(
		new Request(
			`http://localhost:3000/api/auth/callback/github?code=c&state=${url.searchParams.get("state")}`,
			{ headers: { ...headers, cookie } },
		),
	);
	expect(res.headers.get("location")).toBe("/");

	expect(rows("user")).toMatchObject([
		{ name: "octocat", email: "42@github.invalid", image: null },
	]);
	expect(rows("account")).toMatchObject([
		{ access_token: null, refresh_token: null, id_token: null },
	]);
	expect(rows("session")).toMatchObject([
		{ ip_address: null, user_agent: null },
	]);
});
