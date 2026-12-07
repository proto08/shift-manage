import {
	index,
	integer,
	real,
	sqliteTable,
	text,
} from "drizzle-orm/sqlite-core";
import { user } from "./auth-schema";

export type BusinessHoursRow = {
	month: number;
	weekday: number;
	openTime: string;
	closeTime: string;
	isClosed: boolean;
};

export const profiles = sqliteTable("profiles", {
	userId: text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	initializedAt: integer("initialized_at", { mode: "timestamp_ms" }).notNull(),
});

export const jobs = sqliteTable(
	"jobs",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		storeName: text("store_name").notNull(),
		genre: text("genre").notNull().default(""),
		hourlyWage: integer("hourly_wage").notNull(),
		color: text("color").notNull(),
		// 1-28 or "last"
		closingDay: text("closing_day").notNull(),
		payDay: text("pay_day").notNull(),
		payMonthOffset: integer("pay_month_offset").notNull(),
		minShiftMinutes: integer("min_shift_minutes").notNull(),
		bufferMinutes: integer("buffer_minutes").notNull(),
		breakRule: text("break_rule").notNull(),
		customBreakMinutes: integer("custom_break_minutes").notNull(),
		nightStart: text("night_start").notNull(),
		nightEnd: text("night_end").notNull(),
		nightMultiplier: real("night_multiplier").notNull(),
		overtimeThresholdMinutes: integer("overtime_threshold_minutes").notNull(),
		overtimeMultiplier: real("overtime_multiplier").notNull(),
		transportType: text("transport_type").notNull(),
		transportAmount: integer("transport_amount").notNull(),
		businessHours: text("business_hours", { mode: "json" })
			.$type<BusinessHoursRow[]>()
			.notNull(),
	},
	(t) => [index("jobs_user_idx").on(t.userId)],
);

export const events = sqliteTable(
	"events",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		kind: text("kind").notNull(),
		title: text("title").notNull().default(""),
		startAt: text("start_at").notNull(),
		endAt: text("end_at").notNull(),
		jobId: text("job_id").references(() => jobs.id, { onDelete: "cascade" }),
		actualBreakMinutes: integer("actual_break_minutes"),
		note: text("note").notNull().default(""),
	},
	(t) => [
		index("events_user_start_idx").on(t.userId, t.startAt),
		// Used when deleting a job cascades to its shifts.
		index("events_job_idx").on(t.jobId),
	],
);

export const walls = sqliteTable(
	"walls",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		name: text("name").notNull(),
		amount: integer("amount").notNull(),
		includeTransport: integer("include_transport", {
			mode: "boolean",
		}).notNull(),
	},
	(t) => [index("walls_user_idx").on(t.userId)],
);
