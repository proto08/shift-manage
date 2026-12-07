import { useState } from "react";
import { useApp } from "#/lib/app-context";
import {
	addDays,
	addMonths,
	fmtDate,
	fmtTime,
	getEvent,
	getJob,
	getWeekStart,
	hexToSoft,
	type ShiftEvent,
	sameDay,
	startOfDay,
	toDateInput,
	type UserData,
	WEEKDAYS,
} from "#/lib/domain";

function eventsForDay(data: UserData, day: Date) {
	const ds = startOfDay(day);
	const de = addDays(ds, 1);
	return data.events
		.filter((e) => new Date(e.startAt) < de && new Date(e.endAt) > ds)
		.toSorted(
			(a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
		);
}

export function Calendar() {
	const { data, ui, setUi, openEvent } = useApp();
	const { calDate, calMode } = ui;

	const eventLabel = (e: ShiftEvent) => {
		if (e.kind === "shift") return getJob(data, e.jobId)?.storeName ?? "シフト";
		return e.title || "予定";
	};
	const eventColor = (e: ShiftEvent) =>
		e.kind === "shift" ? getJob(data, e.jobId)?.color || "#4f7cff" : "#94a3b8";

	const title =
		calMode === "month"
			? `${calDate.getFullYear()}年 ${calDate.getMonth() + 1}月`
			: `${fmtDate(getWeekStart(calDate))} - ${fmtDate(addDays(getWeekStart(calDate), 6))}`;

	const onCellClick = (e: React.MouseEvent, day: Date) => {
		const edit = (e.target as HTMLElement).closest(
			"[data-edit-event]",
		) as HTMLElement | null;
		if (edit) {
			e.stopPropagation();
			openEvent(getEvent(data, edit.dataset.editEvent));
			return;
		}
		const start = new Date(
			day.getFullYear(),
			day.getMonth(),
			day.getDate(),
			10,
			0,
		);
		const end = new Date(
			day.getFullYear(),
			day.getMonth(),
			day.getDate(),
			13,
			0,
		);
		openEvent({
			kind: "shift",
			startAt: start.toISOString(),
			endAt: end.toISOString(),
		});
	};

	const [today] = useState(() => startOfDay(new Date()));

	let grid: React.ReactNode;
	if (calMode === "month") {
		const first = new Date(calDate.getFullYear(), calDate.getMonth(), 1);
		const start = getWeekStart(first);
		grid = (
			<table className="cal-grid">
				<thead>
					<tr>
						{WEEKDAYS.map((d) => (
							<th key={d}>{d}</th>
						))}
					</tr>
				</thead>
				<tbody>
					{Array.from({ length: 6 }, (_week, week) => (
						<tr key={toDateInput(addDays(start, week * 7))}>
							{Array.from({ length: 7 }, (_dow, dow) => {
								const day = addDays(start, week * 7 + dow);
								const outside = day.getMonth() !== calDate.getMonth();
								const evs = eventsForDay(data, day);
								return (
									<td
										key={toDateInput(day)}
										className={`cal-cell ${outside ? "outside" : ""} ${sameDay(day, today) ? "today" : ""}`}
										data-cal-date={toDateInput(day)}
										onClick={(e) => onCellClick(e, day)}
									>
										<div className="cal-daynum">
											<span>{day.getDate()}</span>
										</div>
										<div className="cal-events">
											{evs.slice(0, 3).map((e) => (
												<div
													key={e.id}
													className={`cal-event ${e.kind === "shift" ? "shift" : "other"}`}
													data-edit-event={e.id}
													style={
														e.kind === "shift"
															? {
																	background: hexToSoft(eventColor(e)),
																	borderLeftColor: eventColor(e),
																}
															: undefined
													}
												>
													{fmtTime(new Date(e.startAt))} {eventLabel(e)}
												</div>
											))}
											{evs.length > 3 ? (
												<div className="cal-more">+{evs.length - 3}件</div>
											) : null}
										</div>
									</td>
								);
							})}
						</tr>
					))}
				</tbody>
			</table>
		);
	} else {
		const start = getWeekStart(calDate);
		grid = (
			<table className="cal-grid week-grid">
				<thead>
					<tr>
						{Array.from({ length: 7 }, (_, i) => {
							const d = addDays(start, i);
							const isToday = sameDay(d, today);
							return (
								<th key={toDateInput(d)} className={isToday ? "today" : ""}>
									{WEEKDAYS[i]}
									<br />
									<span
										style={{
											fontWeight: 600,
											color: isToday ? "var(--primary)" : "#50657b",
										}}
									>
										{d.getMonth() + 1}/{d.getDate()}
									</span>
								</th>
							);
						})}
					</tr>
				</thead>
				<tbody>
					<tr>
						{Array.from({ length: 7 }, (_, i) => {
							const d = addDays(start, i);
							const evs = eventsForDay(data, d);
							return (
								<td
									key={toDateInput(d)}
									className={`cal-cell ${sameDay(d, today) ? "today" : ""}`}
									data-cal-date={toDateInput(d)}
									onClick={(e) => onCellClick(e, d)}
								>
									<div className="week-slots">
										{evs.length ? (
											evs.map((e) => (
												<div
													key={e.id}
													className="week-event"
													data-edit-event={e.id}
													style={{
														background:
															e.kind === "shift"
																? hexToSoft(eventColor(e))
																: "#eef2f7",
														borderLeft: `4px solid ${eventColor(e)}`,
													}}
												>
													<div className="time">
														{fmtTime(new Date(e.startAt))} -{" "}
														{fmtTime(new Date(e.endAt))}
													</div>
													<div className="title">{eventLabel(e)}</div>
												</div>
											))
										) : (
											<div
												className="muted small-text"
												style={{ padding: 12, textAlign: "center" }}
											>
												予定なし
											</div>
										)}
									</div>
								</td>
							);
						})}
					</tr>
				</tbody>
			</table>
		);
	}

	return (
		<section id="view-calendar" className="view">
			<div className="panel">
				<div className="calendar-toolbar">
					<div className="calendar-nav">
						<button
							type="button"
							className="btn ghost"
							onClick={() =>
								setUi({
									calDate:
										calMode === "month"
											? addMonths(calDate, -1)
											: addDays(calDate, -7),
								})
							}
						>
							‹
						</button>
						<button
							type="button"
							className="btn ghost"
							onClick={() => setUi({ calDate: startOfDay(new Date()) })}
						>
							今日
						</button>
						<button
							type="button"
							className="btn ghost"
							onClick={() =>
								setUi({
									calDate:
										calMode === "month"
											? addMonths(calDate, 1)
											: addDays(calDate, 7),
								})
							}
						>
							›
						</button>
						<div className="calendar-title">{title}</div>
					</div>
					<div className="calendar-controls">
						<div className="segmented" id="cal-mode">
							<button
								type="button"
								className={`seg ${calMode === "month" ? "active" : ""}`}
								onClick={() => setUi({ calMode: "month" })}
							>
								月
							</button>
							<button
								type="button"
								className={`seg ${calMode === "week" ? "active" : ""}`}
								onClick={() => setUi({ calMode: "week" })}
							>
								週
							</button>
						</div>
					</div>
				</div>
				<div className="calendar-legend" id="calendar-legend">
					{data.jobs.map((j) => (
						<span key={j.id} className="legend-item">
							<span
								className="dot"
								style={{ background: j.color || "#4f7cff" }}
							/>
							{j.storeName}
						</span>
					))}
					<span className="legend-item">
						<span className="dot" style={{ background: "#94a3b8" }} />
						通常予定
					</span>
				</div>
				<div id="calendar-container" className="calendar-container">
					{grid}
				</div>
			</div>
		</section>
	);
}
