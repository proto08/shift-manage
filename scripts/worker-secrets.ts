// Builds the JSON file that `cf deploy --secrets-file` uploads, from the
// environment (GitHub Secrets in CI).
//
//   bun scripts/worker-secrets.ts <output-path>
//
// Exit codes:
//   0  all secrets were set; the file was written
//   3  none were set; nothing was written (keep the secrets already on the Worker)
//   1  some were missing; refuse, so an empty value never overwrites a real one
//
// Keep NAMES in step with the `bindings.secret()` entries in cloudflare.config.ts.
import { writeFileSync } from "node:fs";

// Worker secret name -> the environment variable that carries its value.
// GitHub does not allow a secret name that starts with GITHUB_, so the OAuth
// pair arrives as GH_OAUTH_*.
const SOURCES: Record<string, string> = {
	BETTER_AUTH_URL: "BETTER_AUTH_URL",
	BETTER_AUTH_SECRET: "BETTER_AUTH_SECRET",
	GITHUB_CLIENT_ID: "GH_OAUTH_CLIENT_ID",
	GITHUB_CLIENT_SECRET: "GH_OAUTH_CLIENT_SECRET",
};
const NAMES = Object.keys(SOURCES);

const out = process.argv[2];
if (!out) {
	console.error("usage: bun scripts/worker-secrets.ts <output-path>");
	process.exit(1);
}

const missing = NAMES.filter((n) => !process.env[SOURCES[n]]);
if (missing.length === NAMES.length) process.exit(3);
if (missing.length > 0) {
	console.error(
		`Worker secrets are only partly set. Missing: ${missing.map((n) => SOURCES[n]).join(", ")}`,
	);
	process.exit(1);
}

// JSON, not .env: dotenv format expands `$` in values.
const secrets = Object.fromEntries(
	NAMES.map((n) => [n, process.env[SOURCES[n]]]),
);
writeFileSync(out, `${JSON.stringify(secrets, null, 2)}\n`, { mode: 0o600 });
