import * as v from "valibot";

/** 00:00-23:59 */
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

const HOUR = 3_600_000;
export const MAX_SHIFT_HOURS = 48;
export const MAX_OTHER_EVENT_DAYS = 31;

const idString = v.pipe(v.string(), v.maxLength(100));
const text = (max: number, label: string) =>
	v.pipe(
		v.string(),
		v.trim(),
		v.maxLength(max, `${label}は${max}文字以内で入力してください`),
	);
const wholeNumber = (min: number, max: number) =>
	v.pipe(
		v.number(),
		v.integer("整数を入力してください"),
		v.minValue(min),
		v.maxValue(max),
	);
const multiplier = v.pipe(v.number(), v.minValue(1), v.maxValue(10));
/** ISO timestamp, normalised to UTC "Z" form so stored strings sort correctly. */
const timestamp = v.pipe(
	v.string(),
	v.isoTimestamp("開始・終了日時を入力してください"),
	v.check((s) => {
		const year = new Date(s).getUTCFullYear();
		return year >= 2000 && year <= 2100;
	}, "日付は2000年から2100年の範囲で入力してください"),
	v.transform((s) => new Date(s).toISOString()),
);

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
		id: v.optional(idString),
		storeName: v.pipe(
			text(100, "店舗名"),
			v.nonEmpty("店舗名を入力してください"),
		),
		genre: text(50, "ジャンル"),
		hourlyWage: v.pipe(
			v.number("時給は0より大きい値を入力してください"),
			v.finite("時給は0より大きい値を入力してください"),
			v.gtValue(0, "時給は0より大きい値を入力してください"),
			v.integer("時給は整数で入力してください"),
			v.maxValue(1_000_000, "時給が大きすぎます"),
		),
		color: v.pipe(v.string(), v.regex(/^#[0-9a-fA-F]{6}$/, "色が不正です")),
		closingDay: dayOrLast,
		payDay: dayOrLast,
		payMonthOffset: v.pipe(
			v.number(),
			v.integer(),
			v.minValue(0),
			v.maxValue(2),
		),
		minShiftMinutes: wholeNumber(30, 1440),
		bufferMinutes: wholeNumber(0, 1440),
		breakRule: v.picklist(["law", "custom", "none"]),
		customBreakMinutes: wholeNumber(0, 1440),
		nightStart: v.pipe(v.string(), v.regex(HHMM, "深夜開始時刻が不正です")),
		nightEnd: v.pipe(v.string(), v.regex(HHMM, "深夜終了時刻が不正です")),
		nightMultiplier: multiplier,
		overtimeThresholdMinutes: wholeNumber(0, 1440),
		overtimeMultiplier: multiplier,
		transportType: v.picklist(["none", "per_shift", "monthly"]),
		transportAmount: wholeNumber(0, 1_000_000),
		businessHours: v.pipe(
			v.array(BusinessHoursRowSchema),
			v.maxLength(12 * 7, "営業時間の行が多すぎます"),
			v.check(
				(rows) =>
					new Set(rows.map((r) => `${r.month}-${r.weekday}`)).size ===
					rows.length,
				"同じ月・曜日の営業時間が重複しています",
			),
		),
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
	id: v.optional(idString),
	name: v.pipe(text(100, "名称"), v.nonEmpty("名称を入力してください")),
	amount: v.pipe(
		v.number("金額は0より大きい値を入力してください"),
		v.finite("金額は0より大きい値を入力してください"),
		v.transform(Math.floor),
		v.minValue(1, "金額は0より大きい値を入力してください"),
		v.maxValue(1_000_000_000, "金額が大きすぎます"),
	),
	includeTransport: v.boolean(),
});
export type WallInput = v.InferOutput<typeof WallInputSchema>;

export const EventInputSchema = v.pipe(
	v.object({
		id: v.optional(idString),
		kind: v.picklist(["shift", "other"]),
		title: text(100, "タイトル"),
		startAt: timestamp,
		endAt: timestamp,
		jobId: v.nullable(idString),
		actualBreakMinutes: v.nullable(
			v.pipe(v.number(), v.integer("休憩時間は整数で入力してください")),
		),
		note: text(1000, "メモ"),
	}),
	v.check(
		(e) => new Date(e.endAt) > new Date(e.startAt),
		"終了日時は開始日時より後にしてください",
	),
	v.check(
		(e) =>
			e.kind !== "shift" ||
			Date.parse(e.endAt) - Date.parse(e.startAt) <= MAX_SHIFT_HOURS * HOUR,
		`シフトは${MAX_SHIFT_HOURS}時間以内にしてください`,
	),
	v.check(
		(e) =>
			Date.parse(e.endAt) - Date.parse(e.startAt) <=
			MAX_OTHER_EVENT_DAYS * 24 * HOUR,
		`予定は${MAX_OTHER_EVENT_DAYS}日以内にしてください`,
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

export const IdSchema = v.object({ id: v.pipe(idString, v.nonEmpty()) });
