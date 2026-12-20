import { bindings, defineConfig } from "cf/config";

export default defineConfig({
	worker: {
		name: "shift-manage",
		compatibilityDate: "2025-09-02",
		compatibilityFlags: ["nodejs_compat"],
		entrypoint: "@tanstack/react-start/server-entry",
		env: {
			DB: bindings.d1({
				name: "shift-manage",
				// Production sets D1_DATABASE_ID (the same value the migrations use);
				// the fallback only names the local development database.
				id:
					process.env.D1_DATABASE_ID || "24aea874-b9b8-47dc-93a3-5c578e351d3f",
			}),
			BETTER_AUTH_URL: bindings.secret(),
			BETTER_AUTH_SECRET: bindings.secret(),
			GITHUB_CLIENT_ID: bindings.secret(),
			GITHUB_CLIENT_SECRET: bindings.secret(),
		},
		observability: {
			// Per-request logs, errors and console output, searchable for 7 days.
			logs: { enabled: true },
			// Groups recurring failures (uncaught exceptions, 5xx) into issues.
			issues: { enabled: true },
			redactQueryString: true,
		},
	},
});
