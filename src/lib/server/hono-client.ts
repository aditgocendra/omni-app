import { B_APP_URL } from '$app/env/private';
import type { RequestEvent } from '@sveltejs/kit';
import {
	ACCESS_TOKEN_COOKIE,
	REFRESH_TOKEN_COOKIE,
	clearAuthCookies,
	extractRefreshTokenFromSetCookie,
	setAccessTokenCookie,
	setRefreshTokenCookie
} from '#lib/server/cookies.ts';

export class BAppError extends Error {
	readonly status: number;
	readonly errors?: unknown;

	constructor(status: number, message: string, errors?: unknown) {
		super(message);
		this.name = 'BAppError';
		this.status = status;
		this.errors = errors;
	}
}

function readBAppBaseUrl(): string {
	const baseUrl = B_APP_URL.trim().replace(/\/+$/, '');
	if (!baseUrl) {
		throw new Error('Missing env: B_APP_URL');
	}
	return baseUrl;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseJsonSafe(text: string): unknown {
	if (!text) {
		return undefined;
	}

	try {
		return JSON.parse(text) as unknown;
	} catch {
		return undefined;
	}
}

const refreshPromises = new WeakMap<RequestEvent, Promise<string | null>>();

function refreshAccessToken(event: RequestEvent): Promise<string | null> {
	const pending = refreshPromises.get(event);
	if (pending !== undefined) {
		return pending;
	}

	const refreshToken = event.cookies.get(REFRESH_TOKEN_COOKIE);
	if (!refreshToken) {
		return Promise.resolve(null);
	}

	const refreshPromise = (async (): Promise<string | null> => {
		try {
			const res = await event.fetch(`${readBAppBaseUrl()}/api/v1/auth/refresh`, {
				method: 'POST',
				headers: {
					Cookie: `${REFRESH_TOKEN_COOKIE}=${refreshToken}`
				}
			});

			if (res.ok) {
				const parsed = parseJsonSafe(await res.text());
				const record = isRecord(parsed) ? parsed : null;
				const dataValue = record?.data;
				const data = isRecord(dataValue) ? dataValue : null;
				const accessToken = data?.accessToken;

				if (typeof accessToken === 'string' && accessToken.length > 0) {
					setAccessTokenCookie(event.cookies, accessToken);
					event.locals.accessToken = accessToken;

					const rotated = extractRefreshTokenFromSetCookie(res.headers);
					if (rotated) {
						setRefreshTokenCookie(event.cookies, rotated.token, rotated.maxAge);
					}

					return accessToken;
				}
			}
		} catch {
			// Network failure is treated as an expired session below.
		} finally {
			refreshPromises.delete(event);
		}

		clearAuthCookies(event.cookies);
		event.locals.accessToken = null;
		return null;
	})();

	refreshPromises.set(event, refreshPromise);
	return refreshPromise;
}

export async function bAppRequest<T>(
	event: RequestEvent,
	path: string,
	init: RequestInit = {},
	retried = false
): Promise<T> {
	const headers = new Headers(init.headers);

	const token = event.locals.accessToken ?? event.cookies.get(ACCESS_TOKEN_COOKIE);
	if (token && !headers.has('Authorization')) {
		headers.set('Authorization', `Bearer ${token}`);
	}

	const body = init.body;
	const hasSpecialBody =
		body instanceof FormData || body instanceof Blob || body instanceof URLSearchParams;

	if (body !== undefined && body !== null && !hasSpecialBody && !headers.has('Content-Type')) {
		headers.set('Content-Type', 'application/json');
	}

	const res = await event.fetch(`${readBAppBaseUrl()}${path}`, {
		...init,
		headers
	});

	if (res.status === 401 && !retried && !path.startsWith('/api/v1/auth/')) {
		const refreshedToken = await refreshAccessToken(event);
		if (refreshedToken) {
			return bAppRequest<T>(event, path, init, true);
		}

		throw new BAppError(401, 'Session expired');
	}

	if (res.status === 204) {
		return undefined as T;
	}

	const text = await res.text();
	const parsed = parseJsonSafe(text);
	const record = isRecord(parsed) ? parsed : null;

	if (!res.ok || record?.success === false) {
		const upstreamMessage = record?.message;
		const message =
			typeof upstreamMessage === 'string' && upstreamMessage.length > 0
				? upstreamMessage
				: res.statusText || `Upstream error (${res.status})`;

		throw new BAppError(res.status, message, record?.errors);
	}

	return (record && 'data' in record ? record.data : undefined) as T;
}
