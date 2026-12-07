// PreToolUse hook: keep Claude away from secrets/config files it must not read.
// Blocks .env* (except .env.example/.sample/.template), .dev.vars and lefthook config.
// Reads the tool call as JSON on stdin; prints a deny decision on stdout to block it.
// Fails closed: if the input can't be parsed the call is blocked (exit 2).

const raw = await Bun.stdin.text();

let toolInput: Record<string, unknown>;
try {
	toolInput = (JSON.parse(raw).tool_input ?? {}) as Record<string, unknown>;
} catch {
	console.error(
		"block-sensitive-files: could not parse hook input; blocking to be safe.",
	);
	process.exit(2);
}

// Every string in tool_input that could name a file, a glob/pattern, or a shell command.
const fields = [
	"file_path",
	"path",
	"notebook_path",
	"pattern",
	"glob",
	"command",
];
const targets = fields
	.map((k) => toolInput[k])
	.filter((v): v is string => typeof v === "string")
	// Documented templates are fine to read.
	.map((v) => v.replace(/\.env\.(example|sample|template)/g, ""));

const SEP = "[^A-Za-z0-9_.-]";
const SENSITIVE = new RegExp(
	`(^|${SEP})(\\.env(\\.[A-Za-z0-9_.-]+)?|\\.dev\\.vars|\\.?lefthook(-local)?\\.(ya?ml|json|toml))(${SEP}|$)`,
);

if (targets.some((t) => SENSITIVE.test(t))) {
	console.log(
		JSON.stringify({
			hookSpecificOutput: {
				hookEventName: "PreToolUse",
				permissionDecision: "deny",
				permissionDecisionReason:
					"Blocked by project hook: .env*, .dev.vars and lefthook config are off-limits to Claude. Ask the user to share only the specific values you need.",
			},
		}),
	);
}
