import { fail } from "@sveltejs/kit";
import type { Actions, PageServerLoad } from "./$types";
import { BAppError } from "#lib/server/hono-client.ts";
import {
  checkoutPosTransaction,
  getPosSettings,
} from "#lib/server/services/pos.service.ts";
import { parseCheckoutPayload } from "#lib/server/validation/cashier-form.ts";
import { parseJson } from "#lib/server/validation/helpers.ts";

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
