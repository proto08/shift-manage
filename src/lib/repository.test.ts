import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import { beforeEach, describe, expect, it } from "vitest";
import * as schema from "#/db/schema";
import { defaultBusinessHours } from "#/lib/domain";
import {
	loadUserData,
	removeEvent,
	removeJob,
	removeWall,
	upsertEvent,
	upsertJob,
	upsertWall,
} from "#/lib/repository";

type Method = "run" | "all" | "values" | "get";

/** The real migrations on an in-memory SQLite, behind Drizzle's proxy driver. */
function makeDb() {
	const sqlite = new DatabaseSync(":memory:");
	for (const file of readdirSync("drizzle").filter((f) => f.endsWith(".sql"))) {
		for (const stmt of readFileSync(`drizzle/${file}`, "utf8").split(
			"--> statement-breakpoint",
		)) {
			sqlite.exec(stmt);
		}
	}
	const run = (sql: string, params: unknown[], method: Method) => {
		const stmt = sqlite.prepare(sql);
		stmt.setReturnArrays(true);
		const args = params as SQLInputValue[];
		if (method === "run") {
			stmt.run(...args);
			return { rows: [] };
		}
		const rows = stmt.all(...args) as unknown as unknown[][];
		return { rows: (method === "get" ? rows[0] : rows) as unknown[] };
	};
	const db = drizzle(
		async (sql, params, method) => run(sql, params, method),
		async (batch) => batch.map((q) => run(q.sql, q.params, q.method)),
		{ schema },
	);
	for (const id of ["alice", "mallory"]) {
		sqlite
			.prepare(
				"insert into user (id, name, email, email_verified, created_at, updated_at) values (?, ?, ?, 1, 0, 0)",
			)
			.run(id, id, `${id}@example.com`);
	}
	return db as unknown as Parameters<typeof loadUserData>[0];
}

const jobInput = (patch = {}) => ({
	storeName: "カフェ",
	genre: "",
	hourlyWage: 1000,
	color: "#4f7cff",
	closingDay: "last" as const,
	payDay: 25,
	payMonthOffset: 1,
	minShiftMinutes: 180,
	bufferMinutes: 60,
	breakRule: "law" as const,
	customBreakMinutes: 0,
	nightStart: "22:00",
	nightEnd: "05:00",
	nightMultiplier: 1.25,
	overtimeThresholdMinutes: 480,
	overtimeMultiplier: 1.25,
	transportType: "none" as const,
	transportAmount: 0,
	businessHours: defaultBusinessHours(),
	...patch,
});
const shiftInput = (jobId: string, patch = {}) => ({
	kind: "shift" as const,
	title: "",
	startAt: "2026-03-10T01:00:00.000Z",
	endAt: "2026-03-10T07:00:00.000Z",
	jobId,
	actualBreakMinutes: null,
	note: "",
	...patch,
});

describe("repository", () => {
	let db: ReturnType<typeof makeDb>;
	let jobId: string;
	let eventId: string;
	let wallId: string;

	beforeEach(async () => {
		db = makeDb();
		jobId = (await upsertJob(db, "alice", jobInput())).id;
		eventId = (await upsertEvent(db, "alice", shiftInput(jobId))).id;
		wallId = (
			await upsertWall(db, "alice", {
				name: "壁",
				amount: 100,
				includeTransport: false,
			})
		).id;
	});

	it("seeds two walls once, even when first loads race", async () => {
		const [a, b] = await Promise.all([
			loadUserData(db, "mallory"),
			loadUserData(db, "mallory"),
		]);
		expect(a.walls).toHaveLength(2);
		expect(b.walls).toHaveLength(2);
		expect((await loadUserData(db, "mallory")).walls).toHaveLength(2);
	});

	it("shows a user only their own rows", async () => {
		const other = await loadUserData(db, "mallory");
		expect(other.jobs).toEqual([]);
		expect(other.events).toEqual([]);
		expect(other.walls.map((w) => w.id)).not.toContain(wallId);
	});

	it("refuses to overwrite another user's rows", async () => {
		await expect(
			upsertJob(db, "mallory", jobInput({ id: jobId, storeName: "x" })),
		).rejects.toThrow("Forbidden");
		const own = (await upsertJob(db, "mallory", jobInput())).id;
		await expect(
			upsertEvent(db, "mallory", shiftInput(own, { id: eventId })),
		).rejects.toThrow("Forbidden");
		await expect(
			upsertWall(db, "mallory", {
				id: wallId,
				name: "x",
				amount: 1,
				includeTransport: true,
			}),
		).rejects.toThrow("Forbidden");
		expect((await loadUserData(db, "alice")).jobs[0].storeName).toBe("カフェ");
	});

	it("refuses a shift that points at another user's job", async () => {
		await expect(upsertEvent(db, "mallory", shiftInput(jobId))).rejects.toThrow(
			"バイトを選択してください",
		);
	});

	it("ignores deletes of another user's rows", async () => {
		await removeEvent(db, "mallory", eventId);
		await removeJob(db, "mallory", jobId);
		await removeWall(db, "mallory", wallId);
		const mine = await loadUserData(db, "alice");
		expect(mine.jobs).toHaveLength(1);
		expect(mine.events).toHaveLength(1);
		expect(mine.walls.map((w) => w.id)).toContain(wallId);
	});

	it("deletes a job together with its shifts", async () => {
		await removeJob(db, "alice", jobId);
		const mine = await loadUserData(db, "alice");
		expect(mine.jobs).toEqual([]);
		expect(mine.events).toEqual([]);
	});
});
