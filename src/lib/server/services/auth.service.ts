import { B_APP_URL } from '$app/env/private';
import type { RequestEvent } from '@sveltejs/kit';
import { BAppError } from '#lib/server/hono-client.ts';
import type { LoginInput, RegisterSuperAdminInput } from '#lib/contracts/auth.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readBAppBaseUrl(): string {
	const baseUrl = B_APP_URL.trim().replace(/\/+$/, '');
	if (!baseUrl) {
		throw new Error('Missing env: B_APP_URL');
	}
	return baseUrl;
}

function parseRefreshToken(headers: Headers): string | null {
	const setCookies = headers.getSetCookie?.() ?? [];
	for (const cookie of setCookies) {
		const match = /refresh_token=([^;]+)/.exec(cookie);
		if (match && match[1]) {
			return match[1].trim();
		}
	}
	return null;
}

function cookieBaseOptions(): {
	path: string;
	httpOnly: boolean;
	sameSite: 'lax';
	secure: boolean;
} {
	return {
		path: '/',
		httpOnly: true,
		sameSite: 'lax' as const,
		secure: process.env.NODE_ENV === 'production'
	};
}

export async function loginAndSetCookies(event: RequestEvent, input: LoginInput): Promise<void> {
	const res = await event.fetch(`${readBAppBaseUrl()}/api/v1/auth/login`, {
		method: 'POST',
		headers: {
			accept: 'application/json',
			'content-type': 'application/json'
		},
		body: JSON.stringify({
			email: input.email.trim().toLowerCase(),
			password: input.password
		})
	});

	const parsed: unknown = await res.json().catch(() => null);
	const record = isRecord(parsed) ? parsed : null;

	if (!res.ok || record?.success === false) {
		const rawMessage = record?.message;
		const message =
			typeof rawMessage === 'string' && rawMessage.trim().length > 0
				? rawMessage.trim()
				: 'Invalid email or password.';
		throw new BAppError(res.status || 401, message, record?.errors);
	}

	const rawData = record?.data;
	const data = isRecord(rawData) ? rawData : null;
	const rawAccessToken = data?.accessToken;
	const accessToken = typeof rawAccessToken === 'string' ? rawAccessToken.trim() : '';

	if (!accessToken) {
		throw new BAppError(502, 'Invalid login response from server.');
	}

	event.cookies.set('access_token', accessToken, {
		...cookieBaseOptions(),
		maxAge: 15 * 60
	});

	const refreshToken = parseRefreshToken(res.headers);
	if (refreshToken) {
		event.cookies.set('refresh_token', refreshToken, {
			...cookieBaseOptions(),
			maxAge: 7 * 24 * 60 * 60
		});
	}
}

export async function registerSuperAdmin(
	event: RequestEvent,
	input: RegisterSuperAdminInput
): Promise<void> {
	const res = await event.fetch(`${readBAppBaseUrl()}/api/v1/auth/register`, {
		method: 'POST',
		headers: {
			accept: 'application/json',
			'content-type': 'application/json'
		},
		body: JSON.stringify({
			email: input.email.trim(),
			username: input.username.trim(),
			fullName: input.fullName.trim() || undefined,
			password: input.password,
			phoneNumber: input.phone.trim() || undefined,
			role: 'SUPER_ADMIN'
		})
	});

	const parsed: unknown = await res.json().catch(() => null);
	const record = isRecord(parsed) ? parsed : null;

	if (!res.ok || record?.success === false) {
		const rawMessage = record?.message;
		const message =
			typeof rawMessage === 'string' && rawMessage.trim().length > 0
				? rawMessage.trim()
				: 'An unexpected error occurred during initialization.';
		throw new BAppError(res.status || 400, message, record?.errors);
	}
}

export async function logoutAndClearCookies(event: RequestEvent): Promise<void> {
	const accessToken = event.cookies.get('access_token');
	const refreshToken = event.cookies.get('refresh_token');

	const headers: Record<string, string> = {};
	if (accessToken) {
		headers.Authorization = `Bearer ${accessToken}`;
	}
	if (refreshToken) {
		headers.Cookie = `refresh_token=${refreshToken}`;
	}

	try {
		await event.fetch(`${readBAppBaseUrl()}/api/v1/auth/logout`, {
			method: 'POST',
			headers
		});
	} catch {
		// abaikan error jaringan saat logout
	}

	event.cookies.delete('access_token', { path: '/' });
	event.cookies.delete('refresh_token', { path: '/' });
}
