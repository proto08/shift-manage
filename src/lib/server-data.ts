import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "#/db";
import { events, jobs, profiles, walls } from "#/db/schema";
import { createAuth } from "#/lib/auth";
import type { Job, ShiftEvent, UserData, Wall } from "#/lib/domain";
import {
	EventInputSchema,
	IdSchema,
	JobInputSchema,
	WallInputSchema,
} from "#/lib/schemas";

const uid = (p: string) =>
	`${p}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
const toDay = (v: string): number | "last" =>
	v === "last" ? "last" : Number(v);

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
		const db = getDb();

		const profile = await db
			.select()
			.from(profiles)
			.where(eq(profiles.userId, user.id))
			.get();
		if (!profile) {
			await db.batch([
				db
					.insert(profiles)
					.values({ userId: user.id, initializedAt: new Date() }),
				db.insert(walls).values([
					{
						id: uid("wall"),
						userId: user.id,
						name: "扶養内 103万円",
						amount: 1030000,
						includeTransport: false,
					},
					{
						id: uid("wall"),
						userId: user.id,
						name: "社会保険 130万円",
						amount: 1300000,
						includeTransport: false,
					},
				]),
			]);
		}

		const [jobRows, eventRows, wallRows] = await Promise.all([
			db.select().from(jobs).where(eq(jobs.userId, user.id)),
			db.select().from(events).where(eq(events.userId, user.id)),
			db.select().from(walls).where(eq(walls.userId, user.id)),
		]);

		const data: UserData = {
			jobs: jobRows.map((r): Job => ({
				id: r.id,
				storeName: r.storeName,
				genre: r.genre,
				hourlyWage: r.hourlyWage,
				color: r.color,
				closingDay: toDay(r.closingDay),
				payDay: toDay(r.payDay),
				payMonthOffset: r.payMonthOffset,
				minShiftMinutes: r.minShiftMinutes,
				bufferMinutes: r.bufferMinutes,
				breakRule: r.breakRule as Job["breakRule"],
				customBreakMinutes: r.customBreakMinutes,
				nightStart: r.nightStart,
				nightEnd: r.nightEnd,
				nightMultiplier: r.nightMultiplier,
				overtimeThresholdMinutes: r.overtimeThresholdMinutes,
				overtimeMultiplier: r.overtimeMultiplier,
				transportType: r.transportType as Job["transportType"],
				transportAmount: r.transportAmount,
				businessHours: r.businessHours,
			})),
			events: eventRows.map((r): ShiftEvent => ({
				id: r.id,
				kind: r.kind as ShiftEvent["kind"],
				title: r.title,
				startAt: r.startAt,
				endAt: r.endAt,
				jobId: r.jobId,
				actualBreakMinutes: r.actualBreakMinutes,
				note: r.note,
			})),
			walls: wallRows.map((r): Wall => ({
				id: r.id,
				name: r.name,
				amount: r.amount,
				includeTransport: r.includeTransport,
			})),
		};
		return { user: { id: user.id, email: user.email, name: user.name }, data };
	},
);

export const saveJob = createServerFn({ method: "POST" })
	.validator(JobInputSchema)
	.handler(async ({ data: input }) => {
		const user = await requireUser();
		const db = getDb();
		const id = input.id || uid("job");
		const existing = await db
			.select({ userId: jobs.userId })
			.from(jobs)
			.where(eq(jobs.id, id))
			.get();
		if (existing && existing.userId !== user.id) throw new Error("Forbidden");
		const values = {
			storeName: input.storeName,
			genre: input.genre,
			hourlyWage: input.hourlyWage,
			color: input.color,
			closingDay: String(input.closingDay),
			payDay: String(input.payDay),
			payMonthOffset: input.payMonthOffset,
			minShiftMinutes: input.minShiftMinutes,
			bufferMinutes: input.bufferMinutes,
			breakRule: input.breakRule,
			customBreakMinutes: input.customBreakMinutes,
			nightStart: input.nightStart,
			nightEnd: input.nightEnd,
			nightMultiplier: input.nightMultiplier,
			overtimeThresholdMinutes: input.overtimeThresholdMinutes,
			overtimeMultiplier: input.overtimeMultiplier,
			transportType: input.transportType,
			transportAmount: input.transportAmount,
			businessHours: input.businessHours,
		};
		if (existing)
			await db
				.update(jobs)
				.set(values)
				.where(and(eq(jobs.id, id), eq(jobs.userId, user.id)));
		else await db.insert(jobs).values({ id, userId: user.id, ...values });
		return { id };
	});

export const deleteJob = createServerFn({ method: "POST" })
	.validator(IdSchema)
	.handler(async ({ data: { id } }) => {
		const user = await requireUser();
		const db = getDb();
		await db.batch([
			db
				.delete(events)
				.where(and(eq(events.jobId, id), eq(events.userId, user.id))),
			db.delete(jobs).where(and(eq(jobs.id, id), eq(jobs.userId, user.id))),
		]);
	});

export const saveEvent = createServerFn({ method: "POST" })
	.validator(EventInputSchema)
	.handler(async ({ data: input }) => {
		const user = await requireUser();
		const db = getDb();
		if (input.kind === "shift") {
			const job = await db
				.select({ id: jobs.id })
				.from(jobs)
				.where(
					and(eq(jobs.id, input.jobId as string), eq(jobs.userId, user.id)),
				)
				.get();
			if (!job) throw new Error("バイトを選択してください");
		}
		const id = input.id || uid("evt");
		const existing = await db
			.select({ userId: events.userId })
			.from(events)
			.where(eq(events.id, id))
			.get();
		if (existing && existing.userId !== user.id) throw new Error("Forbidden");
		const values = {
			kind: input.kind,
			title: input.kind === "other" ? input.title.trim() || "予定" : "",
			startAt: input.startAt,
			endAt: input.endAt,
			jobId: input.kind === "shift" ? input.jobId : null,
			actualBreakMinutes:
				input.kind === "shift" ? input.actualBreakMinutes : null,
			note: input.note.trim(),
		};
		if (existing)
			await db
				.update(events)
				.set(values)
				.where(and(eq(events.id, id), eq(events.userId, user.id)));
		else await db.insert(events).values({ id, userId: user.id, ...values });
		return { id };
	});

export const deleteEvent = createServerFn({ method: "POST" })
	.validator(IdSchema)
	.handler(async ({ data: { id } }) => {
		const user = await requireUser();
		await getDb()
			.delete(events)
			.where(and(eq(events.id, id), eq(events.userId, user.id)));
	});

export const saveWall = createServerFn({ method: "POST" })
	.validator(WallInputSchema)
	.handler(async ({ data: input }) => {
		const user = await requireUser();
		const db = getDb();
		const id = input.id || uid("wall");
		const existing = await db
			.select({ userId: walls.userId })
			.from(walls)
			.where(eq(walls.id, id))
			.get();
		if (existing && existing.userId !== user.id) throw new Error("Forbidden");
		const values = {
			name: input.name,
			amount: input.amount,
			includeTransport: input.includeTransport,
		};
		if (existing)
			await db
				.update(walls)
				.set(values)
				.where(and(eq(walls.id, id), eq(walls.userId, user.id)));
		else await db.insert(walls).values({ id, userId: user.id, ...values });
		return { id };
	});

export const deleteWall = createServerFn({ method: "POST" })
	.validator(IdSchema)
	.handler(async ({ data: { id } }) => {
		const user = await requireUser();
		await getDb()
			.delete(walls)
			.where(and(eq(walls.id, id), eq(walls.userId, user.id)));
	});
