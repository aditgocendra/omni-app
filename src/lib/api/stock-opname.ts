import { requestJson } from "#lib/api/http.ts";
import type { ApiSuccess } from "#lib/contracts/api.ts";
import type {
  StockOpnameCandidate,
  StockOpnameCandidateQuery,
} from "#lib/contracts/inventory.ts";

const CANDIDATES_PATH = "/api/inventory/opnames/candidates";

function appendQueryParam(
  params: URLSearchParams,
  key: string,
  value: string | null | undefined,
): void {
  if (value === undefined || value === null || value === "") return;
  params.set(key, value);
}

export async function fetchOpnameCandidates(
  warehouseId: string,
  query: StockOpnameCandidateQuery = {},
  signal?: AbortSignal,
): Promise<StockOpnameCandidate[]> {
  const params = new URLSearchParams();
  appendQueryParam(params, "warehouseId", warehouseId);
  appendQueryParam(params, "categoryId", query.categoryId);
  appendQueryParam(params, "brandId", query.brandId);
  appendQueryParam(params, "search", query.search);

  const queryString = params.toString();
  const url = queryString
    ? `${CANDIDATES_PATH}?${queryString}`
    : CANDIDATES_PATH;

  const res = await requestJson<ApiSuccess<StockOpnameCandidate[]>>(url, {
    signal,
  });

  return res.data ?? [];
}
