import type {
	BackendRoleStatus,
	CreateRolePayload,
	UpdateRoleStatusPayload
} from '#lib/contracts/rbac.ts';
import { isRecord, parseJson, toTrimmedString } from './helpers.ts';

export type UserRoleParseResult<T> =
	| { ok: true; value: T }
	| { ok: false; message: string };

export interface UpdateRoleStatusParseValue {
	id: string;
	payload: UpdateRoleStatusPayload;
}

export function parseActionPayload(formData: FormData): Record<string, unknown> | null {
	const raw = formData.get('payload');

	if (typeof raw !== 'string') {
		return null;
	}

	const parsed = parseJson(raw);

	return isRecord(parsed) ? parsed : null;
}

export function parseBackendRoleStatus(value: unknown): BackendRoleStatus | null {
	return value === 'ACTIVE' || value === 'INACTIVE' ? value : null;
}

export function parseCreateRolePayload(
	formData: FormData
): UserRoleParseResult<CreateRolePayload> {
	const record = parseActionPayload(formData);

	if (!record) {
		return { ok: false, message: 'Payload role tidak valid.' };
	}

	const name = toTrimmedString(record.name) ?? '';
	const key = toTrimmedString(record.key) ?? '';

	if (!name || !key) {
		return { ok: false, message: 'Nama dan kode role wajib diisi.' };
	}

	const rawDescription = record.description;

	if (typeof rawDescription !== 'string') {
		return { ok: false, message: 'Deskripsi role tidak valid.' };
	}

	const status = parseBackendRoleStatus(record.status);

	if (!status) {
		return { ok: false, message: 'Status role tidak valid.' };
	}

	return {
		ok: true,
		value: {
			name,
			key,
			description: rawDescription.trim(),
			status
		}
	};
}

export function parseUpdateRoleStatusPayload(
	formData: FormData
): UserRoleParseResult<UpdateRoleStatusParseValue> {
	const record = parseActionPayload(formData);

	if (!record) {
		return { ok: false, message: 'Payload status role tidak valid.' };
	}

	const id = toTrimmedString(record.id) ?? '';

	if (!id) {
		return { ok: false, message: 'ID role wajib diisi.' };
	}

	const status = parseBackendRoleStatus(record.status);

	if (!status) {
		return { ok: false, message: 'Status role tidak valid.' };
	}

	return { ok: true, value: { id, payload: { status } } };
}

export function parseDeleteRolePayload(formData: FormData): UserRoleParseResult<string> {
	const record = parseActionPayload(formData);

	if (!record) {
		return { ok: false, message: 'Payload hapus role tidak valid.' };
	}

	const id = toTrimmedString(record.id) ?? '';

	if (!id) {
		return { ok: false, message: 'ID role wajib diisi.' };
	}

	return { ok: true, value: id };
}
