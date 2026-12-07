import { createFileRoute, redirect } from "@tanstack/react-router";
import { authClient } from "#/lib/auth-client";
import { getSessionUser } from "#/lib/server-data";

export const Route = createFileRoute("/login")({
	beforeLoad: async () => {
		if (await getSessionUser()) throw redirect({ to: "/" });
	},
	component: Login,
});

function Login() {
	return (
		<section id="auth-view" className="auth-view">
			<div className="auth-card">
				<div className="auth-brand">
					<div className="brand-mark">¥</div>
					<h1>バイトシフト管理</h1>
					<p>掛け持ちバイトの予定と収入を、ひとつに。</p>
				</div>
				<div className="auth-form">
					<button
						type="button"
						className="btn primary full"
						onClick={() =>
							authClient.signIn.social({ provider: "github", callbackURL: "/" })
						}
					>
						GitHub でログイン
					</button>
				</div>
				<p className="auth-note">
					GitHub
					アカウントでログインします。データはアカウントごとにクラウド（Cloudflare
					D1）へ保存されます。
				</p>
			</div>
		</section>
	);
}
