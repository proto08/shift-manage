import * as v from "valibot";

/** 00:00-23:59 */
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

const dayOrLast = v.union([
	v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(28)),
	v.literal("last"),
]);

export const BusinessHoursRowSchema = v.object({
	month: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(12)),
	weekday: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(6)),
	openTime: v.string(),
	closeTime: v.string(),
	isClosed: v.boolean(),
});

export const JobInputSchema = v.pipe(
	v.object({
		id: v.optional(v.string()),
		storeName: v.pipe(
			v.string(),
			v.trim(),
			v.nonEmpty("店舗名を入力してください"),
		),
		genre: v.pipe(v.string(), v.trim()),
		hourlyWage: v.pipe(
			v.number("時給は0より大きい値を入力してください"),
			v.finite("時給は0より大きい値を入力してください"),
			v.gtValue(0, "時給は0より大きい値を入力してください"),
		),
		color: v.string(),
		closingDay: dayOrLast,
		payDay: dayOrLast,
		payMonthOffset: v.pipe(
			v.number(),
			v.integer(),
			v.minValue(0),
			v.maxValue(2),
		),
		minShiftMinutes: v.pipe(v.number(), v.minValue(30)),
		bufferMinutes: v.pipe(v.number(), v.minValue(0)),
		breakRule: v.picklist(["law", "custom", "none"]),
		customBreakMinutes: v.pipe(v.number(), v.minValue(0)),
		nightStart: v.pipe(v.string(), v.regex(HHMM, "深夜開始時刻が不正です")),
		nightEnd: v.pipe(v.string(), v.regex(HHMM, "深夜終了時刻が不正です")),
		nightMultiplier: v.pipe(v.number(), v.minValue(1)),
		overtimeThresholdMinutes: v.pipe(v.number(), v.minValue(0)),
		overtimeMultiplier: v.pipe(v.number(), v.minValue(1)),
		transportType: v.picklist(["none", "per_shift", "monthly"]),
		transportAmount: v.pipe(v.number(), v.minValue(0)),
		businessHours: v.array(BusinessHoursRowSchema),
	}),
	v.check(
		(j) =>
			j.businessHours.every(
				(r) => r.isClosed || /^\d{2}:\d{2}$/.test(r.openTime),
			),
		"営業時間の開始時刻が不正です",
	),
	v.check(
		(j) =>
			j.businessHours.every(
				(r) => r.isClosed || /^\d{2}:\d{2}$/.test(r.closeTime),
			),
		"営業時間の終了時刻が不正です",
	),
	v.check(
		(j) =>
			j.businessHours.every((r) => {
				if (r.isClosed) return true;
				const [oh, om] = r.openTime.split(":").map(Number);
				const [ch, cm] = r.closeTime.split(":").map(Number);
				// Open is a clock time; close may run past midnight (24:00-30:59, e.g. 26:00).
				return !(oh > 23 || om > 59 || ch > 30 || cm > 59);
			}),
		"営業時間の形式が不正です",
	),
	v.check(
		(j) =>
			j.businessHours.every((r) => {
				if (r.isClosed) return true;
				const [oh, om] = r.openTime.split(":").map(Number);
				const [ch, cm] = r.closeTime.split(":").map(Number);
				return oh * 60 + om !== ch * 60 + cm;
			}),
		"営業時間の開始と終了が同じ曜日があります",
	),
);
export type JobInput = v.InferOutput<typeof JobInputSchema>;

export const WallInputSchema = v.object({
	id: v.optional(v.string()),
	name: v.pipe(v.string(), v.trim(), v.nonEmpty("名称を入力してください")),
	amount: v.pipe(
		v.number("金額は0より大きい値を入力してください"),
		v.finite("金額は0より大きい値を入力してください"),
		v.transform(Math.floor),
		v.minValue(1, "金額は0より大きい値を入力してください"),
	),
	includeTransport: v.boolean(),
});
export type WallInput = v.InferOutput<typeof WallInputSchema>;

export const EventInputSchema = v.pipe(
	v.object({
		id: v.optional(v.string()),
		kind: v.picklist(["shift", "other"]),
		title: v.string(),
		startAt: v.pipe(
			v.string(),
			v.isoTimestamp("開始・終了日時を入力してください"),
		),
		endAt: v.pipe(
			v.string(),
			v.isoTimestamp("開始・終了日時を入力してください"),
		),
		jobId: v.nullable(v.string()),
		actualBreakMinutes: v.nullable(v.number()),
		note: v.string(),
	}),
	v.check(
		(e) => new Date(e.endAt) > new Date(e.startAt),
		"終了日時は開始日時より後にしてください",
	),
	v.check((e) => e.kind !== "shift" || !!e.jobId, "バイトを選択してください"),
	v.check((e) => {
		if (e.kind !== "shift" || e.actualBreakMinutes == null) return true;
		const gross = Math.round(
			(new Date(e.endAt).getTime() - new Date(e.startAt).getTime()) / 60000,
		);
		return e.actualBreakMinutes >= 0 && e.actualBreakMinutes < gross;
	}, "休憩時間は勤務時間未満にしてください"),
);
export type EventInput = v.InferOutput<typeof EventInputSchema>;

export const IdSchema = v.object({ id: v.pipe(v.string(), v.nonEmpty()) });
