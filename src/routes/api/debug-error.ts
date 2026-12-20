import { createFileRoute } from "@tanstack/react-router";

// TEMPORARY: throws on purpose to check that Workers Issues picks the error
// up and the Discord notification arrives. Remove right after the test.
export const Route = createFileRoute("/api/debug-error")({
	server: {
		handlers: {
			GET: () => {
				console.error("intentional test error for Workers Issues");
				throw new Error("intentional test error for Workers Issues");
			},
		},
	},
});
