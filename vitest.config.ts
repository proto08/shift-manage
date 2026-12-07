import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Standalone config: the app's vite.config.ts loads the Cloudflare/TanStack plugins, which tests don't need.
export default defineConfig({
	test: {
		include: ["src/**/*.test.ts"],
		environment: "node",
		coverage: {
			provider: "istanbul",
			include: ["src/lib/**/*.ts"],
			exclude: [
				"src/lib/**/*.test.ts",
				"src/lib/auth*.ts",
				"src/lib/server-data.ts",
			],
			reporter: ["text", "json-summary"],
		},
	},
	resolve: {
		alias: { "#": fileURLToPath(new URL("./src", import.meta.url)) },
	},
});
