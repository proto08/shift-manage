/**
 * Message to show for a failed server call. An expired session sends the user
 * back to the login page instead of showing "Unauthorized".
 */
export function errorMessage(err: unknown, fallback: string): string {
	const message = err instanceof Error ? err.message : "";
	if (message === "Unauthorized") {
		window.location.assign("/login");
		return "ログインし直してください";
	}
	return message || fallback;
}
