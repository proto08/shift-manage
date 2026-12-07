import { useMemo, useState } from "react";
import { RecCard } from "#/components/common";
import { useApp } from "#/lib/app-context";
import { fromDateInput, generateRecommendations } from "#/lib/domain";

export function Recommend() {
	const { data, ui, setUi } = useApp();
	// Filter inputs are edited locally and applied on "候補を表示" (as in the original).
	const [from, setFrom] = useState(ui.recFrom);
	const [to, setTo] = useState(ui.recTo);
	const [jobId, setJobId] = useState(ui.recJobId);

	const invalid = fromDateInput(ui.recTo) < fromDateInput(ui.recFrom);
	const recs = useMemo(
		() =>
			invalid
				? []
				: generateRecommendations(
						data,
						fromDateInput(ui.recFrom),
						fromDateInput(ui.recTo),
						ui.recJobId,
					),
		[data, invalid, ui.recFrom, ui.recTo, ui.recJobId],
	);

	return (
		<section id="view-recommend" className="view">
			<div className="panel">
				<div className="panel-header recommend-header">
					<div>
						<h3>シフト推薦</h3>
						<p className="muted">
							営業時間・既存予定・余白・最低勤務時間から候補を計算します。
						</p>
					</div>
					<div className="recommend-filters">
						<label className="inline-field">
							開始
							<input
								type="date"
								id="rec-from"
								value={from}
								onChange={(e) => setFrom(e.target.value)}
							/>
						</label>
						<label className="inline-field">
							終了
							<input
								type="date"
								id="rec-to"
								value={to}
								onChange={(e) => setTo(e.target.value)}
							/>
						</label>
						<label className="inline-field">
							バイト
							<select
								id="rec-job"
								value={jobId}
								onChange={(e) => setJobId(e.target.value)}
							>
								<option value="">すべて</option>
								{data.jobs.map((j) => (
									<option key={j.id} value={j.id}>
										{j.storeName}
									</option>
								))}
							</select>
						</label>
						<button
							type="button"
							className="btn primary"
							onClick={() =>
								setUi({ recFrom: from, recTo: to, recJobId: jobId })
							}
						>
							候補を表示
						</button>
					</div>
				</div>
				<div id="recommendations" className="recommend-list">
					{invalid ? (
						<div className="empty">終了日は開始日以降にしてください。</div>
					) : recs.length ? (
						recs.map((r) => (
							<RecCard key={`${r.job.id}-${r.start.toISOString()}`} r={r} />
						))
					) : (
						<div className="empty">
							条件に合う候補がありません。バイトの営業時間・最低勤務時間・余白を確認してください。
						</div>
					)}
				</div>
			</div>
		</section>
	);
}
