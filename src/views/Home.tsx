import { useMemo, useState } from "react";
import { RecCard, StatCard, WallItem } from "#/components/common";
import { onActivateKey } from "#/lib/a11y";
import { useApp } from "#/lib/app-context";
import {
	addDays,
	allShiftEnriched,
	fmtDateTime,
	fmtTime,
	generateRecommendations,
	getEvent,
	incomeSummary,
	monthKey,
	wallProgress,
	yen,
} from "#/lib/domain";

export function Home() {
	const { data, goto, openEvent } = useApp();
	const [now] = useState(() => new Date());
	const summary = incomeSummary(data, monthKey(now), "paid");
	const year = now.getFullYear();
	const walls = data.walls.map((w) => wallProgress(data, w, year));
	const upcoming = allShiftEnriched(data)
		.filter((x) => new Date(x.event.endAt) >= now)
		.slice(0, 5);
	const recs = useMemo(
		() => generateRecommendations(data, now, addDays(now, 14), "").slice(0, 3),
		[data, now],
	);
	const mainWall = walls[0];

	return (
		<section id="view-home" className="view">
			<div className="grid stats-grid" id="home-stats">
				<StatCard
					label="今月の見込み収入（支払月）"
					value={yen(summary.total)}
					meta={`${summary.byJob.length}件のバイト内訳`}
				/>
				<StatCard
					label="今年の見込み累計"
					value={yen(summary.projected)}
					meta={`${year}年の支払日ベース`}
				/>
				<StatCard
					label={mainWall ? `${mainWall.wall.name}まで` : "年収の壁"}
					value={
						mainWall
							? mainWall.remaining >= 0
								? yen(mainWall.remaining)
								: `-${yen(Math.abs(mainWall.remaining))}`
							: "未設定"
					}
					meta={
						mainWall
							? mainWall.remaining >= 0
								? "残額（見込み）"
								: "超過（見込み）"
							: "設定画面で追加"
					}
					cls={
						mainWall
							? mainWall.remaining < 0
								? "danger"
								: mainWall.ratio >= 0.9
									? "warn"
									: "good"
							: ""
					}
				/>
				<StatCard
					label="登録シフト"
					value={`${upcoming.length}件`}
					meta="これからの予定"
				/>
			</div>
			<div className="grid home-grid">
				<div className="panel">
					<div className="panel-header">
						<h3>年収の壁の進捗</h3>
						<span className="muted">見込み累計ベース</span>
					</div>
					<div id="home-walls" className="wall-list">
						{walls.length ? (
							walls.map((p) => <WallItem key={p.wall.id} prog={p} />)
						) : (
							<div className="empty">
								年収の壁が未設定です。設定画面で追加してください。
							</div>
						)}
					</div>
				</div>
				<div className="panel">
					<div className="panel-header">
						<h3>直近のシフト</h3>
						<button
							type="button"
							className="btn ghost small"
							onClick={() => goto("calendar")}
						>
							カレンダーへ
						</button>
					</div>
					<div id="home-upcoming" className="list">
						{upcoming.length ? (
							upcoming.map((x) => (
								<div
									key={x.event.id}
									className="list-item clickable"
									// oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- keeps the original div markup/styling; keyboard handled via onKeyDown
									role="button"
									tabIndex={0}
									onClick={(e) => {
										e.stopPropagation();
										openEvent(getEvent(data, x.event.id));
									}}
									onKeyDown={onActivateKey(() =>
										openEvent(getEvent(data, x.event.id)),
									)}
								>
									<span
										className="dot"
										style={{ background: x.job.color || "#4f7cff" }}
									/>
									<div className="list-main">
										<div className="list-title">{x.job.storeName}</div>
										<div className="list-meta">
											{fmtDateTime(new Date(x.event.startAt))} -{" "}
											{fmtTime(new Date(x.event.endAt))}
										</div>
									</div>
									<div className="list-right">
										{yen(x.pay.total)}
										<div className="list-meta">概算</div>
									</div>
								</div>
							))
						) : (
							<div className="empty">今後のシフトはありません。</div>
						)}
					</div>
				</div>
			</div>
			<div className="panel">
				<div className="panel-header">
					<h3>おすすめシフト候補</h3>
					<button
						type="button"
						className="btn ghost small"
						onClick={() => goto("recommend")}
					>
						もっと見る
					</button>
				</div>
				<div id="home-recommendations" className="recommend-list">
					{recs.length ? (
						recs.map((r) => (
							<RecCard key={`${r.job.id}-${r.start.toISOString()}`} r={r} />
						))
					) : (
						<div className="empty">
							推薦候補がありません。バイトマスタの営業時間を設定すると候補が表示されます。
						</div>
					)}
				</div>
			</div>
		</section>
	);
}
