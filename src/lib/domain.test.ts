import { describe, expect, it } from "vitest";
import {
	addDays,
	allShiftEnriched,
	calcShiftPay,
	closingDateFor,
	defaultBusinessHours,
	fmtDateFull,
	fromDateInput,
	generateRecommendations,
	getEvent,
	getWeekStart,
	hexToSoft,
	incomeSummary,
	type Job,
	minutesBetween,
	parseLocalInput,
	payDateFor,
	payRuleLabel,
	pickShiftTemplate,
	type ShiftEvent,
	shiftHistory,
	toDateInput,
	toLocalInput,
	type UserData,
	type Wall,
	wallProgress,
	yen,
} from "#/lib/domain";

// Vitest runs these with TZ=Asia/Tokyo (see the "test" script); dates are built in local time.
// Nothing here reads the real clock: functions that depend on "now" get it injected.

const job = (patch: Partial<Job> = {}): Job => ({
	id: "job_a",
	storeName: "カフェA",
	genre: "カフェ",
	hourlyWage: 1000,
	color: "#4f7cff",
	closingDay: "last",
	payDay: 25,
	payMonthOffset: 1,
	minShiftMinutes: 180,
	bufferMinutes: 60,
	breakRule: "law",
	customBreakMinutes: 0,
	nightStart: "22:00",
	nightEnd: "05:00",
	nightMultiplier: 1.25,
	overtimeThresholdMinutes: 480,
	overtimeMultiplier: 1.25,
	transportType: "none",
	transportAmount: 0,
	businessHours: defaultBusinessHours(), // 10:00-22:00, Sundays closed
	...patch,
});

const at = (y: number, m: number, d: number, h = 0, min = 0) =>
	new Date(y, m - 1, d, h, min);
let seq = 0;
const shift = (
	start: Date,
	end: Date,
	patch: Partial<ShiftEvent> = {},
): ShiftEvent => ({
	id: `evt_${++seq}`,
	kind: "shift",
	title: "",
	startAt: start.toISOString(),
	endAt: end.toISOString(),
	jobId: "job_a",
	actualBreakMinutes: null,
	note: "",
	...patch,
});
/** A non-shift appointment, used to block time. */
const busy = (start: Date, end: Date) =>
	shift(start, end, { kind: "other", jobId: null, title: "用事" });
const pay = (
	start: Date,
	end: Date,
	j: Job = job(),
	brk: number | null = null,
) =>
	calcShiftPay(
		{
			startAt: start.toISOString(),
			endAt: end.toISOString(),
			actualBreakMinutes: brk,
		},
		j,
	);
const wall = (includeTransport: boolean, amount = 1_030_000): Wall => ({
	id: "w",
	name: "103万",
	amount,
	includeTransport,
});
const data = (patch: Partial<UserData> = {}): UserData => ({
	jobs: [job()],
	events: [],
	walls: [],
	...patch,
});
const pd = (d: Date) => toDateInput(d);
const at10 = (min: number) =>
	pay(at(2026, 3, 10, 10), at(2026, 3, 10, 10, min)).breakMinutes;
const sameMonth = (patch: Partial<Job>) => job({ payMonthOffset: 0, ...patch });
const monthly = (id = "job_a") =>
	job({ id, transportType: "monthly", transportAmount: 5000 });
const transports = (d: UserData) =>
	allShiftEnriched(d).map((x) => x.pay.transportPay);
const hist = (events: ShiftEvent[], limit?: number) =>
	shiftHistory(data({ events }), limit).map((e) => e.id);

describe("formatting & date helpers", () => {
	it("formats yen with grouping and rounds", () => {
		expect(yen(1234567)).toBe("¥1,234,567");
		expect(yen(0.6)).toBe("¥1");
		expect(yen(Number.NaN)).toBe("¥0");
	});

	it("round-trips datetime-local values", () => {
		const d = at(2026, 3, 9, 7, 5);
		expect(toLocalInput(d)).toBe("2026-03-09T07:05");
		expect(parseLocalInput("2026-03-09T07:05")?.getTime()).toBe(d.getTime());
		expect(parseLocalInput("")).toBeNull();
	});

	it("round-trips date inputs and formats weekdays in Japanese", () => {
		expect(pd(fromDateInput("2026-12-07"))).toBe("2026-12-07");
		expect(fmtDateFull(at(2026, 12, 7))).toBe("2026/12/7(月)");
	});

	it("starts weeks on Sunday", () => {
		expect(pd(getWeekStart(at(2026, 12, 9)))).toBe("2026-12-06");
		expect(pd(getWeekStart(at(2026, 12, 6)))).toBe("2026-12-06");
	});

	it("blends colors toward white", () => {
		expect(hexToSoft("#000000")).toBe("rgb(209,209,209)");
		expect(hexToSoft("not a color")).toBe("#eef4ff");
	});

	it("looks events up by id", () => {
		const e = busy(at(2026, 3, 10, 10), at(2026, 3, 10, 12));
		expect(getEvent(data({ events: [e] }), e.id)).toBe(e);
		expect(getEvent(data({ events: [e] }), "nope")).toBeUndefined();
	});
});

describe("closing & pay dates", () => {
	it("pays the next month on the pay day for end-of-month closing", () => {
		expect(pd(payDateFor(at(2026, 3, 10), job()))).toBe("2026-04-25");
		expect(pd(payDateFor(at(2026, 1, 31), job()))).toBe("2026-02-25");
	});

	it("rolls to the next closing month after the closing day", () => {
		const j = job({ closingDay: 15 });
		expect(pd(closingDateFor(at(2026, 3, 15), 15))).toBe("2026-03-15");
		expect(pd(closingDateFor(at(2026, 3, 16), 15))).toBe("2026-04-15");
		expect(pd(payDateFor(at(2026, 3, 15), j))).toBe("2026-04-25");
		expect(pd(payDateFor(at(2026, 3, 16), j))).toBe("2026-05-25");
	});

	it("crosses the year boundary", () => {
		// Dec 20, closes Dec 31, paid next month -> Jan 25 of the next year
		expect(pd(payDateFor(at(2026, 12, 20), job()))).toBe("2027-01-25");
		// closing day 15: Dec 16 closes Jan 15, paid Feb 25
		const j = job({ closingDay: 15 });
		expect(pd(closingDateFor(at(2026, 12, 16), 15))).toBe("2027-01-15");
		expect(pd(payDateFor(at(2026, 12, 16), j))).toBe("2027-02-25");
		expect(pd(payDateFor(at(2026, 11, 20), job({ payMonthOffset: 2 })))).toBe(
			"2027-01-25",
		);
	});

	it("clamps days to the month length, including leap years", () => {
		expect(pd(payDateFor(at(2026, 2, 3), sameMonth({ payDay: "last" })))).toBe(
			"2026-02-28",
		);
		expect(pd(payDateFor(at(2028, 2, 3), sameMonth({ payDay: "last" })))).toBe(
			"2028-02-29",
		);
		expect(pd(payDateFor(at(2026, 2, 3), sameMonth({ payDay: 28 })))).toBe(
			"2026-02-28",
		);
		// the schema forbids 29-31, but the domain clamps anyway
		expect(
			pd(payDateFor(at(2026, 2, 3), sameMonth({ payDay: 31 as number }))),
		).toBe("2026-02-28");
		// a closing day later than the month is long -> closes on the last day
		expect(pd(closingDateFor(at(2026, 2, 28), 31 as number))).toBe(
			"2026-02-28",
		);
		// work on Feb 29 (leap) is after closing day 28 -> closes Mar 28
		expect(pd(closingDateFor(at(2028, 2, 29), 28))).toBe("2028-03-28");
	});

	it("labels the pay rule", () => {
		expect(payRuleLabel(job())).toBe("末締め/翌月25日払");
		expect(
			payRuleLabel(job({ closingDay: 15, payMonthOffset: 0, payDay: "last" })),
		).toBe("15日締め/当月末払");
		expect(payRuleLabel(job({ payMonthOffset: 2 }))).toBe(
			"末締め/翌々月25日払",
		);
	});
});

describe("calcShiftPay", () => {
	it("pays plain hours with no statutory break up to 6h", () => {
		const p = pay(at(2026, 3, 10, 10), at(2026, 3, 10, 16));
		expect(p).toMatchObject({
			total: 6000,
			workMinutes: 360,
			breakMinutes: 0,
		});
	});

	it("deducts the legal break: 45min over 6h, 60min over 8h", () => {
		expect(pay(at(2026, 3, 10, 10), at(2026, 3, 10, 17))).toMatchObject({
			breakMinutes: 45,
			workMinutes: 375,
			total: 6250,
		});
		expect(pay(at(2026, 3, 10, 9), at(2026, 3, 10, 18))).toMatchObject({
			breakMinutes: 60,
			workMinutes: 480,
			total: 8000,
		});
	});

	it("applies the legal break thresholds as strictly greater-than", () => {
		expect(at10(360)).toBe(0); // exactly 6h: no break
		expect(at10(361)).toBe(45); // just over 6h
		expect(at10(480)).toBe(45); // exactly 8h: still 45
		expect(at10(481)).toBe(60); // just over 8h
	});

	it("adds the overtime premium beyond the threshold", () => {
		const p = pay(at(2026, 3, 10, 9), at(2026, 3, 10, 19));
		expect(p).toMatchObject({
			workMinutes: 540,
			otMinutes: 60,
			otPay: 250,
			total: 9250,
		});
	});

	it("treats an overtime threshold of 0 as 'everything is overtime'", () => {
		const p = pay(
			at(2026, 3, 10, 10),
			at(2026, 3, 10, 16),
			job({ overtimeThresholdMinutes: 0 }),
		);
		expect(p).toMatchObject({ otMinutes: 360, otPay: 1500, total: 7500 });
	});

	it("honours an explicit break (including 0) over the rule", () => {
		const p = pay(at(2026, 3, 10, 9), at(2026, 3, 10, 18), job(), 0);
		expect(p).toMatchObject({
			breakMinutes: 0,
			workMinutes: 540,
			otMinutes: 60,
			total: 9250,
		});
	});

	it("falls back to the rule when the break is blank, as a form would send", () => {
		const e = {
			startAt: at(2026, 3, 10, 9).toISOString(),
			endAt: at(2026, 3, 10, 18).toISOString(),
			actualBreakMinutes: "" as unknown as number,
		};
		expect(calcShiftPay(e, job()).breakMinutes).toBe(60);
	});

	it("caps any break at the shift length", () => {
		const start = at(2026, 3, 10, 10);
		const end = at(2026, 3, 10, 11);
		expect(pay(start, end, job(), 500)).toMatchObject({
			breakMinutes: 60,
			workMinutes: 0,
			total: 0,
		});
		expect(
			pay(start, end, job({ breakRule: "custom", customBreakMinutes: 120 }))
				.breakMinutes,
		).toBe(60);
	});

	it("supports custom and no-break rules", () => {
		const start = at(2026, 3, 10, 10);
		const end = at(2026, 3, 10, 18);
		expect(
			pay(start, end, job({ breakRule: "custom", customBreakMinutes: 30 }))
				.breakMinutes,
		).toBe(30);
		expect(pay(start, end, job({ breakRule: "none" })).breakMinutes).toBe(0);
	});

	describe("night premium", () => {
		it("adds the premium for minutes inside the night window", () => {
			const p = pay(at(2026, 3, 10, 18), at(2026, 3, 10, 23));
			expect(p).toMatchObject({ nightMinutes: 60, nightPay: 250, total: 5250 });
		});

		it("handles shifts crossing midnight", () => {
			const p = pay(at(2026, 3, 10, 21), at(2026, 3, 11, 2));
			expect(p).toMatchObject({
				nightMinutes: 240,
				nightPay: 1000,
				total: 6000,
			});
		});

		it("handles a window that does not cross midnight", () => {
			const j = job({ nightStart: "00:00", nightEnd: "05:00" });
			const p = pay(at(2026, 3, 10, 3), at(2026, 3, 10, 8), j);
			expect(p).toMatchObject({
				nightMinutes: 120,
				nightPay: 500,
				total: 5500,
			});
		});

		it("has no night premium when start equals end", () => {
			const j = job({ nightStart: "22:00", nightEnd: "22:00" });
			const p = pay(at(2026, 3, 10, 18), at(2026, 3, 10, 23), j);
			expect(p).toMatchObject({ nightMinutes: 0, nightPay: 0, total: 5000 });
		});

		it("takes breaks from daytime minutes before night minutes", () => {
			const p = pay(at(2026, 3, 10, 18), at(2026, 3, 10, 23), job(), 60);
			expect(p).toMatchObject({
				workMinutes: 240,
				nightMinutes: 60,
				total: 4250,
			});
		});

		it("takes the break from night minutes when there are no daytime minutes", () => {
			// 22:00-03:00 is all night: a 30min break comes out of it.
			const p = pay(at(2026, 3, 10, 22), at(2026, 3, 11, 3), job(), 30);
			expect(p).toMatchObject({
				workMinutes: 270,
				nightMinutes: 270,
				total: 5625,
			});
		});

		it("stacks night, overtime and the legal break", () => {
			const p = pay(at(2026, 3, 10, 14), at(2026, 3, 11, 2));
			expect(p).toMatchObject({
				breakMinutes: 60,
				workMinutes: 660,
				nightMinutes: 240,
				otMinutes: 180,
				total: 12750,
			});
		});
	});

	it("adds per-shift transport, and monthly transport only when flagged", () => {
		const start = at(2026, 3, 10, 10);
		const end = at(2026, 3, 10, 16);
		expect(
			pay(start, end, job({ transportType: "per_shift", transportAmount: 300 }))
				.total,
		).toBe(6300);
		const monthlyJob = job({
			transportType: "monthly",
			transportAmount: 5000,
		});
		const e = {
			startAt: start.toISOString(),
			endAt: end.toISOString(),
			actualBreakMinutes: null,
		};
		expect(calcShiftPay(e, monthlyJob).total).toBe(6000);
		expect(calcShiftPay(e, monthlyJob, { firstInPayMonth: true }).total).toBe(
			11000,
		);
	});

	it("bounds the night-time loop for absurdly long stored shifts", () => {
		const p = pay(at(2026, 1, 1), at(2900, 1, 1));
		// only about 35 calendar days (7 night hours each) are scanned
		expect(p.nightMinutes).toBeLessThanOrEqual(35 * 7 * 60);
	});

	it("floors fractional yen per shift", () => {
		expect(
			pay(
				at(2026, 3, 10, 10),
				at(2026, 3, 10, 10, 20),
				job({ hourlyWage: 1001 }),
			).total,
		).toBe(333);
	});
});

describe("allShiftEnriched", () => {
	it("charges monthly transport once per job per pay month, in time order", () => {
		const later = shift(at(2026, 3, 12, 10), at(2026, 3, 12, 16));
		const first = shift(at(2026, 3, 10, 10), at(2026, 3, 10, 16));
		const nextMonth = shift(at(2026, 4, 2, 10), at(2026, 4, 2, 16));
		const items = allShiftEnriched(
			data({ jobs: [monthly()], events: [later, nextMonth, first] }),
		);
		expect(items.map((x) => x.event.id)).toEqual([
			first.id,
			later.id,
			nextMonth.id,
		]);
		expect(items.map((x) => x.pay.transportPay)).toEqual([5000, 0, 5000]);
	});

	it("splits months by pay date, not work date", () => {
		// Mar 31 pays Apr 25; Apr 1 pays May 25 -> both are the first of their pay month.
		const events = [
			shift(at(2026, 3, 31, 10), at(2026, 3, 31, 16)),
			shift(at(2026, 4, 1, 10), at(2026, 4, 1, 16)),
		];
		expect(transports(data({ jobs: [monthly()], events }))).toEqual([
			5000, 5000,
		]);
	});

	it("charges each monthly job separately", () => {
		const events = [
			shift(at(2026, 3, 10, 10), at(2026, 3, 10, 16)),
			shift(at(2026, 3, 11, 10), at(2026, 3, 11, 16), { jobId: "job_b" }),
			shift(at(2026, 3, 12, 10), at(2026, 3, 12, 16)),
		];
		expect(
			transports(data({ jobs: [monthly(), monthly("job_b")], events })),
		).toEqual([5000, 5000, 0]);
	});

	it("does not merge the same pay month of different years", () => {
		const events = [
			shift(at(2025, 12, 20, 10), at(2025, 12, 20, 16)), // paid 2026-01-25
			shift(at(2026, 12, 20, 10), at(2026, 12, 20, 16)), // paid 2027-01-25
		];
		expect(transports(data({ jobs: [monthly()], events }))).toEqual([
			5000, 5000,
		]);
	});

	it("ignores other events and shifts whose job is gone", () => {
		const orphan = shift(at(2026, 3, 11, 10), at(2026, 3, 11, 12), {
			jobId: "missing",
		});
		const other = busy(at(2026, 3, 10, 10), at(2026, 3, 10, 12));
		expect(allShiftEnriched(data({ events: [other, orphan] }))).toEqual([]);
	});
});

describe("incomeSummary", () => {
	const march = [
		shift(at(2026, 3, 10, 10), at(2026, 3, 10, 16)),
		shift(at(2026, 3, 12, 10), at(2026, 3, 12, 16)),
	]; // 6000 each, paid 2026-04-25
	const december = shift(at(2026, 12, 20, 10), at(2026, 12, 20, 16)); // paid 2027-01-25
	const asOf = (y: number, m: number, d: number) => at(y, m, d, 12);

	it("groups by pay month and by worked month", () => {
		const d = data({ events: march });
		const paid = incomeSummary(d, "2026-04", "paid");
		expect(paid.total).toBe(12000);
		expect(paid.items).toHaveLength(2);
		expect(paid.byJob[0]).toMatchObject({
			count: 2,
			minutes: 720,
			total: 12000,
		});
		expect(incomeSummary(d, "2026-03", "paid").total).toBe(0);
		expect(incomeSummary(d, "2026-03", "worked").total).toBe(12000);
		expect(incomeSummary(d, "2026-04", "worked").total).toBe(0);
	});

	it("splits the pay year into confirmed (already paid) and projected", () => {
		const d = data({ events: march });
		const afterPay = incomeSummary(d, "2026-04", "paid", asOf(2026, 5, 1));
		expect(afterPay).toMatchObject({ confirmed: 12000, projected: 12000 });
		const beforePay = incomeSummary(d, "2026-04", "paid", asOf(2026, 4, 1));
		expect(beforePay).toMatchObject({ confirmed: 0, projected: 12000 });
		// pay day itself counts as paid
		expect(
			incomeSummary(d, "2026-04", "paid", asOf(2026, 4, 25)).confirmed,
		).toBe(12000);
	});

	it("attributes a December shift to the next pay year", () => {
		const d = data({ events: [...march, december] });
		expect(incomeSummary(d, "2026-12", "paid").total).toBe(0);
		expect(incomeSummary(d, "2026-12", "worked").total).toBe(6000);
		const jan = incomeSummary(d, "2027-01", "paid", asOf(2027, 2, 1));
		expect(jan).toMatchObject({
			total: 6000,
			year: 2027,
			projected: 6000,
			confirmed: 6000,
		});
		// 2026's projection excludes the December shift
		expect(incomeSummary(d, "2026-04", "paid").projected).toBe(12000);
	});

	it("orders jobs by total descending", () => {
		const b = job({ id: "job_b", storeName: "B", hourlyWage: 2000 });
		const ev = [
			shift(at(2026, 3, 10, 10), at(2026, 3, 10, 16)),
			shift(at(2026, 3, 11, 10), at(2026, 3, 11, 16), { jobId: "job_b" }),
		];
		const s = incomeSummary(
			data({ jobs: [job(), b], events: ev }),
			"2026-04",
			"paid",
		);
		expect(s.byJob.map((x) => x.job.id)).toEqual(["job_b", "job_a"]);
	});
});

describe("wallProgress", () => {
	const j = job({ transportType: "per_shift", transportAmount: 300 });
	const events = [shift(at(2026, 3, 10, 10), at(2026, 3, 10, 16))];

	it("excludes transport unless the wall includes it", () => {
		const d = data({ jobs: [j], events });
		expect(wallProgress(d, wall(false), 2026).projected).toBe(6000);
		expect(wallProgress(d, wall(true), 2026).projected).toBe(6300);
	});

	it("computes remaining and ratio, and goes negative when exceeded", () => {
		const d = data({ jobs: [j], events });
		expect(wallProgress(d, wall(false, 12000), 2026)).toMatchObject({
			remaining: 6000,
			ratio: 0.5,
		});
		expect(wallProgress(d, wall(false, 5000), 2026).remaining).toBe(-1000);
	});

	it("has a ratio of 0 for a zero-amount wall instead of dividing by zero", () => {
		expect(wallProgress(data({ events }), wall(false, 0), 2026).ratio).toBe(0);
	});

	it("only counts shifts paid in the given year", () => {
		const dec = shift(at(2026, 12, 20, 10), at(2026, 12, 20, 16)); // paid 2027
		const d = data({ events: [...events, dec] });
		expect(wallProgress(d, wall(false), 2026).projected).toBe(6000);
		expect(wallProgress(d, wall(false), 2027).projected).toBe(6000);
		expect(wallProgress(data({ events }), wall(false), 2025).projected).toBe(0);
	});

	it("sums floored components, which can differ from the floored shift total by up to 2 yen", () => {
		// Same as the original app: income sums shift totals, walls sum components.
		const d = data({
			jobs: [job({ hourlyWage: 1001 })],
			events: [shift(at(2026, 3, 10, 22), at(2026, 3, 10, 22, 20))],
		});
		expect(incomeSummary(d, "2026-04", "paid").total).toBe(417); // floor(333.67 + 83.42)
		expect(wallProgress(d, wall(false), 2026).projected).toBe(416); // 333 + 83
	});
});

describe("shift history & templates", () => {
	it("keeps one entry per job/time/break combination, newest first", () => {
		const a1 = shift(at(2026, 3, 2, 10), at(2026, 3, 2, 16));
		const a2 = shift(at(2026, 3, 9, 10), at(2026, 3, 9, 16)); // same pattern, later date
		const b = shift(at(2026, 3, 3, 17), at(2026, 3, 3, 22));
		expect(hist([a1, b, a2])).toEqual([a2.id, b.id]);
	});

	it("distinguishes patterns by job and by break", () => {
		const start = at(2026, 3, 2, 10);
		const end = at(2026, 3, 2, 16);
		const base = shift(start, end);
		const otherJob = shift(addDays(start, 1), addDays(end, 1), {
			jobId: "job_b",
		});
		const noBreak = shift(addDays(start, 2), addDays(end, 2), {
			actualBreakMinutes: 0,
		});
		const jobs = [job(), job({ id: "job_b" })];
		const ids = shiftHistory(
			data({ jobs, events: [base, otherJob, noBreak] }),
		).map((e) => e.id);
		// null break (use the rule) and an explicit 0 are different patterns
		expect(ids).toHaveLength(3);
	});

	it("dedupes before applying the limit and returns the newest", () => {
		const a1 = shift(at(2026, 3, 9, 12), at(2026, 3, 9, 15)); // newest A
		const a0 = shift(at(2026, 3, 8, 12), at(2026, 3, 8, 15)); // same pattern
		const b = shift(at(2026, 3, 3, 11), at(2026, 3, 3, 14));
		const c = shift(at(2026, 3, 2, 10), at(2026, 3, 2, 13));
		expect(hist([c, a0, b, a1], 2)).toEqual([a1.id, b.id]);
	});

	it("prefers a template from the same weekday, else the latest", () => {
		const mon = shift(at(2026, 3, 2, 10), at(2026, 3, 2, 16)); // Monday
		const tue = shift(at(2026, 3, 10, 17), at(2026, 3, 10, 22)); // Tuesday, newer
		const d = data({ events: [mon, tue] });
		expect(pickShiftTemplate(d, at(2026, 3, 16))?.id).toBe(mon.id); // a Monday
		expect(pickShiftTemplate(d, at(2026, 3, 18))?.id).toBe(tue.id); // a Wednesday -> latest
		expect(pickShiftTemplate(data(), at(2026, 3, 16))).toBeNull();
	});
});

describe("generateRecommendations", () => {
	const day = at(2026, 3, 10); // a Tuesday: open 10:00-22:00 with default hours
	const clock = (h: number, m = 0) => at(2026, 3, 10, h, m);
	const longBefore = at(2026, 3, 1, 9); // "now" well before the day
	const recs = (
		d: UserData,
		now = longBefore,
		from = day,
		to = day,
		jobId = "",
	) => generateRecommendations(d, from, to, jobId, now);
	const starts = (r: ReturnType<typeof recs>) =>
		r.map((x) => toLocalInput(x.start).slice(11));

	it("proposes a minimum-length shift after an existing event, with half the buffer", () => {
		const r = recs(data({ events: [busy(clock(10), clock(14))] }));
		expect(r).toHaveLength(1);
		expect(toLocalInput(r[0].start)).toBe("2026-03-10T14:30"); // 14:00 + buffer/2
		expect(minutesBetween(r[0].start, r[0].end)).toBe(180);
		expect(r[0].maxEnd.getTime()).toBe(clock(22).getTime()); // no buffer at closing time
		expect(r[0]).toMatchObject({ minMinutes: 180 });
		expect(r[0].pay.total).toBe(3000);
	});

	it("trims the buffer on the side that touches a later event, not on the opening edge", () => {
		const r = recs(data({ events: [busy(clock(18), clock(20))] }));
		// 20:00-22:00 is only 90 minutes after the buffer -> dropped
		expect(r).toHaveLength(1);
		expect(starts(r)).toEqual(["10:00"]);
		expect(r[0].maxEnd.getTime()).toBe(clock(17, 30).getTime());
	});

	it("offers both sides of a mid-day event, earliest first on equal wage", () => {
		const r = recs(data({ events: [busy(clock(14), clock(16))] }));
		expect(starts(r)).toEqual(["10:00", "16:30"]);
		expect(r[0].maxEnd.getTime()).toBe(clock(13, 30).getTime());
		expect(r[1].maxEnd.getTime()).toBe(clock(22).getTime());
	});

	it("includes a gap of exactly the minimum and excludes one minute less", () => {
		const exact = recs(data({ events: [busy(clock(10), clock(18, 30))] }));
		expect(starts(exact)).toEqual(["19:00"]);
		expect(minutesBetween(exact[0].start, exact[0].maxEnd)).toBe(180);
		const short = recs(data({ events: [busy(clock(10), clock(18, 31))] }));
		expect(short).toEqual([]);
	});

	it("yields nothing when events cover the whole business day", () => {
		expect(
			recs(data({ events: [busy(at(2026, 3, 10), at(2026, 3, 11))] })),
		).toEqual([]);
	});

	it("ignores events that do not overlap the open hours", () => {
		const events = [busy(clock(8), clock(9)), busy(clock(10), clock(14))];
		expect(starts(recs(data({ events })))).toEqual(["14:30"]);
	});

	it("is blocked by any event, including another job's shift", () => {
		const other = shift(clock(10), clock(14), { jobId: "job_b" });
		expect(starts(recs(data({ events: [other] })))).toEqual(["14:30"]);
	});

	it("skips closed days and jobs without business hours", () => {
		const sunday = at(2026, 3, 15);
		expect(sunday.getDay()).toBe(0);
		expect(recs(data(), longBefore, sunday, sunday)).toEqual([]);
		expect(recs(data({ jobs: [job({ businessHours: [] })] }))).toEqual([]);
	});

	it("treats a close time of 26:00 as 02:00 the next day", () => {
		const hours = defaultBusinessHours().map((r) => ({
			...r,
			closeTime: "26:00",
		}));
		const r = recs(data({ jobs: [job({ businessHours: hours })] }));
		expect(r).toHaveLength(1);
		expect(r[0].start.getTime()).toBe(clock(10).getTime());
		expect(r[0].maxEnd.getTime()).toBe(at(2026, 3, 11, 2).getTime());
	});

	describe("relative to now", () => {
		it("rounds a start already in the past up to the next 5 minutes", () => {
			const r = recs(data(), clock(10, 7));
			expect(toLocalInput(r[0].start)).toBe("2026-03-10T10:10");
			expect(toLocalInput(r[0].end)).toBe("2026-03-10T13:10");
		});

		it("keeps a start that is already on a 5-minute mark", () => {
			expect(starts(recs(data(), clock(10, 5)))).toEqual(["10:05"]);
		});

		it("drops candidates that end before now", () => {
			expect(recs(data(), clock(22, 30))).toEqual([]);
		});

		it("drops candidates that are too short once pushed up to now", () => {
			// 20:00-22:00 left is 120 minutes < 180
			expect(recs(data(), clock(20))).toEqual([]);
		});
	});

	it("filters by job", () => {
		const b = job({ id: "job_b", storeName: "B", hourlyWage: 2000 });
		const d = data({ jobs: [job(), b] });
		expect(recs(d, longBefore, day, day, "job_a").map((r) => r.job.id)).toEqual(
			["job_a"],
		);
	});

	it("ranks wall-safe candidates before wall-exceeding ones, even at a lower wage", () => {
		const b = job({ id: "job_b", storeName: "B", hourlyWage: 2000 });
		const d = data({
			jobs: [job(), b],
			walls: [wall(false, 4000)],
		});
		const r = recs(d);
		// job_a: 3000 <= 4000 (safe); job_b: 6000 > 4000 (exceeds)
		expect(r.map((x) => [x.job.id, x.exceeds])).toEqual([
			["job_a", false],
			["job_b", true],
		]);
	});

	it("ranks by wage when no candidate exceeds a wall", () => {
		const b = job({ id: "job_b", storeName: "B", hourlyWage: 2000 });
		const r = recs(data({ jobs: [job(), b] }));
		expect(r.map((x) => x.job.id)).toEqual(["job_b", "job_a"]);
	});

	it("does not flag a candidate that lands exactly on the wall", () => {
		expect(recs(data({ walls: [wall(false, 3000)] }))[0].exceeds).toBe(false);
		expect(recs(data({ walls: [wall(false, 2999)] }))[0].exceeds).toBe(true);
	});

	it("reports wall impact before/after for each wall", () => {
		const r = recs(data({ walls: [wall(false)] }));
		expect(r).toHaveLength(1);
		expect(r[0].wallImpacts[0]).toMatchObject({
			before: 0,
			after: 3000,
			amount: 1_030_000,
		});
	});

	it("excludes monthly transport from a candidate's pay and wall impact", () => {
		const j = job({ transportType: "monthly", transportAmount: 5000 });
		const r = recs(data({ jobs: [j], walls: [wall(true)] }));
		expect(r[0].pay.transportPay).toBe(0);
		expect(r[0].pay.total).toBe(3000);
		expect(r[0].wallImpacts[0].after).toBe(3000);
	});

	it("returns at most the top 10 candidates, earliest days first", () => {
		const r = recs(data(), longBefore, at(2026, 3, 2), at(2026, 3, 15));
		expect(r).toHaveLength(10);
		expect(starts(r)).toEqual(Array(10).fill("10:00"));
		expect(r.map((x) => x.start.getDate())).toEqual([
			2, 3, 4, 5, 6, 7, 9, 10, 11, 12,
		]);
	});
});
