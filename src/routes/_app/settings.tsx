import { createFileRoute } from "@tanstack/react-router";
import { Settings } from "#/views/Settings";

export const Route = createFileRoute("/_app/settings")({ component: Settings });
