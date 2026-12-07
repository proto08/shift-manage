import { createFileRoute } from "@tanstack/react-router";
import { Jobs } from "#/views/Jobs";

export const Route = createFileRoute("/_app/jobs")({ component: Jobs });
