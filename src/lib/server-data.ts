import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { getDb } from "#/db";
import { createAuth } from "#/lib/auth";
import type { UserData } from "#/lib/domain";
import {
	loadUserData,
	removeEvent,
	removeJob,
	removeWall,
	upsertEvent,
	upsertJob,
	upsertWall,
} from "#/lib/repository";
import {
	EventInputSchema,
	IdSchema,
	JobInputSchema,
	WallInputSchema,
} from "#/lib/schemas";

async function requireUser() {
	const session = await createAuth().api.getSession({
		headers: getRequestHeaders(),
	});
	if (!session) throw new Error("Unauthorized");
	return session.user;
}

export type SessionUser = { id: string; email: string; name: string };

export const getSessionUser = createServerFn({ method: "GET" }).handler(
	async (): Promise<SessionUser | null> => {
		const session = await createAuth().api.getSession({
			headers: getRequestHeaders(),
		});
		return session
			? {
					id: session.user.id,
					email: session.user.email,
					name: session.user.name,
				}
			: null;
	},
);

export const loadAll = createServerFn({ method: "GET" }).handler(
	async (): Promise<{ user: SessionUser; data: UserData }> => {
		const user = await requireUser();
		return {
			user: { id: user.id, email: user.email, name: user.name },
			data: await loadUserData(getDb(), user.id),
		};
	},
);

export const saveJob = createServerFn({ method: "POST" })
	.validator(JobInputSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		return upsertJob(getDb(), user.id, data);
	});

export const deleteJob = createServerFn({ method: "POST" })
	.validator(IdSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		return removeJob(getDb(), user.id, data.id);
	});

export const saveEvent = createServerFn({ method: "POST" })
	.validator(EventInputSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		return upsertEvent(getDb(), user.id, data);
	});

export const deleteEvent = createServerFn({ method: "POST" })
	.validator(IdSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		return removeEvent(getDb(), user.id, data.id);
	});

export const saveWall = createServerFn({ method: "POST" })
	.validator(WallInputSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		return upsertWall(getDb(), user.id, data);
	});

export const deleteWall = createServerFn({ method: "POST" })
	.validator(IdSchema)
	.handler(async ({ data }) => {
		const user = await requireUser();
		return removeWall(getDb(), user.id, data.id);
	});
