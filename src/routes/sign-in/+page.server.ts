import { fail } from "@sveltejs/kit";
import type { Actions } from "./$types";
import { BAppError } from "#lib/server/hono-client.ts";
import { loginAndSetCookies } from "#lib/server/services/auth.service.ts";
import { parseLoginPayload } from "#lib/server/validation/auth-form.ts";

export const actions: Actions = {
  login: async (event) => {
    const payload = parseLoginPayload(await event.request.formData());

    if (!payload) {
      return fail(400, { action: "login" as const, message: "" });
    }

    try {
      await loginAndSetCookies(event, payload);
      return { action: "login" as const };
    } catch (err: unknown) {
      if (err instanceof BAppError) {
        return fail(err.status, {
          action: "login" as const,
          message: err.message,
        });
      }
      throw err;
    }
  },
};
