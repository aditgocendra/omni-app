import { requestJson } from "#lib/api/http.ts";
import type { ApiSuccess } from "#lib/contracts/api.ts";
import type { GetUsersParams, UserListResponseData } from "#lib/contracts/user.ts";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function buildUsersQuery(params: GetUsersParams): string {
  const query = new URLSearchParams();
  const { page, limit, search, role, sortBy, sortOrder } = params;

  if (typeof page === "number" && Number.isFinite(page) && Number.isInteger(page) && page > 0) {
    query.set("page", String(page));
  }

  if (typeof limit === "number" && Number.isFinite(limit) && Number.isInteger(limit) && limit > 0) {
    query.set("limit", String(limit));
  }

  const normalizedSearch = search?.trim();
  if (normalizedSearch) {
    query.set("search", normalizedSearch);
  }

  const normalizedRole = role?.trim();
  if (normalizedRole && normalizedRole !== "all") {
    query.set("role", normalizedRole);
  }

  if (sortBy === "fullName" || sortBy === "createdAt") {
    query.set("sortBy", sortBy);
  }

  if (sortOrder === "asc" || sortOrder === "desc") {
    query.set("sortOrder", sortOrder);
  }

  return query.toString();
}

export async function fetchUsers(
  params: GetUsersParams = {},
  signal?: AbortSignal,
): Promise<UserListResponseData> {
  const query = buildUsersQuery(params);
  const url = query.length > 0 ? `/api/users?${query}` : "/api/users";
  const init: RequestInit = {};
  if (signal) {
    init.signal = signal;
  }

  const res = await requestJson<ApiSuccess<UserListResponseData>>(url, init);
  const data = res.data;

  if (!data) {
    throw new Error("Respons daftar pengguna tidak valid.");
  }

  const record: unknown = data;
  if (!isRecord(record) || !Array.isArray(record.items)) {
    throw new Error("Respons daftar pengguna tidak valid.");
  }

  return data;
}
