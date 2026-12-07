import { useForm } from "@tanstack/react-form";
import { useState } from "react";
import * as v from "valibot";
import { dayOptions, InputField, SelectField } from "#/components/form-fields";
import { onActivateKey } from "#/lib/a11y";
import { errorMessage } from "#/lib/errors";
import { useApp } from "#/lib/app-context";
import {
	type BusinessHoursRow,
	COLORS,
	defaultBusinessHours,
	getJob,
	type Job,
	payRuleLabel,
	range,
	WEEKDAYS,
	yen,
} from "#/lib/domain";
import { JobInputSchema } from "#/lib/schemas";
import { deleteJob, saveJob } from "#/lib/server-data";

const blankRow = (month: number, weekday: number): BusinessHoursRow => ({
	month,
	weekday,
	openTime: "10:00",
	closeTime: "22:00",
	isClosed: true,
});

function initialValues(job: Job | null, jobCount: number) {
	return {
		storeName: job?.storeName || "",
		genre: job?.genre || "",
		hourlyWage: String(job?.hourlyWage ?? 1200),
		color: job?.color || COLORS[jobCount % COLORS.length],
		closingDay: String(job?.closingDay ?? "last"),
		payDay: String(job?.payDay ?? 25),
		payMonthOffset: String(job?.payMonthOffset ?? 1),
		minShiftMinutes: String(job?.minShiftMinutes ?? 180),
		bufferMinutes: String(job?.bufferMinutes ?? 60),
		breakRule: job?.breakRule || "law",
		customBreakMinutes: String(job?.customBreakMinutes ?? 0),
		nightStart: job?.nightStart || "22:00",
		nightEnd: job?.nightEnd || "05:00",
		nightMultiplier: String(job?.nightMultiplier ?? 1.25),
		overtimeThresholdMinutes: String(job?.overtimeThresholdMinutes ?? 480),
		overtimeMultiplier: String(job?.overtimeMultiplier ?? 1.25),
		transportType: job?.transportType || "none",
		transportAmount: String(job?.transportAmount ?? 0),
	};
}

const num = (s: string, fallback: number) => Number(s || fallback);
const dayVal = (s: string) => (s === "last" ? "last" : Number(s));

function JobForm({ job }: { job: Job | null }) {
	const { data, setUi, toast, refresh } = useApp();
	const [error, setError] = useState("");
	const [hoursDraft, setHoursDraft] = useState<BusinessHoursRow[]>(() =>
		JSON.parse(JSON.stringify(job?.businessHours || defaultBusinessHours())),
	);
	const [hoursMonth, setHoursMonth] = useState(() => new Date().getMonth() + 1);

	const form = useForm({
		defaultValues: initialValues(job, data.jobs.length),
		onSubmit: async ({ value: f }) => {
			setError("");
			const parsed = v.safeParse(JobInputSchema, {
				id: job?.id,
				storeName: f.storeName,
				genre: f.genre,
				hourlyWage: Number(f.hourlyWage),
				color: f.color || "#4f7cff",
				closingDay: dayVal(f.closingDay),
				payDay: dayVal(f.payDay),
				payMonthOffset: Number(f.payMonthOffset),
				minShiftMinutes: Math.max(30, num(f.minShiftMinutes, 180)),
				bufferMinutes: Math.max(0, num(f.bufferMinutes, 0)),
				breakRule: f.breakRule,
				customBreakMinutes: Math.max(0, num(f.customBreakMinutes, 0)),
				nightStart: f.nightStart || "22:00",
				nightEnd: f.nightEnd || "05:00",
				nightMultiplier: Math.max(1, num(f.nightMultiplier, 1.25)),
				overtimeThresholdMinutes: Math.max(
					0,
					num(f.overtimeThresholdMinutes, 480),
				),
				overtimeMultiplier: Math.max(1, num(f.overtimeMultiplier, 1.25)),
				transportType: f.transportType,
				transportAmount: Math.max(0, num(f.transportAmount, 0)),
				businessHours: hoursDraft,
			});
			if (!parsed.success) {
				setError(parsed.issues[0].message);
				return;
			}
			try {
				const { id } = await saveJob({ data: parsed.output });
				await refresh();
				setUi({ selectedJobId: id });
				toast("バイトを保存しました");
			} catch (err) {
				setError(errorMessage(err, "保存に失敗しました"));
			}
		},
	});

	const editRow = (wd: number, patch: Partial<BusinessHoursRow>) =>
		setHoursDraft((rows) => {
			const next = rows.map((r) => ({ ...r }));
			let row = next.find(
				(x) => Number(x.month) === hoursMonth && Number(x.weekday) === wd,
			);
			if (!row) {
				row = blankRow(hoursMonth, wd);
				next.push(row);
			}
			Object.assign(row, patch);
			return next;
		});

	const copyPrev = () => {
		const prev = hoursMonth === 1 ? 12 : hoursMonth - 1;
		setHoursDraft((rows) => {
			const next = rows.map((r) => ({ ...r }));
			for (let wd = 0; wd < 7; wd++) {
				const src = next.find(
					(r) => Number(r.month) === prev && Number(r.weekday) === wd,
				);
				let dst = next.find(
					(r) => Number(r.month) === hoursMonth && Number(r.weekday) === wd,
				);
				if (!dst) {
					dst = blankRow(hoursMonth, wd);
					next.push(dst);
				}
				if (src) {
					dst.openTime = src.openTime;
					dst.closeTime = src.closeTime;
					dst.isClosed = src.isClosed;
				}
			}
			return next;
		});
		toast("前月の営業時間をコピーしました");
	};

	return (
		<>
			<div className="panel-header">
				<h3 id="job-form-title">{job ? "バイトを編集" : "バイトを登録"}</h3>
				<button
					type="button"
					className={`btn ghost small danger-text ${job ? "" : "hidden"}`}
					id="job-delete-btn"
					onClick={async () => {
						if (!job) return;
						if (
							!confirm(
								`「${job.storeName}」を削除しますか？関連するシフトも削除されます。`,
							)
						)
							return;
						try {
							await deleteJob({ data: { id: job.id } });
							await refresh();
							setUi({ selectedJobId: undefined });
							toast("バイトを削除しました");
						} catch (err) {
							toast(errorMessage(err, "削除に失敗しました"));
						}
					}}
				>
					削除
				</button>
			</div>
			<form
				id="job-form"
				className="form-grid"
				onSubmit={(e) => {
					e.preventDefault();
					void form.handleSubmit();
				}}
			>
				<InputField form={form} name="storeName" label="店舗名" required />
				<InputField
					form={form}
					name="genre"
					label="ジャンル"
					placeholder="カフェ、コンビニなど"
				/>
				<InputField
					form={form}
					name="hourlyWage"
					label="時給（円）"
					type="number"
					min="1"
					step="1"
					required
				/>
				<InputField form={form} name="color" label="表示色" type="color" />
				<SelectField
					form={form}
					name="closingDay"
					label="締め日"
					id="job-closing-day"
				>
					{dayOptions}
				</SelectField>
				<SelectField form={form} name="payDay" label="支払日" id="job-pay-day">
					{dayOptions}
				</SelectField>
				<SelectField form={form} name="payMonthOffset" label="支払月オフセット">
					<option value="0">当月払い</option>
					<option value="1">翌月払い</option>
					<option value="2">翌々月払い</option>
				</SelectField>
				<InputField
					form={form}
					name="minShiftMinutes"
					label="最低勤務時間（分）"
					type="number"
					min="30"
					step="30"
				/>
				<InputField
					form={form}
					name="bufferMinutes"
					label="余白（分）"
					type="number"
					min="0"
					step="5"
				/>
				<SelectField form={form} name="breakRule" label="休憩ルール">
					<option value="law">法定（6h超45分/8h超60分）</option>
					<option value="custom">カスタム</option>
					<option value="none">なし</option>
				</SelectField>
				<InputField
					form={form}
					name="customBreakMinutes"
					label="カスタム休憩（分）"
					type="number"
					min="0"
					step="5"
				/>
				<InputField
					form={form}
					name="nightStart"
					label="深夜開始"
					type="time"
				/>
				<InputField form={form} name="nightEnd" label="深夜終了" type="time" />
				<InputField
					form={form}
					name="nightMultiplier"
					label="深夜割増率"
					type="number"
					min="1"
					step="0.01"
				/>
				<InputField
					form={form}
					name="overtimeThresholdMinutes"
					label="残業しきい値（分）"
					type="number"
					min="0"
					step="30"
				/>
				<InputField
					form={form}
					name="overtimeMultiplier"
					label="残業割増率"
					type="number"
					min="1"
					step="0.01"
				/>
				<SelectField form={form} name="transportType" label="交通費タイプ">
					<option value="none">なし</option>
					<option value="per_shift">シフトごと</option>
					<option value="monthly">月額</option>
				</SelectField>
				<InputField
					form={form}
					name="transportAmount"
					label="交通費（円）"
					type="number"
					min="0"
					step="1"
				/>
				<div className="form-span">
					<div className="panel-subheader">
						<h4>月別・曜日別営業時間</h4>
						<div className="hours-tools">
							<label className="inline-field">
								月
								<select
									id="hours-month"
									value={hoursMonth}
									onChange={(e) => setHoursMonth(Number(e.target.value))}
								>
									{range(12).map((n) => (
										<option key={n} value={n}>
											{n}月
										</option>
									))}
								</select>
							</label>
							<button
								type="button"
								className="btn ghost small"
								id="hours-copy-prev"
								onClick={copyPrev}
							>
								前月をコピー
							</button>
						</div>
					</div>
					<div className="hours-table" id="hours-table">
						<table className="hours-grid">
							<thead>
								<tr>
									<th>曜日</th>
									<th>営業</th>
									<th>開始</th>
									<th>終了</th>
								</tr>
							</thead>
							<tbody>
								{WEEKDAYS.map((name, wd) => {
									const r =
										hoursDraft.find(
											(x) =>
												Number(x.month) === hoursMonth &&
												Number(x.weekday) === wd,
										) || blankRow(hoursMonth, wd);
									return (
										<tr key={name}>
											<td>{name}</td>
											<td>
												<input
													type="checkbox"
													checked={!r.isClosed}
													onChange={(e) =>
														editRow(wd, { isClosed: !e.target.checked })
													}
												/>
											</td>
											<td>
												<input
													type="time"
													value={r.openTime}
													disabled={r.isClosed}
													onChange={(e) =>
														editRow(wd, { openTime: e.target.value })
													}
												/>
											</td>
											<td>
												<input
													type="text"
													value={r.closeTime}
													placeholder="22:00/26:00"
													disabled={r.isClosed}
													onChange={(e) =>
														editRow(wd, { closeTime: e.target.value })
													}
												/>
											</td>
										</tr>
									);
								})}
							</tbody>
						</table>
					</div>
					<p className="muted small-text">
						未チェックの曜日は休業として扱います。日をまたぐ場合は終了を翌日時刻として入力してください（例:
						26:00）。
					</p>
				</div>
				<p className="form-error form-span" id="job-form-error">
					{error}
				</p>
				<div className="form-actions form-span">
					<button
						type="button"
						className="btn ghost"
						id="job-reset-btn"
						onClick={() => setUi({ selectedJobId: null })}
					>
						クリア
					</button>
					<button type="submit" className="btn primary">
						保存
					</button>
				</div>
			</form>
		</>
	);
}

export function Jobs() {
	const { data, ui, setUi } = useApp();
	const [formNonce, setFormNonce] = useState(0);
	const jobs = data.jobs;
	// Original: select the first job when nothing valid is selected (on view render).
	const selected =
		ui.selectedJobId === null
			? null
			: (getJob(data, ui.selectedJobId) ?? jobs[0] ?? null);

	return (
		<section id="view-jobs" className="view">
			<div className="grid jobs-grid">
				<div className="panel">
					<div className="panel-header">
						<h3>バイト一覧</h3>
						<button
							type="button"
							className="btn primary small"
							id="job-new-btn"
							onClick={() => {
								setUi({ selectedJobId: null });
								setFormNonce((n) => n + 1);
							}}
						>
							＋ 新規バイト
						</button>
					</div>
					<div id="jobs-list" className="list">
						{jobs.length ? (
							jobs.map((j) => (
								<div
									key={j.id}
									className={`list-item clickable ${selected?.id === j.id ? "selected" : ""}`}
									// oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- keeps the original div markup/styling; keyboard handled via onKeyDown
									role="button"
									tabIndex={0}
									onClick={() => setUi({ selectedJobId: j.id })}
									onKeyDown={onActivateKey(() =>
										setUi({ selectedJobId: j.id }),
									)}
								>
									<span
										className="dot"
										style={{ background: j.color || "#4f7cff" }}
									/>
									<div className="list-main">
										<div className="list-title">{j.storeName}</div>
										<div className="list-meta">
											{j.genre || "ジャンル未設定"} / 時給 {yen(j.hourlyWage)}
										</div>
									</div>
									<div className="list-right">
										<span className="badge">{payRuleLabel(j)}</span>
									</div>
								</div>
							))
						) : (
							<div className="empty">
								バイトがまだ登録されていません。右側フォームから追加してください。
							</div>
						)}
					</div>
				</div>
				<div className="panel">
					<JobForm
						key={`${selected?.id ?? "new"}-${formNonce}`}
						job={selected}
					/>
				</div>
			</div>
		</section>
	);
}
