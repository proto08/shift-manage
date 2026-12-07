import { Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { EventModal } from "#/components/EventModal";
import {
	useApp,
	VIEW_PATHS,
	VIEW_TITLES,
	type ViewKey,
} from "#/lib/app-context";
import { authClient } from "#/lib/auth-client";

const NAV: { view: ViewKey; icon: string; label: string }[] = [
	{ view: "home", icon: "⌂", label: "ホーム" },
	{ view: "calendar", icon: "▦", label: "カレンダー" },
	{ view: "income", icon: "¥", label: "収入サマリー" },
	{ view: "recommend", icon: "✦", label: "シフト推薦" },
	{ view: "jobs", icon: "⚑", label: "バイトマスタ" },
	{ view: "settings", icon: "⚙", label: "設定" },
];

export function AppShell() {
	const { user, goto, openEvent, toastState } = useApp();
	const pathname = useRouterState({ select: (s) => s.location.pathname });
	const view = (NAV.find((n) => VIEW_PATHS[n.view] === pathname)?.view ??
		"home") as ViewKey;
	// The drawer is open only for the path it was opened on, so navigating closes it.
	const [openPath, setOpenPath] = useState<string | null>(null);
	const open = openPath === pathname;
	const setOpen = (next: boolean) => setOpenPath(next ? pathname : null);
	const sidebarRef = useRef<HTMLElement>(null);
	const toggleRef = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		const onDoc = (e: MouseEvent) => {
			const t = e.target as Node;
			if (
				window.innerWidth <= 860 &&
				sidebarRef.current &&
				!sidebarRef.current.contains(t) &&
				!toggleRef.current?.contains(t)
			) {
				setOpenPath(null);
			}
		};
		document.addEventListener("click", onDoc);
		return () => document.removeEventListener("click", onDoc);
	}, []);

	return (
		<>
			<div id="main-view" className="main-view">
				<aside ref={sidebarRef} className={`sidebar ${open ? "open" : ""}`}>
					<div className="sidebar-brand">
						<div className="brand-mark small">¥</div>
						<div>
							<div className="sidebar-title">シフト管理</div>
							<div className="sidebar-user" id="sidebar-user">
								{user.email}
							</div>
						</div>
					</div>
					<nav className="nav" id="nav">
						{NAV.map((n) => (
							<button
								key={n.view}
								type="button"
								className={`nav-item ${view === n.view ? "active" : ""}`}
								onClick={() => goto(n.view)}
							>
								<span className="nav-icon">{n.icon}</span>
								{n.label}
							</button>
						))}
					</nav>
					<div className="sidebar-footer">
						<button
							type="button"
							className="btn ghost full"
							id="logout-btn"
							onClick={async () => {
								await authClient.signOut();
								window.location.assign("/login");
							}}
						>
							ログアウト
						</button>
					</div>
				</aside>

				<div className="content-wrap">
					<header className="topbar">
						<button
							ref={toggleRef}
							type="button"
							className="mobile-nav-toggle"
							id="mobile-nav-toggle"
							aria-label="メニュー"
							onClick={() => setOpen(!open)}
						>
							☰
						</button>
						<div>
							<h2 id="view-title">{VIEW_TITLES[view][0]}</h2>
							<p id="view-subtitle" className="view-subtitle">
								{VIEW_TITLES[view][1]}
							</p>
						</div>
						<div className="topbar-actions">
							<button
								type="button"
								className="btn primary"
								id="quick-add-btn"
								onClick={() => openEvent()}
							>
								＋ 予定を追加
							</button>
						</div>
					</header>
					<main className="content">
						<Outlet />
					</main>
				</div>
			</div>
			<EventModal />
			<div id="toast" className={`toast ${toastState.show ? "show" : ""}`}>
				{toastState.msg}
			</div>
		</>
	);
}
