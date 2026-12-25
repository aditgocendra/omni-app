export class ApiClientError extends Error {
  readonly status: number;
  readonly errors?: unknown;

  constructor(status: number, message: string, errors?: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.errors = errors;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}


function isFormDataBody(body: unknown): boolean {
  return typeof FormData !== "undefined" && body instanceof FormData;
}

export async function requestJson<T>(
  url: string,
  init?: RequestInit,
): Promise<T> {
  const headers = new Headers(init?.headers);
  const body = init?.body;

  if (
    body !== undefined &&
    body !== null &&
    !isFormDataBody(body) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(url, { ...init, headers });

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  let parsed: unknown;

  if (text.length > 0) {
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      parsed = undefined;
    }
  }

  const record = isRecord(parsed) ? parsed : null;
  const bodyMessage =
    record && typeof record.message === "string" && record.message.length > 0
      ? record.message
      : null;
  const bodyErrors = record?.errors;
  const fallbackMessage =
    res.statusText.length > 0
      ? res.statusText
      : `Request failed with status ${res.status}`;

  if (!res.ok) {
    throw new ApiClientError(
      res.status,
      bodyMessage ?? fallbackMessage,
      bodyErrors,
    );
  }

  if (record?.success === false) {
    throw new ApiClientError(
      res.status,
      bodyMessage ?? fallbackMessage,
      bodyErrors,
    );
  }

  return parsed as T;
}
