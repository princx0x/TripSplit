/**
 * Builds an NPCI-compliant `upi://pay` deep link for a settlement transfer.
 * Returns null if no valid UPI ID (containing `@`) or positive amount is provided.
 */
export function buildUpiPayLink(params: {
  upiId?: string | null;
  payeeName: string;
  amountMinor: number;
  note?: string;
}): string | null {
  const pa = params.upiId?.trim() ?? "";
  if (!pa || !pa.includes("@")) return null;
  if (!Number.isInteger(params.amountMinor) || params.amountMinor <= 0) {
    return null;
  }

  const am = (params.amountMinor / 100).toFixed(2);
  const query = new URLSearchParams({
    pa,
    pn: params.payeeName.trim() || "TripSplit Member",
    am,
    cu: "INR",
  });

  if (params.note && params.note.trim()) {
    query.set("tn", params.note.trim().slice(0, 80));
  }

  return `upi://pay?${query.toString()}`;
}
