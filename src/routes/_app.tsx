import { createFileRoute, redirect } from "@tanstack/react-router";
import { AppShell } from "#/components/AppShell";
import { AppProvider } from "#/lib/app-context";
import { getSessionUser, loadAll } from "#/lib/server-data";

export const Route = createFileRoute("/_app")({
	// All dates are shown in the viewer's time zone. Workers run in UTC, so
	// rendering these pages on the server would disagree with the browser.
	ssr: false,
	beforeLoad: async () => {
		const user = await getSessionUser();
		if (!user) throw redirect({ to: "/login" });
	},
	loader: () => loadAll(),
	component: AppLayout,
});

function AppLayout() {
	const { user, data } = Route.useLoaderData();
	return (
		<AppProvider user={user} data={data}>
			<AppShell />
		</AppProvider>
	);
}
