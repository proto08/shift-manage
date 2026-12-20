// Prints the id of the D1 database with the given name, creating the database
// first if the account does not have it yet. Safe to run on every deploy.
//
//   bun scripts/resolve-d1.ts shift-manage
//
// Needs Cloudflare credentials (CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, or a
// local `cf auth login`). Progress goes to stderr; only the id goes to stdout.
import { execFileSync } from "node:child_process";

const name = process.argv[2];
if (!name) {
	console.error("usage: bun scripts/resolve-d1.ts <database-name>");
	process.exit(1);
}

type Database = { uuid: string; name: string };

const cf = (...args: string[]) =>
	execFileSync("bunx", ["cf", ...args], {
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
	});

// `--name` is a search, so keep only an exact match.
function find(): string | undefined {
	const out = cf("d1", "list", "--name", name, "--fields", "uuid,name");
	return (JSON.parse(out) as Database[]).find((db) => db.name === name)?.uuid;
}

let id = find();
if (!id) {
	console.error(`D1 database "${name}" does not exist yet; creating it.`);
	cf("d1", "create", "--name", name);
	id = find();
}
if (!id) {
	console.error(`Could not find or create the D1 database "${name}".`);
	process.exit(1);
}

console.log(id);
