import { useApp } from "#/lib/app-context";
import {
	fmtDate,
	fmtDateFull,
	fmtTime,
	minutesBetween,
	type Recommendation,
	type WallProgress,
	yen,
} from "#/lib/domain";

export function StatCard({
	label,
	value,
	meta = "",
	cls = "",
}: {
	label: string;
	value: string;
	meta?: string;
	cls?: string;
}) {
	return (
		<div className="stat-card">
			<div className="stat-label">{label}</div>
			<div className={`stat-value ${cls}`}>{value}</div>
			{meta ? <div className="stat-meta">{meta}</div> : null}
		</div>
	);
}

export function WallItem({ prog }: { prog: WallProgress }) {
	const pct = Math.max(0, prog.ratio * 100);
	const barPct = Math.min(100, pct);
	const over = prog.remaining < 0;
	const warn = !over && prog.ratio >= 0.9;
	const cls = over ? "danger" : warn ? "warn" : "";
	return (
		<div className="wall-item">
			<div className="wall-head">
				<div className="wall-name">{prog.wall.name}</div>
				<div className="wall-nums">
					{yen(prog.projected)} / {yen(prog.wall.amount)}
				</div>
			</div>
			<div className="progress">
				<div
					className={`progress-bar ${cls}`}
					style={{ width: `${barPct}%` }}
				/>
			</div>
			<div className="wall-foot">
				<span>
					{over ? "超過額" : "残額"}:{" "}
					<strong className={over ? "danger-text" : ""}>
						{yen(Math.abs(prog.remaining))}
					</strong>
				</span>
				<span>
					{over ? (
						<span className="badge danger">
							超過 {yen(Math.abs(prog.remaining))}
						</span>
					) : warn ? (
						<span className="badge warn">残りわずか</span>
					) : (
						<span className="badge good">範囲内</span>
					)}
				</span>
			</div>
		</div>
	);
}

export function RecCard({ r }: { r: Recommendation }) {
	const { openEvent } = useApp();
	return (
		<div className="rec-card">
			<div className="rec-main">
				<div className="rec-top">
					<span
						className="dot"
						style={{ background: r.job.color || "#4f7cff" }}
					/>
					<span className="rec-job">{r.job.storeName}</span>
					{r.exceeds ? (
						<span className="badge danger">壁超過の可能性</span>
					) : (
						<span className="badge good">壁内</span>
					)}
				</div>
				<div className="rec-time">
					{fmtDateFull(r.start)} {fmtTime(r.start)} - {fmtTime(r.end)}
				</div>
				<div className="rec-meta">
					<span>最低勤務 {Math.round((r.minMinutes / 60) * 10) / 10}時間</span>
					<span>
						最大{" "}
						{Math.round((minutesBetween(r.start, r.maxEnd) / 60) * 10) / 10}
						時間まで延長可
					</span>
					<span>支払日 {fmtDate(r.pay.payDate)}</span>
				</div>
			</div>
			<div className="rec-side">
				<div className="rec-pay">
					{yen(r.pay.total)} <small>概算</small>
				</div>
				<button
					type="button"
					className="btn primary small"
					onClick={() =>
						openEvent(
							{
								kind: "shift",
								jobId: r.job.id,
								startAt: r.start.toISOString(),
								endAt: r.end.toISOString(),
								actualBreakMinutes: null,
							},
							{ autoFill: false },
						)
					}
				>
					この候補で登録
				</button>
			</div>
		</div>
	);
}
