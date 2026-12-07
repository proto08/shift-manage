import { useForm, useStore } from "@tanstack/react-form";
import { useEffect, useRef, useState } from "react";
import * as v from "valibot";
import { InputField } from "#/components/form-fields";
import { type EventDraft, useApp } from "#/lib/app-context";
import {
	addDays,
	calcShiftPay,
	fmtDate,
	fmtTime,
	getEvent,
	getJob,
	minutesBetween,
	parseLocalInput,
	pickShiftTemplate,
	type ShiftEvent,
	shiftHistory,
	startOfDay,
	toLocalInput,
	type UserData,
	yen,
} from "#/lib/domain";
import { EventInputSchema } from "#/lib/schemas";
import { deleteEvent, saveEvent } from "#/lib/server-data";
import { errorMessage } from "#/lib/errors";

type Values = {
	kind: "shift" | "other";
	jobId: string;
	title: string;
	startAt: string;
	endAt: string;
	actualBreakMinutes: string;
	note: string;
};

/** Mirrors openEventModal(): fills the form from the draft, then auto-fills new shifts from history. */
function buildInitial(
	data: UserData,
	ev: EventDraft | null,
	autoFill: boolean,
) {
	const isNew = !ev?.id;
	const start = ev?.startAt ? new Date(ev.startAt) : new Date();
	const end = ev?.endAt
		? new Date(ev.endAt)
		: new Date(start.getTime() + 3 * 3600000);
	const values: Values = {
		kind: ev?.kind || "shift",
		jobId: ev?.jobId || data.jobs[0]?.id || "",
		title: ev?.title || "",
		startAt: toLocalInput(start),
		endAt: toLocalInput(end),
		actualBreakMinutes: String(ev?.actualBreakMinutes ?? ""),
		note: ev?.note || "",
	};
	let historyId = ev?.id || "";
	if (isNew && values.kind === "shift" && autoFill) {
		const tpl = pickShiftTemplate(data, start);
		if (tpl) {
			let base = start;
			if (!ev?.startAt) {
				const t0 = new Date(tpl.startAt);
				const candidate = new Date(
					start.getFullYear(),
					start.getMonth(),
					start.getDate(),
					t0.getHours(),
					t0.getMinutes(),
				);
				if (candidate < new Date()) base = addDays(startOfDay(start), 1);
			}
			Object.assign(values, templateValues(tpl, base));
			historyId = tpl.id;
		}
	}
	return { values, historyId };
}

/** applyShiftTemplate(): keep the selected day, copy start time, duration, job and break. */
function templateValues(tpl: ShiftEvent, baseDate: Date): Partial<Values> {
	const s0 = new Date(tpl.startAt);
	const e0 = new Date(tpl.endAt);
	const start = new Date(
		baseDate.getFullYear(),
		baseDate.getMonth(),
		baseDate.getDate(),
		s0.getHours(),
		s0.getMinutes(),
		0,
		0,
	);
	const end = new Date(
		start.getTime() + Math.max(0, minutesBetween(s0, e0)) * 60000,
	);
	return {
		kind: "shift",
		jobId: tpl.jobId ?? "",
		startAt: toLocalInput(start),
		endAt: toLocalInput(end),
		actualBreakMinutes: String(tpl.actualBreakMinutes ?? ""),
	};
}

function EventForm({
	draft,
	autoFill,
}: {
	draft: EventDraft | null;
	autoFill: boolean;
}) {
	const { data, closeEvent, toast, refresh } = useApp();
	const isNew = !draft?.id;
	const [initial] = useState(() => buildInitial(data, draft, autoFill));
	const [historyId, setHistoryId] = useState(initial.historyId);
	const [error, setError] = useState("");
	const history = shiftHistory(data, 20);

	const form = useForm({
		defaultValues: initial.values,
		onSubmit: async ({ value: f }) => {
			setError("");
			const start = parseLocalInput(f.startAt);
			const end = parseLocalInput(f.endAt);
			if (!start || !end) {
				setError("開始・終了日時を入力してください");
				return;
			}
			const parsed = v.safeParse(EventInputSchema, {
				id: draft?.id || undefined,
				kind: f.kind,
				title: f.kind === "other" ? f.title.trim() || "予定" : "",
				startAt: start.toISOString(),
				endAt: end.toISOString(),
				jobId: f.kind === "shift" ? f.jobId || null : null,
				actualBreakMinutes:
					f.kind === "shift" && f.actualBreakMinutes !== ""
						? Number(f.actualBreakMinutes)
						: null,
				note: f.note.trim(),
			});
			if (!parsed.success) {
				setError(parsed.issues[0].message);
				return;
			}
			if (
				parsed.output.kind === "shift" &&
				!getJob(data, parsed.output.jobId)
			) {
				setError("バイトを選択してください");
				return;
			}
			try {
				await saveEvent({ data: parsed.output });
				closeEvent();
				await refresh();
				toast("予定を保存しました");
			} catch (err) {
				setError(errorMessage(err, "保存に失敗しました"));
			}
		},
	});

	const values = useStore(form.store, (s) => s.values);
	const isShift = values.kind === "shift";

	// Pay preview (updateEventPreview)
	let preview: React.ReactNode = null;
	if (isShift) {
		const job = getJob(data, values.jobId);
		const start = parseLocalInput(values.startAt);
		const end = parseLocalInput(values.endAt);
		if (!job || !start || !end || end <= start) {
			preview = (
				<div className="muted small-text">
					開始・終了とバイトを入力すると給与見込みを表示します。
				</div>
			);
		} else {
			const ev = {
				startAt: start.toISOString(),
				endAt: end.toISOString(),
				actualBreakMinutes:
					values.actualBreakMinutes === ""
						? null
						: Number(values.actualBreakMinutes),
			};
			const pay = calcShiftPay(ev, job);
			const overlap = data.events.some(
				(x) =>
					x.id !== (draft?.id ?? null) &&
					new Date(x.startAt) < end &&
					new Date(x.endAt) > start,
			);
			preview = (
				<>
					<div className="pay-preview-grid">
						<div>
							<div className="k">見込み給与</div>
							<div className="v total">{yen(pay.total)}</div>
						</div>
						<div>
							<div className="k">実労働</div>
							<div className="v">
								{Math.round((pay.workMinutes / 60) * 10) / 10}時間
							</div>
						</div>
						<div>
							<div className="k">深夜/残業</div>
							<div className="v">
								{pay.nightMinutes}分 / {pay.otMinutes}分
							</div>
						</div>
						<div>
							<div className="k">支払日</div>
							<div className="v">{fmtDate(pay.payDate)}</div>
						</div>
					</div>
					{overlap ? (
						<div
							style={{
								marginTop: 10,
								color: "var(--warning)",
								fontSize: ".85rem",
								fontWeight: 600,
							}}
						>
							既存予定と重複しています（登録は可能です）。
						</div>
					) : null}
					<div
						style={{ marginTop: 8, fontSize: ".78rem", color: "var(--muted)" }}
					>
						表示額は概算です。円未満はシフト単位で切り捨てます。
					</div>
				</>
			);
		}
	}

	return (
		<form
			id="event-form"
			className="form-grid"
			onSubmit={(e) => {
				e.preventDefault();
				void form.handleSubmit();
			}}
		>
			<form.Field name="kind">
				{(field) => (
					<label>
						種別
						<select
							name="kind"
							id="event-kind"
							value={field.state.value}
							onChange={(e) =>
								field.handleChange(e.target.value as Values["kind"])
							}
						>
							<option value="shift">シフト</option>
							<option value="other">通常予定</option>
						</select>
					</label>
				)}
			</form.Field>
			<form.Field name="jobId">
				{(field) => (
					<label id="event-job-field" className={isShift ? "" : "hidden"}>
						バイト
						<select
							name="jobId"
							id="event-job"
							value={field.state.value}
							onChange={(e) => field.handleChange(e.target.value)}
						>
							{data.jobs.length ? (
								data.jobs.map((j) => (
									<option key={j.id} value={j.id}>
										{j.storeName}
									</option>
								))
							) : (
								<option value="">先にバイトを登録してください</option>
							)}
						</select>
					</label>
				)}
			</form.Field>
			<label
				id="event-history-field"
				className={`form-span ${isShift ? "" : "hidden"}`}
			>
				履歴から補完
				<select
					id="event-history"
					disabled={!history.length}
					value={history.some((e) => e.id === historyId) ? historyId : ""}
					onChange={(e) => {
						const tpl = getEvent(data, e.target.value);
						setHistoryId(e.target.value);
						if (!tpl) return;
						const base =
							parseLocalInput(form.getFieldValue("startAt")) || new Date();
						const tv = templateValues(tpl, base);
						for (const [k, val] of Object.entries(tv))
							form.setFieldValue(k as keyof Values, val as never);
						const hist = history.some((h) => h.id === tpl.id);
						setHistoryId(hist ? tpl.id : "");
					}}
				>
					{history.length ? (
						<>
							<option value="">過去の入力から選択…</option>
							{history.map((e) => {
								const job = getJob(data, e.jobId);
								const br =
									e.actualBreakMinutes == null
										? ""
										: ` / 休憩${e.actualBreakMinutes}分`;
								return (
									<option key={e.id} value={e.id}>
										{job?.storeName} {fmtTime(new Date(e.startAt))}-
										{fmtTime(new Date(e.endAt))}
										{br}
									</option>
								);
							})}
						</>
					) : (
						<option value="">履歴がまだありません</option>
					)}
				</select>
				<span className="muted small-text">
					過去に登録したシフトと同じ時刻・バイトを自動で入力します。
				</span>
			</label>
			<InputField
				form={form}
				name="title"
				label="タイトル"
				placeholder="授業、用事など"
				labelProps={{
					id: "event-title-field",
					className: values.kind === "other" ? "" : "hidden",
				}}
			/>
			<InputField
				form={form}
				name="startAt"
				label="開始"
				type="datetime-local"
				required
			/>
			<InputField
				form={form}
				name="endAt"
				label="終了"
				type="datetime-local"
				required
			/>
			<InputField
				form={form}
				name="actualBreakMinutes"
				label="実際の休憩（分）"
				type="number"
				min="0"
				step="5"
				placeholder="空欄で自動計算"
				labelProps={{
					id: "event-break-field",
					className: isShift ? "" : "hidden",
				}}
			/>
			<form.Field name="note">
				{(field) => (
					<label className="form-span">
						メモ
						<textarea
							name="note"
							rows={2}
							placeholder="任意"
							value={field.state.value}
							onChange={(e) => field.handleChange(e.target.value)}
						/>
					</label>
				)}
			</form.Field>
			<div
				id="event-pay-preview"
				className={`pay-preview form-span ${isShift ? "" : "hidden"}`}
			>
				{preview}
			</div>
			<p className="form-error form-span" id="event-form-error">
				{error}
			</p>
			<div className="form-actions form-span">
				<button
					type="button"
					className={`btn ghost danger-text ${isNew ? "hidden" : ""}`}
					id="event-delete-btn"
					onClick={async () => {
						if (!draft?.id) return;
						if (!confirm("この予定を削除しますか？")) return;
						try {
							await deleteEvent({ data: { id: draft.id } });
							closeEvent();
							await refresh();
							toast("予定を削除しました");
						} catch (err) {
							toast(errorMessage(err, "削除に失敗しました"));
						}
					}}
				>
					削除
				</button>
				<div className="spacer" />
				<button type="button" className="btn ghost" onClick={closeEvent}>
					キャンセル
				</button>
				<button type="submit" className="btn primary">
					保存
				</button>
			</div>
		</form>
	);
}

export function EventModal() {
	const { eventModal, closeEvent } = useApp();
	const card = useRef<HTMLDivElement>(null);
	const open = eventModal !== null;

	// Move focus into the dialog, keep Tab inside it, and give focus back on close.
	useEffect(() => {
		const el = card.current;
		if (!open || !el) return;
		const before = document.activeElement as HTMLElement | null;
		const focusable = () =>
			[
				...el.querySelectorAll<HTMLElement>("button, input, select, textarea"),
			].filter((x) => x.offsetParent !== null);
		focusable()[0]?.focus();
		const trap = (e: KeyboardEvent) => {
			if (e.key !== "Tab") return;
			const items = focusable();
			const first = items[0];
			const last = items.at(-1);
			if (e.shiftKey && document.activeElement === first) {
				e.preventDefault();
				last?.focus();
			} else if (!e.shiftKey && document.activeElement === last) {
				e.preventDefault();
				first?.focus();
			}
		};
		el.addEventListener("keydown", trap);
		return () => {
			el.removeEventListener("keydown", trap);
			before?.focus();
		};
	}, [open]);

	return (
		<div
			id="event-modal"
			className={`modal ${eventModal ? "" : "hidden"}`}
			// oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- keeps the original modal markup
			role="dialog"
			aria-modal="true"
			aria-labelledby="event-modal-title"
		>
			{/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- backdrop click only; Escape closes the modal (handled globally) */}
			<div className="modal-backdrop" onClick={closeEvent} />
			<div className="modal-card" ref={card}>
				<div className="modal-header">
					<h3 id="event-modal-title">
						{eventModal?.draft?.id ? "予定を編集" : "予定を追加"}
					</h3>
					<button
						type="button"
						className="icon-btn"
						aria-label="閉じる"
						onClick={closeEvent}
					>
						×
					</button>
				</div>
				{eventModal ? (
					<EventForm
						key={eventModal.nonce}
						draft={eventModal.draft}
						autoFill={eventModal.autoFill}
					/>
				) : null}
			</div>
		</div>
	);
}
