import { createFileRoute } from "@tanstack/react-router";
import { Calendar } from "#/views/Calendar";

export const Route = createFileRoute("/_app/calendar")({ component: Calendar });
