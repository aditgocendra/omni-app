import { fail } from "@sveltejs/kit";
import type { Actions } from "./$types";
import { BAppError } from "#lib/server/hono-client.ts";
import {
  loginAndSetCookies,
  registerSuperAdmin,
} from "#lib/server/services/auth.service.ts";
import { parseRegisterPayload } from "#lib/server/validation/auth-form.ts";

export const actions: Actions = {
  register: async (event) => {
    const payload = parseRegisterPayload(await event.request.formData());

    if (!payload) {
      return fail(400, { action: "register" as const, message: "" });
    }

    try {
      await registerSuperAdmin(event, payload);
    } catch (err: unknown) {
      if (err instanceof BAppError) {
        return fail(err.status, {
          action: "register" as const,
          message: err.message,
        });
      }
      throw err;
    }

    try {
      await loginAndSetCookies(event, {
        email: payload.email,
        password: payload.password,
      });
      return { action: "register" as const, autoLoggedIn: true };
    } catch (err: unknown) {
      if (err instanceof BAppError) {
        return { action: "register" as const, autoLoggedIn: false };
      }
      throw err;
    }
  },
};
