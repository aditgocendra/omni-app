import { fail } from "@sveltejs/kit";
import type { Actions } from "./$types";
import { BAppError } from "#lib/server/hono-client.ts";
import {
  loginAndSetCookies,
  registerSuperAdmin,
} from "#lib/server/services/auth.service.ts";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[a-zA-Z0-9_]+$/;

export const actions: Actions = {
  register: async (event) => {
    const fd = await event.request.formData();
    const fullName = String(fd.get("fullName") ?? "").trim();
    const username = String(fd.get("username") ?? "").trim();
    const email = String(fd.get("email") ?? "").trim();
    const phone = String(fd.get("phone") ?? "").trim();
    const password = String(fd.get("password") ?? "");

    if (
      !fullName ||
      !username ||
      !email ||
      !phone ||
      !password ||
      username.length < 3 ||
      !USERNAME_PATTERN.test(username) ||
      !EMAIL_PATTERN.test(email) ||
      password.length < 8
    ) {
      return fail(400, { action: "register" as const, message: "" });
    }

    try {
      await registerSuperAdmin(event, {
        fullName,
        username,
        email,
        phone,
        password,
      });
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
      await loginAndSetCookies(event, { email, password });
      return { action: "register" as const, autoLoggedIn: true };
    } catch (err: unknown) {
      if (err instanceof BAppError) {
        return { action: "register" as const, autoLoggedIn: false };
      }
      throw err;
    }
  },
};
