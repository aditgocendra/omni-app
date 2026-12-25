import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	B_APP_URL: {
		schema: (value) => value?.trim().replace(/\/+$/, '') ?? ''
	},
	COOKIE_SECURE: {
		schema: (value) => value !== 'false'
	}
});
