import { createFileRoute } from "@tanstack/react-router";
import { Recommend } from "#/views/Recommend";

export const Route = createFileRoute("/_app/recommend")({
	component: Recommend,
});
