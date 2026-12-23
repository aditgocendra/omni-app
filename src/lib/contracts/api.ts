export type ApiSuccess<T> = {
  success: true;
  message: string;
  data?: T;
};

export type ApiFailure = {
  success: false;
  message: string;
  errors?: unknown;
};

export type ApiEnvelope<T> = ApiSuccess<T> | ApiFailure;

export type PaginationMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type PagedByPagination<T> = {
  items: T[];
  pagination: PaginationMeta;
};

export type PagedByMeta<T> = {
  items: T[];
  meta: PaginationMeta;
};

export type PagedFlat<T> = {
  items: T[];
  total: number;
  page: number;
  limit: number;
};

export type NormalizedPage<T> = {
  items: T[];
  pagination: PaginationMeta;
};

export function normalizePagination<T>(
  data: PagedByPagination<T> | PagedByMeta<T> | PagedFlat<T>,
): NormalizedPage<T> {
  if ("pagination" in data) {
    return { items: data.items, pagination: data.pagination };
  }

  if ("meta" in data) {
    return { items: data.items, pagination: data.meta };
  }

  const { items, total, page, limit } = data;
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, limit)));

  return {
    items,
    pagination: { page, limit, total, totalPages },
  };
}

export type SessionUser = {
  id: string;
  sub?: string;
  email: string;
  name?: string;
  fullName?: string;
  username?: string;
  role?: string;
  phoneNumber?: string;
  [key: string]: unknown;
};
