import type {
	CreateUserRequestPayload,
	UpdateUserRequestPayload
} from '#lib/contracts/user.ts';
import { isRecord, parseJson, toTrimmedString } from './helpers.ts';

export type AllowedUserStatus = 'ACTIVE' | 'INACTIVE';

export type UserManageParseResult<T> =
	| { ok: true; value: T }
	| { ok: false; message: string };

export interface UpdateUserParseValue {
	id: string;
	payload: UpdateUserRequestPayload;
}

export interface UpdateUserStatusParseValue {
	id: string;
	status: AllowedUserStatus;
}

export interface ResetUserPasswordParseValue {
	id: string;
	password: string;
}

function parsePayloadRecord(formData: FormData): Record<string, unknown> | null {
	const raw = formData.get('payload');

	if (typeof raw !== 'string') {
		return null;
	}

	const parsed = parseJson(raw);

	return isRecord(parsed) ? parsed : null;
}

export function parseUserStatus(value: unknown): AllowedUserStatus | null {
	const normalized = (toTrimmedString(value) ?? '').toUpperCase();

	if (normalized === 'ACTIVE' || normalized === 'INACTIVE') {
		return normalized;
	}

	return null;
}

export function parseIdList(value: unknown): string[] {
	if (!Array.isArray(value)) {
		return [];
	}

	const ids = new Set<string>();
	const items: unknown[] = value;

	for (const item of items) {
		const id = toTrimmedString(item) ?? '';

		if (id.length > 0) {
			ids.add(id);
		}
	}

	return [...ids];
}

export function parseCreateUserPayload(
	formData: FormData
): UserManageParseResult<CreateUserRequestPayload> {
	const record = parsePayloadRecord(formData);

	if (!record) {
		return { ok: false, message: 'Data pengguna tidak valid.' };
	}

	const fullName = toTrimmedString(record.fullName) ?? '';
	const email = (toTrimmedString(record.email) ?? '').toLowerCase();
	const role = toTrimmedString(record.role) ?? '';
	const status = parseUserStatus(record.status);
	const phoneNumber = toTrimmedString(record.phoneNumber) ?? '';
	const password = typeof record.password === 'string' ? record.password : '';

	if (!fullName) {
		return { ok: false, message: 'Nama lengkap wajib diisi.' };
	}

	if (!email) {
		return { ok: false, message: 'Email wajib diisi.' };
	}

	if (!role) {
		return { ok: false, message: 'Role wajib dipilih.' };
	}

	if (!status) {
		return { ok: false, message: 'Status pengguna tidak valid.' };
	}

	if (password.length === 0) {
		return { ok: false, message: 'Password wajib diisi.' };
	}

	const payload: CreateUserRequestPayload = {
		fullName,
		email,
		role,
		status,
		password
	};

	if (phoneNumber) {
		payload.phoneNumber = phoneNumber;
	}

	return { ok: true, value: payload };
}

export function parseUpdateUserPayload(
	formData: FormData
): UserManageParseResult<UpdateUserParseValue> {
	const record = parsePayloadRecord(formData);

	if (!record) {
		return { ok: false, message: 'Data pengguna tidak valid.' };
	}

	const id = (toTrimmedString(record.id) ?? '') || (toTrimmedString(formData.get('id')) ?? '');
	const fullName = toTrimmedString(record.fullName) ?? '';
	const email = (toTrimmedString(record.email) ?? '').toLowerCase();
	const role = toTrimmedString(record.role) ?? '';
	const status = parseUserStatus(record.status);
	const phoneNumber = toTrimmedString(record.phoneNumber) ?? '';

	if (!id) {
		return { ok: false, message: 'ID pengguna wajib diisi.' };
	}

	if (!fullName) {
		return { ok: false, message: 'Nama lengkap wajib diisi.' };
	}

	if (!email) {
		return { ok: false, message: 'Email wajib diisi.' };
	}

	if (!role) {
		return { ok: false, message: 'Role wajib dipilih.' };
	}

	if (!status) {
		return { ok: false, message: 'Status pengguna tidak valid.' };
	}

	const payload: UpdateUserRequestPayload = {
		fullName,
		email,
		role,
		status
	};

	if (phoneNumber) {
		payload.phoneNumber = phoneNumber;
	}

	return { ok: true, value: { id, payload } };
}

export function parseUpdateUserStatusPayload(
	formData: FormData
): UserManageParseResult<UpdateUserStatusParseValue> {
	const record = parsePayloadRecord(formData);
	const id = (toTrimmedString(record?.id) ?? '') || (toTrimmedString(formData.get('id')) ?? '');
	const status = parseUserStatus(record?.status) ?? parseUserStatus(formData.get('status'));

	if (!id) {
		return { ok: false, message: 'ID pengguna wajib diisi.' };
	}

	if (!status) {
		return { ok: false, message: 'Status pengguna tidak valid.' };
	}

	return { ok: true, value: { id, status } };
}

export function parseResetUserPasswordPayload(
	formData: FormData
): UserManageParseResult<ResetUserPasswordParseValue> {
	const record = parsePayloadRecord(formData);
	const id = (toTrimmedString(record?.id) ?? '') || (toTrimmedString(formData.get('id')) ?? '');
	const payloadPassword = record?.password;
	const formPassword = formData.get('password');
	let password = '';

	if (typeof payloadPassword === 'string' && payloadPassword.length > 0) {
		password = payloadPassword;
	} else if (typeof formPassword === 'string') {
		password = formPassword;
	}

	if (!id) {
		return { ok: false, message: 'ID pengguna wajib diisi.' };
	}

	if (password.length < 6) {
		return { ok: false, message: 'Password minimal 6 karakter.' };
	}

	return { ok: true, value: { id, password } };
}

export function parseDeleteUserPayload(formData: FormData): UserManageParseResult<string> {
	const record = parsePayloadRecord(formData);
	const id = (toTrimmedString(record?.id) ?? '') || (toTrimmedString(formData.get('id')) ?? '');

	if (!id) {
		return { ok: false, message: 'ID pengguna wajib diisi.' };
	}

	return { ok: true, value: id };
}

export function parseBulkDeleteUserIds(formData: FormData): string[] {
	const parsed = parseJson(formData.get('payload'));
	const collected = new Set<string>();

	if (Array.isArray(parsed)) {
		for (const id of parseIdList(parsed)) {
			collected.add(id);
		}
	} else if (isRecord(parsed)) {
		for (const id of parseIdList(parsed.ids)) {
			collected.add(id);
		}
	}

	for (const entry of formData.getAll('ids')) {
		const trimmed = toTrimmedString(entry) ?? '';

		if (!trimmed) {
			continue;
		}

		const parsedEntry = parseJson(trimmed);
		const entryIds = Array.isArray(parsedEntry) ? parseIdList(parsedEntry) : parseIdList([trimmed]);

		for (const id of entryIds) {
			collected.add(id);
		}
	}

	return [...collected];
}
