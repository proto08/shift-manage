import { StatCard, WallItem } from "#/components/common";
import { useApp } from "#/lib/app-context";
import { incomeSummary, wallProgress, yen } from "#/lib/domain";

export function Income() {
	const { data, ui, setUi } = useApp();
	const s = incomeSummary(data, ui.incomeMonth, ui.incomeBasis);
	const walls = data.walls.map((w) => wallProgress(data, w, s.year));
	const anyOver = walls.some((w) => w.remaining < 0);
	const anyWarn = walls.some((w) => w.ratio >= 0.9);

	return (
		<section id="view-income" className="view">
			<div className="panel">
				<div className="panel-header income-header">
					<div>
						<h3>収入サマリー</h3>
						<p className="muted">支払日ベースの年収管理。表示額は概算です。</p>
					</div>
					<div className="income-controls">
						<label className="inline-field">
							月
							<input
								type="month"
								id="income-month"
								value={ui.incomeMonth}
								onChange={(e) => setUi({ incomeMonth: e.target.value })}
							/>
						</label>
						<div className="segmented" id="income-basis">
							<button
								type="button"
								className={`seg ${ui.incomeBasis === "paid" ? "active" : ""}`}
								onClick={() => setUi({ incomeBasis: "paid" })}
							>
								支払月
							</button>
							<button
								type="button"
								className={`seg ${ui.incomeBasis === "worked" ? "active" : ""}`}
								onClick={() => setUi({ incomeBasis: "worked" })}
							>
								稼働月
							</button>
						</div>
					</div>
				</div>
				<div className="grid stats-grid" id="income-stats">
					<StatCard
						label={ui.incomeBasis === "paid" ? "支払月の合計" : "稼働月の合計"}
						value={yen(s.total)}
						meta={`${s.items.length}件のシフト`}
					/>
					<StatCard
						label="年間累計（確定）"
						value={yen(s.confirmed)}
						meta={`${s.year}年 支払日ベース`}
					/>
					<StatCard
						label="年間累計（見込み）"
						value={yen(s.projected)}
						meta="登録済み将来シフトを含む"
					/>
					<StatCard
						label="壁の状態"
						value={anyOver ? "超過あり" : anyWarn ? "注意" : "範囲内"}
						meta={walls.length ? `${walls.length}件の壁を設定中` : "壁未設定"}
						cls={anyOver ? "danger" : anyWarn ? "warn" : "good"}
					/>
				</div>
			</div>
			<div className="grid home-grid">
				<div className="panel">
					<div className="panel-header">
						<h3>バイト別内訳</h3>
					</div>
					<div id="income-breakdown" className="list">
						{s.byJob.length ? (
							s.byJob.map((b) => (
								<div key={b.job.id} className="list-item">
									<span
										className="dot"
										style={{ background: b.job.color || "#4f7cff" }}
									/>
									<div className="list-main">
										<div className="list-title">{b.job.storeName}</div>
										<div className="list-meta">
											{b.count}件 / {Math.round((b.minutes / 60) * 10) / 10}時間
										</div>
									</div>
									<div className="list-right">{yen(b.total)}</div>
								</div>
							))
						) : (
							<div className="empty">この月のデータはありません。</div>
						)}
					</div>
				</div>
				<div className="panel">
					<div className="panel-header">
						<h3>年収の壁</h3>
						<span className="muted">年間累計との差</span>
					</div>
					<div id="income-walls" className="wall-list">
						{walls.length ? (
							walls.map((p) => <WallItem key={p.wall.id} prog={p} />)
						) : (
							<div className="empty">年収の壁が未設定です。</div>
						)}
					</div>
				</div>
			</div>
		</section>
	);
}
