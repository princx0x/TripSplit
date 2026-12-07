export * from "./types";
export * from "./split";
export * from "./settle";
export * from "./explain";
export * from "./upi";

export function formatCurrency(
  amountMinor: number,
  currency = "INR"
): string {
  const major = amountMinor / 100;
  const locale = currency === "INR" ? "en-IN" : "en-US";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      maximumFractionDigits: amountMinor % 100 === 0 ? 0 : 2,
    }).format(major);
  } catch {
    return `${currency} ${major.toFixed(2)}`;
  }
}
