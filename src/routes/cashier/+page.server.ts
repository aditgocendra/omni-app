import { fail } from "@sveltejs/kit";
import type { Actions, PageServerLoad } from "./$types";
import type { CheckoutItemInput, CheckoutPayload } from "#lib/contracts/pos.ts";
import { BAppError } from "#lib/server/hono-client.ts";
import {
  checkoutPosTransaction,
  getPosSettings,
} from "#lib/server/services/pos.service.ts";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseJson(value: unknown): unknown {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return null;
  }
}

function toTrimmedString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.length === 0) return null;
    const numeric = Number(trimmed);
    return Number.isFinite(numeric) ? numeric : null;
  }
  return null;
}

function parseCheckoutPayload(raw: unknown): CheckoutPayload | null {
  const record = isRecord(raw) ? raw : null;
  if (!record) return null;

  const paymentMethod = toTrimmedString(record.paymentMethod);
  if (paymentMethod !== "CASH" && paymentMethod !== "QRIS") return null;

  const rawItems: unknown = record.items;
  if (!Array.isArray(rawItems) || rawItems.length === 0) return null;

  const items: CheckoutItemInput[] = [];
  for (const entry of rawItems) {
    const rawItem: unknown = entry;
    const item = isRecord(rawItem) ? rawItem : null;
    if (!item) return null;

    const variantId = toTrimmedString(item.variantId);
    if (!variantId) return null;

    const qty = toFiniteNumber(item.qty);
    if (qty === null || !Number.isInteger(qty) || qty <= 0) return null;

    const parsedItem: CheckoutItemInput = { variantId, qty };

    const rawDiscountAmount = item.discountAmount;
    if (rawDiscountAmount !== undefined && rawDiscountAmount !== null) {
      const discountAmount = toFiniteNumber(rawDiscountAmount);
      if (discountAmount === null || discountAmount < 0) return null;
      parsedItem.discountAmount = discountAmount;
    }

    items.push(parsedItem);
  }

  const payload: CheckoutPayload = { paymentMethod, items };

  const rawWarehouseId = record.warehouseId;
  if (rawWarehouseId !== undefined && rawWarehouseId !== null) {
    if (typeof rawWarehouseId !== "string") return null;
    const warehouseId = rawWarehouseId.trim();
    if (warehouseId.length > 0) payload.warehouseId = warehouseId;
  }

  const rawCashReceived = record.cashReceived;
  if (rawCashReceived !== undefined && rawCashReceived !== null) {
    const cashReceived = toFiniteNumber(rawCashReceived);
    if (cashReceived === null || cashReceived < 0) return null;
    payload.cashReceived = cashReceived;
  }

  const rawNotes = record.notes;
  if (rawNotes !== undefined && rawNotes !== null) {
    if (typeof rawNotes !== "string") return null;
    const notes = rawNotes.trim();
    if (notes.length > 0) payload.notes = notes;
  }

  return payload;
}

export const load: PageServerLoad = async (event) => {
  try {
    const settings = await getPosSettings(event);
    return { settings, settingsError: null };
  } catch (err) {
    if (err instanceof BAppError) {
      return { settings: null, settingsError: err.message };
    }
    throw err;
  }
};

export const actions: Actions = {
  checkout: async (event) => {
    const formData = await event.request.formData();
    const rawPayload = parseJson(formData.get("payload"));
    const payload = parseCheckoutPayload(rawPayload);

    if (!payload) {
      return fail(400, {
        action: "checkout" as const,
        message: "Data checkout tidak valid.",
      });
    }

    try {
      const receipt = await checkoutPosTransaction(event, payload);
      return { action: "checkout" as const, receipt };
    } catch (err) {
      if (err instanceof BAppError) {
        return fail(err.status, {
          action: "checkout" as const,
          message: err.message,
        });
      }
      throw err;
    }
  },
};
