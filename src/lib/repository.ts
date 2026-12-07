// Data access, scoped to one user. Kept free of request/auth concerns so the
// ownership rules can be tested against a real SQLite database.
import { and, eq } from "drizzle-orm";
import type { getDb } from "#/db";
import { events, jobs, profiles, walls } from "#/db/schema";
import type { Job, ShiftEvent, UserData, Wall } from "#/lib/domain";
import type { EventInput, JobInput, WallInput } from "#/lib/schemas";

type Db = ReturnType<typeof getDb>;

const uid = (p: string) => `${p}_${crypto.randomUUID()}`;
const toDay = (v: string): number | "last" =>
	v === "last" ? "last" : Number(v);

export async function loadUserData(db: Db, userId: string): Promise<UserData> {
	const profile = await db
		.select()
		.from(profiles)
		.where(eq(profiles.userId, userId))
		.get();
	if (!profile) {
		// Idempotent: two first loads racing each other must both succeed.
		await db.batch([
			db
				.insert(profiles)
				.values({ userId, initializedAt: new Date() })
				.onConflictDoNothing(),
			db
				.insert(walls)
				.values([
					{
						id: `wall_103_${userId}`,
						userId,
						name: "扶養内 103万円",
						amount: 1030000,
						includeTransport: false,
					},
					{
						id: `wall_130_${userId}`,
						userId,
						name: "社会保険 130万円",
						amount: 1300000,
						includeTransport: false,
					},
				])
				.onConflictDoNothing(),
		]);
	}

	const [jobRows, eventRows, wallRows] = await Promise.all([
		db.select().from(jobs).where(eq(jobs.userId, userId)),
		db.select().from(events).where(eq(events.userId, userId)),
		db.select().from(walls).where(eq(walls.userId, userId)),
	]);

	return {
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
}

export async function upsertJob(db: Db, userId: string, input: JobInput) {
	const id = input.id || uid("job");
	const existing = await db
		.select({ userId: jobs.userId })
		.from(jobs)
		.where(eq(jobs.id, id))
		.get();
	if (existing && existing.userId !== userId) throw new Error("Forbidden");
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
			.where(and(eq(jobs.id, id), eq(jobs.userId, userId)));
	else await db.insert(jobs).values({ id, userId, ...values });
	return { id };
}

export async function removeJob(db: Db, userId: string, id: string) {
	await db.batch([
		db
			.delete(events)
			.where(and(eq(events.jobId, id), eq(events.userId, userId))),
		db.delete(jobs).where(and(eq(jobs.id, id), eq(jobs.userId, userId))),
	]);
}

export async function upsertEvent(db: Db, userId: string, input: EventInput) {
	if (input.kind === "shift") {
		const job = await db
			.select({ id: jobs.id })
			.from(jobs)
			.where(and(eq(jobs.id, input.jobId as string), eq(jobs.userId, userId)))
			.get();
		if (!job) throw new Error("バイトを選択してください");
	}
	const id = input.id || uid("evt");
	const existing = await db
		.select({ userId: events.userId })
		.from(events)
		.where(eq(events.id, id))
		.get();
	if (existing && existing.userId !== userId) throw new Error("Forbidden");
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
			.where(and(eq(events.id, id), eq(events.userId, userId)));
	else await db.insert(events).values({ id, userId, ...values });
	return { id };
}

export async function removeEvent(db: Db, userId: string, id: string) {
	await db
		.delete(events)
		.where(and(eq(events.id, id), eq(events.userId, userId)));
}

export async function upsertWall(db: Db, userId: string, input: WallInput) {
	const id = input.id || uid("wall");
	const existing = await db
		.select({ userId: walls.userId })
		.from(walls)
		.where(eq(walls.id, id))
		.get();
	if (existing && existing.userId !== userId) throw new Error("Forbidden");
	const values = {
		name: input.name,
		amount: input.amount,
		includeTransport: input.includeTransport,
	};
	if (existing)
		await db
			.update(walls)
			.set(values)
			.where(and(eq(walls.id, id), eq(walls.userId, userId)));
	else await db.insert(walls).values({ id, userId, ...values });
	return { id };
}

export async function removeWall(db: Db, userId: string, id: string) {
	await db.delete(walls).where(and(eq(walls.id, id), eq(walls.userId, userId)));
}
