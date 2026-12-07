/* Domain logic ported 1:1 from the original app.js (payroll, income, recommendations). */

export type BusinessHoursRow = {
	month: number;
	weekday: number;
	openTime: string;
	closeTime: string;
	isClosed: boolean;
};

export type Job = {
	id: string;
	storeName: string;
	genre: string;
	hourlyWage: number;
	color: string;
	closingDay: number | "last";
	payDay: number | "last";
	payMonthOffset: number;
	minShiftMinutes: number;
	bufferMinutes: number;
	breakRule: "law" | "custom" | "none";
	customBreakMinutes: number;
	nightStart: string;
	nightEnd: string;
	nightMultiplier: number;
	overtimeThresholdMinutes: number;
	overtimeMultiplier: number;
	transportType: "none" | "per_shift" | "monthly";
	transportAmount: number;
	businessHours: BusinessHoursRow[];
};

export type ShiftEvent = {
	id: string;
	kind: "shift" | "other";
	title: string;
	startAt: string;
	endAt: string;
	jobId: string | null;
	actualBreakMinutes: number | null;
	note: string;
};

export type Wall = {
	id: string;
	name: string;
	amount: number;
	includeTransport: boolean;
};

export type UserData = { jobs: Job[]; events: ShiftEvent[]; walls: Wall[] };

export type Pay = {
	total: number;
	basePay: number;
	nightPay: number;
	otPay: number;
	transportPay: number;
	workMinutes: number;
	breakMinutes: number;
	nightMinutes: number;
	otMinutes: number;
	payDate: Date;
};

export type Enriched = { event: ShiftEvent; job: Job; pay: Pay };

// ---------- Utilities ----------
export const pad2 = (n: number) => String(n).padStart(2, "0");
export const clamp = (n: number, a: number, b: number) =>
	Math.max(a, Math.min(b, n));
export const yen = (n: number) =>
	`¥${Math.round(n || 0).toLocaleString("ja-JP")}`;
export const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
export const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];
export const COLORS = [
	"#4f7cff",
	"#10b981",
	"#f59e0b",
	"#ef4444",
	"#8b5cf6",
	"#06b6d4",
	"#ec4899",
	"#64748b",
];
export const fmtDate = (d: Date) =>
	`${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
export const fmtDow = (d: Date) => WEEKDAYS[d.getDay()];
export const fmtDateFull = (d: Date) => `${fmtDate(d)}(${fmtDow(d)})`;
export const fmtTime = (d: Date) =>
	`${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
export const fmtDateTime = (d: Date) => `${fmtDateFull(d)} ${fmtTime(d)}`;
export const toLocalInput = (d: Date) =>
	`${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
export const parseLocalInput = (v: string) => {
	const d = new Date(v);
	return Number.isNaN(d.getTime()) ? null : d;
};
export const startOfDay = (d: Date) =>
	new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d: Date, n: number) => {
	const x = new Date(d);
	x.setDate(x.getDate() + n);
	return x;
};
export const addMonths = (d: Date, n: number) =>
	new Date(d.getFullYear(), d.getMonth() + n, 1);
export const sameDay = (a: Date, b: Date) =>
	a.getFullYear() === b.getFullYear() &&
	a.getMonth() === b.getMonth() &&
	a.getDate() === b.getDate();
export const monthKey = (d: Date) =>
	`${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
export const minutesBetween = (a: Date, b: Date) =>
	Math.round((b.getTime() - a.getTime()) / 60000);
const overlapMinutes = (aS: Date, aE: Date, bS: Date, bE: Date) =>
	Math.max(
		0,
		(Math.min(aE.getTime(), bE.getTime()) -
			Math.max(aS.getTime(), bS.getTime())) /
			60000,
	);
export const toDateInput = (d: Date) =>
	`${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const fromDateInput = (v: string) => {
	const [y, m, d] = v.split("-").map(Number);
	return new Date(y, m - 1, d);
};
export const getWeekStart = (d: Date) => {
	const x = startOfDay(d);
	x.setDate(x.getDate() - x.getDay());
	return x;
};
const mixWithWhite = (c: number) => Math.round(c * 0.18 + 255 * 0.82);
export const hexToSoft = (hex: string) => {
	const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || "#4f7cff");
	if (!m) return "#eef4ff";
	return `rgb(${mixWithWhite(Number.parseInt(m[1], 16))},${mixWithWhite(Number.parseInt(m[2], 16))},${mixWithWhite(Number.parseInt(m[3], 16))})`;
};

export function defaultBusinessHours(): BusinessHoursRow[] {
	const rows: BusinessHoursRow[] = [];
	for (let m = 1; m <= 12; m++) {
		for (let wd = 0; wd < 7; wd++) {
			rows.push({
				month: m,
				weekday: wd,
				openTime: "10:00",
				closeTime: "22:00",
				isClosed: wd === 0,
			});
		}
	}
	return rows;
}

export const payRuleLabel = (j: Job) =>
	`${j.closingDay === "last" ? "末" : `${j.closingDay}日`}締め/${j.payMonthOffset === 0 ? "当月" : j.payMonthOffset === 1 ? "翌月" : "翌々月"}${j.payDay === "last" ? "末" : `${j.payDay}日`}払`;

// ---------- Payday / payroll ----------
export function closingDateFor(workDate: Date, closingDay: number | "last") {
	const y = workDate.getFullYear();
	const m = workDate.getMonth();
	const d = workDate.getDate();
	const lastOfMonth = new Date(y, m + 1, 0).getDate();
	const closeThisMonthDay =
		closingDay === "last"
			? lastOfMonth
			: Math.min(Number(closingDay), lastOfMonth);
	let closeY = y;
	let closeM = m;
	if (d > closeThisMonthDay) {
		const nm = new Date(y, m + 1, 1);
		closeY = nm.getFullYear();
		closeM = nm.getMonth();
	}
	const last = new Date(closeY, closeM + 1, 0).getDate();
	const cd = closingDay === "last" ? last : Math.min(Number(closingDay), last);
	return new Date(closeY, closeM, cd);
}

export function payDateFor(workDate: Date, job: Job) {
	const close = closingDateFor(workDate, job.closingDay);
	const offset = Number(job.payMonthOffset || 0);
	const payMonth = new Date(close.getFullYear(), close.getMonth() + offset, 1);
	const last = new Date(
		payMonth.getFullYear(),
		payMonth.getMonth() + 1,
		0,
	).getDate();
	const day = job.payDay === "last" ? last : Math.min(Number(job.payDay), last);
	return new Date(payMonth.getFullYear(), payMonth.getMonth(), day);
}

const parseHM = (hm: string) => {
	const [h, m] = hm.split(":").map(Number);
	return h * 60 + m;
};

function calcNightMinutes(start: Date, end: Date, job: Job) {
	const ns = parseHM(job.nightStart ?? "22:00");
	const ne = parseHM(job.nightEnd ?? "05:00");
	if (ns === ne) return 0;
	let total = 0;
	const day = startOfDay(addDays(start, -1));
	// Rows saved before the duration limit must not be able to hang the page.
	const lastDay = addDays(start, 32);
	const endDay = startOfDay(addDays(end < lastDay ? end : lastDay, 1));
	for (let d = new Date(day); d <= endDay; d = addDays(d, 1)) {
		const base = startOfDay(d);
		const at = (mins: number) =>
			new Date(
				base.getFullYear(),
				base.getMonth(),
				base.getDate(),
				Math.floor(mins / 60),
				mins % 60,
			);
		const segs: [Date, Date][] = [];
		if (ns < ne) {
			segs.push([at(ns), at(ne)]);
		} else {
			segs.push([at(ns), addDays(base, 1)]);
			segs.push([base, at(ne)]);
		}
		for (const [s, e] of segs) total += overlapMinutes(start, end, s, e);
	}
	return total;
}

function defaultBreakMinutes(grossMinutes: number, job: Job) {
	if (job.breakRule === "none") return 0;
	if (job.breakRule === "custom")
		return clamp(Number(job.customBreakMinutes || 0), 0, grossMinutes);
	if (grossMinutes > 8 * 60) return 60;
	if (grossMinutes > 6 * 60) return 45;
	return 0;
}

export function calcShiftPay(
	event: Pick<ShiftEvent, "startAt" | "endAt" | "actualBreakMinutes">,
	job: Job,
	options: { firstInPayMonth?: boolean } = {},
): Pay {
	const start = new Date(event.startAt);
	const end = new Date(event.endAt);
	const gross = Math.max(0, minutesBetween(start, end));
	const breakMin =
		event.actualBreakMinutes != null &&
		(event.actualBreakMinutes as unknown) !== ""
			? clamp(Number(event.actualBreakMinutes), 0, gross)
			: defaultBreakMinutes(gross, job);
	const work = Math.max(0, gross - breakMin);
	const rawNight = calcNightMinutes(start, end, job);
	const nonNight = Math.max(0, gross - rawNight);
	const breakFromNonNight = Math.min(breakMin, nonNight);
	const breakFromNight = breakMin - breakFromNonNight;
	const night = Math.max(0, rawNight - breakFromNight);
	const otThreshold = Number(job.overtimeThresholdMinutes ?? 480);
	const ot = Math.max(0, work - otThreshold);
	const wage = Number(job.hourlyWage || 0);
	const nightMult = Number(job.nightMultiplier || 1.25);
	const otMult = Number(job.overtimeMultiplier || 1.25);
	const basePay = (wage * work) / 60;
	const nightPay = ((wage * night) / 60) * (nightMult - 1);
	const otPay = ((wage * ot) / 60) * (otMult - 1);
	let transportPay = 0;
	if (job.transportType === "per_shift")
		transportPay = Number(job.transportAmount || 0);
	if (job.transportType === "monthly" && options.firstInPayMonth)
		transportPay = Number(job.transportAmount || 0);
	const total = Math.floor(basePay + nightPay + otPay + transportPay);
	const payDate = payDateFor(start, job);
	return {
		total,
		basePay: Math.floor(basePay),
		nightPay: Math.floor(nightPay),
		otPay: Math.floor(otPay),
		transportPay: Math.floor(transportPay),
		workMinutes: work,
		breakMinutes: breakMin,
		nightMinutes: night,
		otMinutes: ot,
		payDate,
	};
}

// ---------- Lookups & history ----------
export const getJob = (data: UserData, id: string | null | undefined) =>
	data.jobs.find((j) => j.id === id);
export const getWall = (data: UserData, id: string | null | undefined) =>
	data.walls.find((w) => w.id === id);
export const getEvent = (data: UserData, id: string | null | undefined) =>
	data.events.find((e) => e.id === id);

export function getShiftEvents(data: UserData) {
	return data.events
		.filter((e) => e.kind === "shift" && getJob(data, e.jobId))
		.toSorted(
			(a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
		);
}

/** Recent shift patterns used to auto-fill new entries. Distinct job/time/break combos only. */
export function shiftHistory(data: UserData, limit = 20) {
	const shifts = data.events
		.filter((e) => e.kind === "shift" && getJob(data, e.jobId))
		.toSorted(
			(a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime(),
		);
	const seen = new Set<string>();
	const out: ShiftEvent[] = [];
	for (const e of shifts) {
		const s = new Date(e.startAt);
		const en = new Date(e.endAt);
		const key = [
			e.jobId,
			fmtTime(s),
			fmtTime(en),
			e.actualBreakMinutes ?? "",
		].join("|");
		if (seen.has(key)) continue;
		seen.add(key);
		out.push(e);
		if (out.length >= limit) break;
	}
	return out;
}

export function pickShiftTemplate(data: UserData, date: Date) {
	const history = shiftHistory(data, 60);
	return (
		history.find((e) => new Date(e.startAt).getDay() === date.getDay()) ||
		history[0] ||
		null
	);
}

function computeMonthlyTransportFlags(data: UserData, events: ShiftEvent[]) {
	const seen = new Set<string>();
	const flags: Record<string, boolean> = {};
	for (const e of events) {
		const job = getJob(data, e.jobId);
		if (!job) continue;
		const pay = calcShiftPay(e, job);
		const key = `${job.id}|${pay.payDate.getFullYear()}-${pay.payDate.getMonth()}`;
		if (job.transportType === "monthly" && !seen.has(key)) {
			flags[e.id] = true;
			seen.add(key);
		} else flags[e.id] = false;
	}
	return flags;
}

export function allShiftEnriched(data: UserData): Enriched[] {
	const shifts = getShiftEvents(data);
	const monthlyFlags = computeMonthlyTransportFlags(data, shifts);
	return shifts.map((e) => {
		const job = getJob(data, e.jobId) as Job;
		return {
			event: e,
			job,
			pay: calcShiftPay(e, job, { firstInPayMonth: monthlyFlags[e.id] }),
		};
	});
}

// ---------- Aggregation ----------
const isInPaidMonth = (payDate: Date, monthStr: string) => {
	const [y, m] = monthStr.split("-").map(Number);
	return payDate.getFullYear() === y && payDate.getMonth() + 1 === m;
};
const isInWorkedMonth = (startAt: string, monthStr: string) => {
	const d = new Date(startAt);
	const [y, m] = monthStr.split("-").map(Number);
	return d.getFullYear() === y && d.getMonth() + 1 === m;
};

export function incomeSummary(
	data: UserData,
	monthStr: string,
	basis: "paid" | "worked",
	/** "Now" for the confirmed/projected split; injectable for tests. */
	asOf: Date = new Date(),
) {
	const items = allShiftEnriched(data);
	const inMonth = items.filter((x) =>
		basis === "paid"
			? isInPaidMonth(x.pay.payDate, monthStr)
			: isInWorkedMonth(x.event.startAt, monthStr),
	);
	const total = inMonth.reduce((s, x) => s + x.pay.total, 0);
	const byJob: Record<
		string,
		{ job: Job; total: number; minutes: number; count: number }
	> = {};
	for (const x of inMonth) {
		byJob[x.job.id] ||= { job: x.job, total: 0, minutes: 0, count: 0 };
		byJob[x.job.id].total += x.pay.total;
		byJob[x.job.id].minutes += x.pay.workMinutes;
		byJob[x.job.id].count += 1;
	}
	const [y] = monthStr.split("-").map(Number);
	const yearItems = items.filter((x) => x.pay.payDate.getFullYear() === y);
	const today = startOfDay(asOf);
	const confirmed = yearItems
		.filter((x) => startOfDay(x.pay.payDate) <= today)
		.reduce((s, x) => s + x.pay.total, 0);
	const projected = yearItems.reduce((s, x) => s + x.pay.total, 0);
	return {
		monthStr,
		basis,
		total,
		byJob: Object.values(byJob).toSorted((a, b) => b.total - a.total),
		confirmed,
		projected,
		year: y,
		items: inMonth,
	};
}

export type WallProgress = {
	wall: Wall;
	projected: number;
	remaining: number;
	ratio: number;
};

export function wallProgress(
	data: UserData,
	wall: Wall,
	year: number,
): WallProgress {
	const items = allShiftEnriched(data).filter(
		(x) => x.pay.payDate.getFullYear() === year,
	);
	const projected = items.reduce(
		(s, x) =>
			s +
			x.pay.basePay +
			x.pay.nightPay +
			x.pay.otPay +
			(wall.includeTransport ? x.pay.transportPay : 0),
		0,
	);
	return {
		wall,
		projected,
		remaining: wall.amount - projected,
		ratio: wall.amount > 0 ? projected / wall.amount : 0,
	};
}

// ---------- Recommendations ----------
function businessHoursFor(job: Job, date: Date) {
	const month = date.getMonth() + 1;
	const weekday = date.getDay();
	const row = (job.businessHours || []).find(
		(r) => Number(r.month) === month && Number(r.weekday) === weekday,
	);
	if (!row || row.isClosed) return null;
	const [oh, om] = row.openTime.split(":").map(Number);
	const [ch, cm] = row.closeTime.split(":").map(Number);
	const open = new Date(
		date.getFullYear(),
		date.getMonth(),
		date.getDate(),
		oh,
		om,
	);
	let close = new Date(
		date.getFullYear(),
		date.getMonth(),
		date.getDate(),
		ch,
		cm,
	);
	if (ch >= 24)
		close = new Date(
			date.getFullYear(),
			date.getMonth(),
			date.getDate(),
			ch - 24,
			cm,
			0,
		);
	if (close <= open) close = addDays(close, 1);
	return { open, close };
}

export function eventsOnDate(data: UserData, date: Date) {
	const dayStart = startOfDay(date);
	const dayEnd = addDays(dayStart, 1);
	return data.events.filter(
		(e) => new Date(e.startAt) < dayEnd && new Date(e.endAt) > dayStart,
	);
}

function subtractIntervals(
	baseStart: Date,
	baseEnd: Date,
	blocks: ShiftEvent[],
) {
	let free = [{ start: baseStart, end: baseEnd }];
	const sorted = blocks
		.map((b) => ({ start: new Date(b.startAt), end: new Date(b.endAt) }))
		.toSorted((a, b) => a.start.getTime() - b.start.getTime());
	for (const b of sorted) {
		const next: typeof free = [];
		for (const f of free) {
			if (b.end <= f.start || b.start >= f.end) {
				next.push(f);
				continue;
			}
			if (b.start > f.start) next.push({ start: f.start, end: b.start });
			if (b.end < f.end) next.push({ start: b.end, end: f.end });
		}
		free = next;
	}
	return free.filter((f) => f.end > f.start);
}

export type Recommendation = {
	job: Job;
	start: Date;
	end: Date;
	maxEnd: Date;
	minMinutes: number;
	pay: Pay;
	exceeds: boolean;
	wallImpacts: { wall: Wall; before: number; after: number; amount: number }[];
};

export function generateRecommendations(
	data: UserData,
	fromDate: Date,
	toDate: Date,
	jobIdFilter = "",
	/** "Now": candidates before it are dropped or rounded up to 5 minutes; injectable for tests. */
	now: Date = new Date(),
): Recommendation[] {
	const jobs = data.jobs.filter((j) => !jobIdFilter || j.id === jobIdFilter);
	const results: Recommendation[] = [];
	const maxDays = 62;
	let dayCount = 0;
	for (
		let d = startOfDay(fromDate);
		d <= startOfDay(toDate) && dayCount < maxDays;
		d = addDays(d, 1), dayCount++
	) {
		const blocks = eventsOnDate(data, d);
		for (const job of jobs) {
			const hours = businessHoursFor(job, d);
			if (!hours) continue;
			const freeIntervals = subtractIntervals(hours.open, hours.close, blocks);
			for (const f of freeIntervals) {
				let s = new Date(f.start);
				let e = new Date(f.end);
				const buffer = Number(job.bufferMinutes || 0);
				const half = Math.floor(buffer / 2);
				const touchesStartEvent = blocks.some(
					(b) => new Date(b.endAt).getTime() === f.start.getTime(),
				);
				const touchesEndEvent = blocks.some(
					(b) => new Date(b.startAt).getTime() === f.end.getTime(),
				);
				if (touchesStartEvent) s = new Date(s.getTime() + half * 60000);
				if (touchesEndEvent) e = new Date(e.getTime() - half * 60000);
				const minMin = Number(job.minShiftMinutes || 180);
				if (minutesBetween(s, e) < minMin) continue;
				if (e <= now) continue;
				if (s < now) s = new Date(Math.ceil(now.getTime() / 300000) * 300000);
				if (minutesBetween(s, e) < minMin) continue;
				const start = s;
				const end = new Date(s.getTime() + minMin * 60000);
				const pay = calcShiftPay(
					{
						startAt: start.toISOString(),
						endAt: end.toISOString(),
						actualBreakMinutes: null,
					},
					job,
				);
				const year = pay.payDate.getFullYear();
				const wallImpacts = data.walls.map((w) => {
					const prog = wallProgress(data, w, year);
					const add =
						pay.basePay +
						pay.nightPay +
						pay.otPay +
						(w.includeTransport ? pay.transportPay : 0);
					return {
						wall: w,
						before: prog.projected,
						after: prog.projected + add,
						amount: w.amount,
					};
				});
				results.push({
					job,
					start,
					end,
					maxEnd: e,
					minMinutes: minMin,
					pay,
					exceeds: wallImpacts.some((wi) => wi.after > wi.amount),
					wallImpacts,
				});
			}
		}
	}
	const sortedResults = results.toSorted((a, b) => {
		if (a.exceeds !== b.exceeds) return a.exceeds ? 1 : -1;
		const hw = Number(b.job.hourlyWage) - Number(a.job.hourlyWage);
		if (hw !== 0) return hw;
		return a.start.getTime() - b.start.getTime();
	});
	return sortedResults.slice(0, 10);
}
