import { env } from "cloudflare:workers";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { getDb } from "#/db";
import * as schema from "#/db/schema";

export const createAuth = () =>
	betterAuth({
		baseURL: env.BETTER_AUTH_URL,
		secret: env.BETTER_AUTH_SECRET,
		database: drizzleAdapter(getDb(), { provider: "sqlite", schema }),
		socialProviders: {
			github: {
				clientId: env.GITHUB_CLIENT_ID,
				clientSecret: env.GITHUB_CLIENT_SECRET,
				// No scopes: the public profile is enough, so email is never requested.
				disableDefaultScope: true,
				// Keep only the GitHub id and login. The email column is required and
				// unique, so it holds a placeholder that can never receive mail.
				mapProfileToUser: (profile) => ({
					name: profile.login,
					email: `${profile.id}@github.invalid`,
					emailVerified: false,
					image: undefined,
				}),
			},
		},
		account: { updateAccountOnSignIn: false },
		// Do not store provider tokens, IP addresses or user agents.
		databaseHooks: {
			account: {
				create: {
					before: async (account) => ({
						data: {
							...account,
							accessToken: null,
							refreshToken: null,
							idToken: null,
						},
					}),
				},
			},
			session: {
				create: {
					before: async (session) => ({
						data: { ...session, ipAddress: null, userAgent: null },
					}),
				},
			},
		},
		// Must be the last plugin.
		plugins: [tanstackStartCookies()],
	});
