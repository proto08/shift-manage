import { useNavigate, useRouter } from "@tanstack/react-router";
import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	addDays,
	monthKey,
	type ShiftEvent,
	startOfDay,
	toDateInput,
	type UserData,
} from "#/lib/domain";
import type { SessionUser } from "#/lib/server-data";

export type ViewKey =
	| "home"
	| "calendar"
	| "income"
	| "recommend"
	| "jobs"
	| "settings";

export const VIEW_PATHS: Record<ViewKey, string> = {
	home: "/",
	calendar: "/calendar",
	income: "/income",
	recommend: "/recommend",
	jobs: "/jobs",
	settings: "/settings",
};

export const VIEW_TITLES: Record<ViewKey, [string, string]> = {
	home: ["ホーム", "今月の状況を確認できます"],
	calendar: ["カレンダー", "シフトと予定をまとめて管理"],
	income: ["収入サマリー", "支払日ベースで年収の壁を確認"],
	recommend: ["シフト推薦", "入れられるシフト候補を計算"],
	jobs: ["バイトマスタ", "店舗情報・給与ルール・営業時間を設定"],
	settings: ["設定", "年収の壁とアカウント設定"],
};

export type UiState = {
	calDate: Date;
	calMode: "month" | "week";
	incomeMonth: string;
	incomeBasis: "paid" | "worked";
	/** undefined = nothing chosen yet (first job is shown); null = "new job" form */
	selectedJobId: string | null | undefined;
	selectedWallId: string | null | undefined;
	recFrom: string;
	recTo: string;
	recJobId: string;
};

export type EventDraft = Partial<Omit<ShiftEvent, "actualBreakMinutes">> & {
	actualBreakMinutes?: number | null;
};
export type EventModalState = {
	draft: EventDraft | null;
	autoFill: boolean;
	nonce: number;
} | null;

type Ctx = {
	user: SessionUser;
	data: UserData;
	ui: UiState;
	setUi: (patch: Partial<UiState>) => void;
	toast: (msg: string) => void;
	toastState: { msg: string; show: boolean };
	eventModal: EventModalState;
	openEvent: (draft?: EventDraft | null, opts?: { autoFill?: boolean }) => void;
	closeEvent: () => void;
	refresh: () => Promise<void>;
	goto: (view: ViewKey) => void;
};

const AppCtx = createContext<Ctx | null>(null);

export function useApp() {
	const c = useContext(AppCtx);
	if (!c) throw new Error("useApp outside provider");
	return c;
}

export function AppProvider({
	user,
	data,
	children,
}: {
	user: SessionUser;
	data: UserData;
	children: React.ReactNode;
}) {
	const router = useRouter();
	const navigate = useNavigate();
	const [ui, setUiState] = useState<UiState>(() => ({
		calDate: startOfDay(new Date()),
		calMode: "month",
		incomeMonth: monthKey(new Date()),
		incomeBasis: "paid",
		selectedJobId: undefined,
		selectedWallId: undefined,
		recFrom: toDateInput(addDays(new Date(), 0)),
		recTo: toDateInput(addDays(new Date(), 30)),
		recJobId: "",
	}));
	const setUi = useCallback(
		(patch: Partial<UiState>) => setUiState((s) => ({ ...s, ...patch })),
		[],
	);

	const [toastState, setToastState] = useState({ msg: "", show: false });
	const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	const toast = useCallback((msg: string) => {
		setToastState({ msg, show: true });
		clearTimeout(timer.current);
		timer.current = setTimeout(
			() => setToastState((t) => ({ ...t, show: false })),
			2600,
		);
	}, []);

	const [eventModal, setEventModal] = useState<EventModalState>(null);
	const nonce = useRef(0);
	const openEvent = useCallback(
		(draft: EventDraft | null = null, opts: { autoFill?: boolean } = {}) => {
			nonce.current += 1;
			setEventModal({
				draft,
				autoFill: opts.autoFill !== false,
				nonce: nonce.current,
			});
		},
		[],
	);
	const closeEvent = useCallback(() => setEventModal(null), []);

	const refresh = useCallback(async () => {
		await router.invalidate();
	}, [router]);

	const goto = useCallback(
		(view: ViewKey) => {
			void navigate({ to: VIEW_PATHS[view] });
		},
		[navigate],
	);

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") setEventModal(null);
		};
		document.addEventListener("keydown", onKey);
		return () => document.removeEventListener("keydown", onKey);
	}, []);

	const value = useMemo(
		() => ({
			user,
			data,
			ui,
			setUi,
			toast,
			toastState,
			eventModal,
			openEvent,
			closeEvent,
			refresh,
			goto,
		}),
		[
			user,
			data,
			ui,
			setUi,
			toast,
			toastState,
			eventModal,
			openEvent,
			closeEvent,
			refresh,
			goto,
		],
	);
	return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}
