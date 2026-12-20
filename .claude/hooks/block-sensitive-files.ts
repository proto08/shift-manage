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

function parsedToolName(json: string): unknown {
	try {
		return JSON.parse(json).tool_name;
	} catch {
		return undefined;
	}
}

const SEP = "[^A-Za-z0-9_.-]";
const SENSITIVE = new RegExp(
	`(^|${SEP})(\\.env(\\.[A-Za-z0-9_.-]+)?|\\.dev\\.vars(\\.[A-Za-z0-9_.-]+)?|\\.?lefthook(-local)?\\.(ya?ml|json|toml))(${SEP}|$)`,
);

// A shell word that starts with a wildcard which could expand to one of those
// files, e.g. `.e*`, `.dev*`, `./.env?` or a bare `.*`.
// It must match a whole word, not any `.*` inside the text: regexes such as
// `>.*?` or `\.[a-z]` in a command are not globs and used to be blocked by mistake.
const SENSITIVE_GLOB = new RegExp(
	"^(?:[^\\s]*/)?\\.(e|en|env|d|de|dev|dev\\.v[a-z]*)?\\.?[*?\\[]",
);

// Characters that can sit in front of a word without being part of it.
const WORD_PREFIX = /^[(){}<"'`$]+/;

const hasSensitiveGlob = (text: string) =>
	text
		.split(/[\s;|&]+/)
		.some((word) => SENSITIVE_GLOB.test(word.replace(WORD_PREFIX, "")));

// The Grep tool's `pattern` is a regex over file contents, not a path or glob.
const toolName = parsedToolName(raw);
const globTargets = fields
	.filter((k) => !(toolName === "Grep" && k === "pattern"))
	.map((k) => toolInput[k])
	.filter((v): v is string => typeof v === "string");

if (
	targets.some((t) => SENSITIVE.test(t)) ||
	globTargets.some(hasSensitiveGlob)
) {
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
