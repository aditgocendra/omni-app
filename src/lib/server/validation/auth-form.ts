import { toTrimmedString } from './helpers.ts';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[a-zA-Z0-9_]+$/;

export interface LoginPayload {
	email: string;
	password: string;
}

export interface RegisterPayload {
	fullName: string;
	username: string;
	email: string;
	phone: string;
	password: string;
}

export function parseLoginPayload(formData: FormData): LoginPayload | null {
	const email = toTrimmedString(formData.get('email')) ?? '';
	const rawPassword = formData.get('password');
	const password = typeof rawPassword === 'string' ? rawPassword : '';

	if (!email || !password || !EMAIL_PATTERN.test(email)) {
		return null;
	}

	return { email, password };
}

export function parseRegisterPayload(formData: FormData): RegisterPayload | null {
	const fullName = toTrimmedString(formData.get('fullName')) ?? '';
	const username = toTrimmedString(formData.get('username')) ?? '';
	const email = toTrimmedString(formData.get('email')) ?? '';
	const phone = toTrimmedString(formData.get('phone')) ?? '';
	const rawPassword = formData.get('password');
	const password = typeof rawPassword === 'string' ? rawPassword : '';

	if (
		!fullName ||
		!username ||
		!email ||
		!phone ||
		!password ||
		username.length < 3 ||
		!USERNAME_PATTERN.test(username) ||
		!EMAIL_PATTERN.test(email) ||
		password.length < 8
	) {
		return null;
	}

	return { fullName, username, email, phone, password };
}
