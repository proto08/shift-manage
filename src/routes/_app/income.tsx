import { createFileRoute } from "@tanstack/react-router";
import { Income } from "#/views/Income";

export const Route = createFileRoute("/_app/income")({ component: Income });
