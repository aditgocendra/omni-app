import { fail } from "@sveltejs/kit";
import type { Actions } from "./$types";
import { BAppError } from "#lib/server/hono-client.ts";
import { loginAndSetCookies } from "#lib/server/services/auth.service.ts";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const actions: Actions = {
  login: async (event) => {
    const fd = await event.request.formData();
    const email = String(fd.get("email") ?? "").trim();
    const password = String(fd.get("password") ?? "");

    if (!email || !password || !EMAIL_PATTERN.test(email)) {
      return fail(400, { action: "login" as const, message: "" });
    }

    try {
      await loginAndSetCookies(event, { email, password });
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
