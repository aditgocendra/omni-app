const numberFormatter = new Intl.NumberFormat("id-ID");

const currencyFormatter = new Intl.NumberFormat("id-ID", {
	style: "currency",
	currency: "IDR",
	maximumFractionDigits: 0,
});

export function formatNumber(value: number): string {
	return numberFormatter.format(value);
}

export function formatCurrency(value: number): string {
	return currencyFormatter.format(value);
}

export function formatSignedNumber(value: number): string {
	if (value === 0) return "0";
	return value > 0 ? `+${numberFormatter.format(value)}` : numberFormatter.format(value);
}

function parseDateValue(value: string | Date): Date {
	if (value instanceof Date) return value;
	const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
	if (dateOnlyMatch) {
		const year = Number(dateOnlyMatch[1]);
		const month = Number(dateOnlyMatch[2]) - 1;
		const day = Number(dateOnlyMatch[3]);
		return new Date(year, month, day);
	}
	return new Date(value);
}

/** Converts an ISO date (or Date) into the `YYYY-MM-DD` value used by date inputs. */
export function toDateInputValue(value: Date | string = new Date()): string {
	const date = parseDateValue(value);
	if (Number.isNaN(date.getTime())) return "";
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	return `${year}-${month}-${day}`;
}

/** Formats an ISO date into `DD/MM/YYYY` for display across inventory pages. */
export function formatDateDisplay(value: string | Date): string {
	const date = parseDateValue(value);
	if (Number.isNaN(date.getTime())) return "-";
	const day = String(date.getDate()).padStart(2, "0");
	const month = String(date.getMonth() + 1).padStart(2, "0");
	return `${day}/${month}/${date.getFullYear()}`;
}

/** Formats an ISO timestamp into `DD/MM/YYYY HH:mm`. */
export function formatDateTimeDisplay(value: string | Date): string {
	const date = parseDateValue(value);
	if (Number.isNaN(date.getTime())) return "-";
	const hours = String(date.getHours()).padStart(2, "0");
	const minutes = String(date.getMinutes()).padStart(2, "0");
	return `${formatDateDisplay(date)} ${hours}:${minutes}`;
}
