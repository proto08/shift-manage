import { describe, expect, it } from "vitest";
import * as v from "valibot";
import { defaultBusinessHours } from "#/lib/domain";
import {
	EventInputSchema,
	IdSchema,
	JobInputSchema,
	WallInputSchema,
} from "#/lib/schemas";

const firstIssue = (schema: v.GenericSchema, input: unknown) => {
	const r = v.safeParse(schema, input);
	return r.success ? null : r.issues[0].message;
};
const ok = (schema: v.GenericSchema, input: unknown) =>
	v.safeParse(schema, input).success;

const hoursRow = (patch: object) => [
	{
		month: 1,
		weekday: 1,
		openTime: "10:00",
		closeTime: "22:00",
		isClosed: false,
		...patch,
	},
];

const validJob = () => ({
	storeName: "カフェA",
	genre: "",
	hourlyWage: 1200,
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
});
const job = (patch: object) => ({ ...validJob(), ...patch });
const hours = (patch: object) => job({ businessHours: hoursRow(patch) });

describe("JobInputSchema", () => {
	it("accepts a valid job and trims the store name", () => {
		const r = v.safeParse(JobInputSchema, job({ storeName: "  カフェA  " }));
		expect(r.success).toBe(true);
		if (r.success) expect(r.output.storeName).toBe("カフェA");
	});

	it("rejects an empty store name with the Japanese message", () => {
		expect(firstIssue(JobInputSchema, job({ storeName: "   " }))).toBe(
			"店舗名を入力してください",
		);
	});

	it("rejects a non-positive, NaN or infinite wage", () => {
		for (const hourlyWage of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
			expect(firstIssue(JobInputSchema, job({ hourlyWage }))).toBe(
				"時給は0より大きい値を入力してください",
			);
		}
	});

	it("only allows closing/pay days 1-28 or 'last'", () => {
		for (const day of [28, 1, "last"]) {
			expect(ok(JobInputSchema, job({ closingDay: day, payDay: day }))).toBe(
				true,
			);
		}
		for (const day of [0, 29, 1.5, "Last", "25"]) {
			expect(ok(JobInputSchema, job({ closingDay: day }))).toBe(false);
			expect(ok(JobInputSchema, job({ payDay: day }))).toBe(false);
		}
	});

	it("only allows pay month offsets 0, 1 and 2", () => {
		for (const payMonthOffset of [0, 1, 2]) {
			expect(ok(JobInputSchema, job({ payMonthOffset }))).toBe(true);
		}
		for (const payMonthOffset of [-1, 3, 1.5]) {
			expect(ok(JobInputSchema, job({ payMonthOffset }))).toBe(false);
		}
	});

	it("only allows known break rules and transport types", () => {
		for (const breakRule of ["law", "custom", "none"]) {
			expect(ok(JobInputSchema, job({ breakRule }))).toBe(true);
		}
		expect(ok(JobInputSchema, job({ breakRule: "always" }))).toBe(false);
		for (const transportType of ["none", "per_shift", "monthly"]) {
			expect(ok(JobInputSchema, job({ transportType }))).toBe(true);
		}
		expect(ok(JobInputSchema, job({ transportType: "yearly" }))).toBe(false);
	});

	it("accepts values on the boundary and rejects just past it", () => {
		expect(ok(JobInputSchema, job({ minShiftMinutes: 30 }))).toBe(true);
		expect(ok(JobInputSchema, job({ minShiftMinutes: 29 }))).toBe(false);
		expect(ok(JobInputSchema, job({ nightMultiplier: 1 }))).toBe(true);
		expect(ok(JobInputSchema, job({ nightMultiplier: 0.99 }))).toBe(false);
		expect(ok(JobInputSchema, job({ overtimeMultiplier: 1 }))).toBe(true);
		expect(ok(JobInputSchema, job({ overtimeMultiplier: 0.99 }))).toBe(false);
		expect(ok(JobInputSchema, job({ overtimeThresholdMinutes: 0 }))).toBe(true);
		expect(ok(JobInputSchema, job({ overtimeThresholdMinutes: -1 }))).toBe(
			false,
		);
		expect(ok(JobInputSchema, job({ bufferMinutes: 0 }))).toBe(true);
		expect(ok(JobInputSchema, job({ bufferMinutes: -1 }))).toBe(false);
		expect(ok(JobInputSchema, job({ customBreakMinutes: -1 }))).toBe(false);
		expect(ok(JobInputSchema, job({ transportAmount: -1 }))).toBe(false);
	});

	it("requires night start/end to be valid 24h clock times", () => {
		for (const t of ["00:00", "05:00", "22:00", "23:59"]) {
			expect(ok(JobInputSchema, job({ nightStart: t, nightEnd: t }))).toBe(
				true,
			);
		}
		for (const t of ["", "abc", "24:00", "25:00", "22:60", "9:00", "22:0"]) {
			expect(firstIssue(JobInputSchema, job({ nightStart: t }))).toBe(
				"深夜開始時刻が不正です",
			);
			expect(firstIssue(JobInputSchema, job({ nightEnd: t }))).toBe(
				"深夜終了時刻が不正です",
			);
		}
	});

	describe("business hours", () => {
		it("requires HH:MM open and close times", () => {
			expect(firstIssue(JobInputSchema, hours({ openTime: "9:00" }))).toBe(
				"営業時間の開始時刻が不正です",
			);
			expect(firstIssue(JobInputSchema, hours({ closeTime: "late" }))).toBe(
				"営業時間の終了時刻が不正です",
			);
		});

		it("limits the open time to a real clock time", () => {
			for (const openTime of ["24:00", "10:60"]) {
				expect(firstIssue(JobInputSchema, hours({ openTime }))).toBe(
					"営業時間の形式が不正です",
				);
			}
		});

		it("allows a close time past midnight, up to 30:59, but not beyond", () => {
			for (const closeTime of ["24:00", "26:00", "29:59", "30:59"]) {
				expect(ok(JobInputSchema, hours({ closeTime }))).toBe(true);
			}
			for (const closeTime of ["31:00", "48:00", "99:00", "22:60"]) {
				expect(firstIssue(JobInputSchema, hours({ closeTime }))).toBe(
					"営業時間の形式が不正です",
				);
			}
		});

		it("rejects an open time equal to the close time", () => {
			expect(firstIssue(JobInputSchema, hours({ closeTime: "10:00" }))).toBe(
				"営業時間の開始と終了が同じ曜日があります",
			);
		});

		it("does not validate times on closed days", () => {
			expect(
				ok(
					JobInputSchema,
					hours({ isClosed: true, openTime: "bad", closeTime: "bad" }),
				),
			).toBe(true);
		});
	});
});

const wall = (patch: object) => ({
	name: "103万",
	amount: 1_030_000,
	includeTransport: false,
	...patch,
});

describe("WallInputSchema", () => {
	const MSG = "金額は0より大きい値を入力してください";

	it("floors the amount and trims the name", () => {
		const r = v.safeParse(
			WallInputSchema,
			wall({ name: " 103万 ", amount: 1_030_000.9 }),
		);
		expect(r.success && r.output).toMatchObject({
			name: "103万",
			amount: 1_030_000,
		});
	});

	it("rejects an amount that is below 1 after flooring", () => {
		for (const amount of [
			0,
			-5,
			0.5,
			0.99,
			Number.NaN,
			Number.POSITIVE_INFINITY,
		]) {
			expect(firstIssue(WallInputSchema, wall({ amount }))).toBe(MSG);
		}
		expect(ok(WallInputSchema, wall({ amount: 1 }))).toBe(true);
		expect(ok(WallInputSchema, wall({ amount: 1.5 }))).toBe(true);
	});

	it("rejects an empty name", () => {
		expect(firstIssue(WallInputSchema, wall({ name: "  " }))).toBe(
			"名称を入力してください",
		);
	});
});

describe("EventInputSchema", () => {
	const START = "2026-03-10T01:00:00.000Z";
	const END = "2026-03-10T07:00:00.000Z"; // 6h later = 360 minutes
	const ev = (patch: object) => ({
		kind: "shift" as const,
		title: "",
		startAt: START,
		endAt: END,
		jobId: "job_a",
		actualBreakMinutes: null,
		note: "",
		...patch,
	});

	it("accepts a valid shift and a valid other event", () => {
		expect(ok(EventInputSchema, ev({}))).toBe(true);
		expect(
			ok(EventInputSchema, ev({ kind: "other", jobId: null, title: "授業" })),
		).toBe(true);
	});

	it("requires the end to be strictly after the start", () => {
		const MSG = "終了日時は開始日時より後にしてください";
		expect(firstIssue(EventInputSchema, ev({ endAt: START }))).toBe(MSG);
		expect(
			firstIssue(EventInputSchema, ev({ endAt: "2026-03-10T00:59:00.000Z" })),
		).toBe(MSG);
	});

	it("requires a job for shifts only", () => {
		const MSG = "バイトを選択してください";
		expect(firstIssue(EventInputSchema, ev({ jobId: null }))).toBe(MSG);
		expect(firstIssue(EventInputSchema, ev({ jobId: "" }))).toBe(MSG);
		expect(ok(EventInputSchema, ev({ kind: "other", jobId: null }))).toBe(true);
	});

	it("keeps an explicit break shorter than the shift", () => {
		const MSG = "休憩時間は勤務時間未満にしてください";
		expect(ok(EventInputSchema, ev({ actualBreakMinutes: 0 }))).toBe(true);
		expect(ok(EventInputSchema, ev({ actualBreakMinutes: 359 }))).toBe(true);
		expect(firstIssue(EventInputSchema, ev({ actualBreakMinutes: 360 }))).toBe(
			MSG,
		);
		expect(firstIssue(EventInputSchema, ev({ actualBreakMinutes: -1 }))).toBe(
			MSG,
		);
	});

	it("does not apply the break rule to other events", () => {
		expect(
			ok(
				EventInputSchema,
				ev({ kind: "other", jobId: null, actualBreakMinutes: 9999 }),
			),
		).toBe(true);
	});

	it("rejects malformed timestamps", () => {
		const MSG = "開始・終了日時を入力してください";
		expect(firstIssue(EventInputSchema, ev({ startAt: "tomorrow" }))).toBe(MSG);
		expect(firstIssue(EventInputSchema, ev({ endAt: "" }))).toBe(MSG);
	});
});

const event = (startAt: string, endAt: string, kind = "shift") => ({
	kind,
	title: "",
	startAt,
	endAt,
	jobId: kind === "shift" ? "job_a" : null,
	actualBreakMinutes: null,
	note: "",
});

describe("input limits", () => {
	it("caps how long a shift or another event can be", () => {
		const start = "2026-03-01T00:00:00.000Z";
		const ev = (end: string, kind?: string) => event(start, end, kind);
		expect(ok(EventInputSchema, ev("2026-03-03T00:00:00.000Z"))).toBe(true);
		expect(ok(EventInputSchema, ev("2026-03-03T00:01:00.000Z"))).toBe(false);
		expect(ok(EventInputSchema, ev("2026-04-01T00:00:00.000Z", "other"))).toBe(
			true,
		);
		expect(ok(EventInputSchema, ev("2026-04-01T00:01:00.000Z", "other"))).toBe(
			false,
		);
		expect(
			ok(
				EventInputSchema,
				event("0001-01-01T00:00:00.000Z", "9999-12-31T00:00:00.000Z"),
			),
		).toBe(false);
	});

	it("stores timestamps in UTC form", () => {
		const r = v.safeParse(
			EventInputSchema,
			event("2026-03-10T10:00:00+09:00", "2026-03-10T16:00:00+09:00"),
		);
		expect(r.success && r.output.startAt).toBe("2026-03-10T01:00:00.000Z");
	});

	it("rejects non-hex colours, fractional wages and duplicate hour rows", () => {
		expect(ok(JobInputSchema, job({ color: "url(https://x)" }))).toBe(false);
		expect(ok(JobInputSchema, job({ hourlyWage: 1000.5 }))).toBe(false);
		const row = hoursRow({})[0];
		expect(ok(JobInputSchema, job({ businessHours: [row, row] }))).toBe(false);
	});
});

describe("IdSchema", () => {
	it("requires a non-empty id", () => {
		expect(ok(IdSchema, { id: "x" })).toBe(true);
		expect(ok(IdSchema, { id: "" })).toBe(false);
		expect(ok(IdSchema, {})).toBe(false);
	});
});
