import { useForm } from "@tanstack/react-form";
import { useState } from "react";
import * as v from "valibot";
import { InputField } from "#/components/form-fields";
import { onActivateKey } from "#/lib/a11y";
import { errorMessage } from "#/lib/errors";
import { useApp } from "#/lib/app-context";
import { getWall, type Wall, yen } from "#/lib/domain";
import { WallInputSchema } from "#/lib/schemas";
import { deleteWall, saveWall } from "#/lib/server-data";

function WallForm({ wall }: { wall: Wall | null }) {
	const { setUi, toast, refresh } = useApp();
	const [error, setError] = useState("");
	const form = useForm({
		defaultValues: {
			name: wall?.name || "",
			amount: String(wall?.amount ?? ""),
			includeTransport: !!wall?.includeTransport,
		},
		onSubmit: async ({ value }) => {
			setError("");
			const parsed = v.safeParse(WallInputSchema, {
				id: wall?.id,
				name: value.name,
				amount: Number(value.amount),
				includeTransport: value.includeTransport,
			});
			if (!parsed.success) {
				setError(parsed.issues[0].message);
				return;
			}
			try {
				const { id } = await saveWall({ data: parsed.output });
				await refresh();
				setUi({ selectedWallId: id });
				toast("年収の壁を保存しました");
			} catch (err) {
				setError(errorMessage(err, "保存に失敗しました"));
			}
		},
	});

	return (
		<form
			id="wall-form"
			className="form-grid"
			onSubmit={(e) => {
				e.preventDefault();
				void form.handleSubmit();
			}}
		>
			<InputField
				form={form}
				name="name"
				label="名称"
				required
				placeholder="扶養内 103万"
			/>
			<InputField
				form={form}
				name="amount"
				label="金額（円）"
				type="number"
				min="1"
				step="1"
				required
			/>
			<form.Field name="includeTransport">
				{(field) => (
					<label className="checkbox-label form-span">
						<input
							type="checkbox"
							name="includeTransport"
							checked={field.state.value}
							onChange={(e) => field.handleChange(e.target.checked)}
						/>{" "}
						交通費をこの壁の計算に含める
					</label>
				)}
			</form.Field>
			<p className="form-error form-span" id="wall-form-error">
				{error}
			</p>
			<div className="form-actions form-span">
				<button
					type="button"
					className={`btn ghost danger-text ${wall ? "" : "hidden"}`}
					id="wall-delete-btn"
					onClick={async () => {
						if (!wall) return;
						if (!confirm(`「${wall.name}」を削除しますか？`)) return;
						try {
							await deleteWall({ data: { id: wall.id } });
							await refresh();
							setUi({ selectedWallId: undefined });
							toast("年収の壁を削除しました");
						} catch (err) {
							toast(errorMessage(err, "削除に失敗しました"));
						}
					}}
				>
					削除
				</button>
				<button type="submit" className="btn primary">
					保存
				</button>
			</div>
		</form>
	);
}

export function Settings() {
	const { data, user, ui, setUi } = useApp();
	const walls = data.walls;
	const selected =
		ui.selectedWallId === null
			? null
			: (getWall(data, ui.selectedWallId) ?? walls[0] ?? null);
	const [formNonce, setFormNonce] = useState(0);

	return (
		<section id="view-settings" className="view">
			<div className="grid settings-grid">
				<div className="panel">
					<div className="panel-header">
						<h3>年収の壁</h3>
						<button
							type="button"
							className="btn primary small"
							id="wall-add-btn"
							onClick={() => {
								setUi({ selectedWallId: null });
								setFormNonce((n) => n + 1);
							}}
						>
							＋ 追加
						</button>
					</div>
					<div id="walls-list" className="list">
						{walls.length ? (
							walls.map((w) => (
								<div
									key={w.id}
									className={`list-item clickable ${selected?.id === w.id ? "selected" : ""}`}
									// oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- keeps the original div markup/styling; keyboard handled via onKeyDown
									role="button"
									tabIndex={0}
									onClick={() => setUi({ selectedWallId: w.id })}
									onKeyDown={onActivateKey(() =>
										setUi({ selectedWallId: w.id }),
									)}
								>
									<div className="list-main">
										<div className="list-title">{w.name}</div>
										<div className="list-meta">
											{w.includeTransport
												? "交通費を含める"
												: "交通費を含めない"}
										</div>
									</div>
									<div className="list-right">{yen(w.amount)}</div>
								</div>
							))
						) : (
							<div className="empty">年収の壁がありません。</div>
						)}
					</div>
				</div>
				<div className="panel">
					<div className="panel-header">
						<h3>壁の編集</h3>
					</div>
					<WallForm
						key={`${selected?.id ?? "new"}-${formNonce}`}
						wall={selected}
					/>
				</div>
				<div className="panel form-span">
					<div className="panel-header">
						<h3>アカウント</h3>
					</div>
					<div className="account-box">
						<div>
							<div className="muted small-text">ログイン中</div>
							<div id="settings-email">{user.email}</div>
						</div>
						<p className="muted small-text">
							データは Cloudflare D1 にアカウントごとに保存されます。ログインは
							GitHub 認証です。
						</p>
					</div>
				</div>
			</div>
		</section>
	);
}
