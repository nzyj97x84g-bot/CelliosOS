/**
 * Purpose:
 *   Central purchasing constants for statuses, headers and worksheet names.
 *
 * Architecture:
 *   Purchasing domain constants. UI and server can consume these values.
 *
 * Notes:
 *   German labels are kept to preserve current production behavior and UI wording.
 */

export const PURCHASE_ORDER_STATUS_OPTIONS = [
  "offen",
  "bestellt",
  "zur Abholung bereit",
  "abgeholt",
  "teilweise erhalten",
  "erhalten",
  "abweichend erhalten",
  "storniert",
] as const;

export const PURCHASE_REQUEST_STATUS_OPTIONS = [
  "Entwurf",
  "eingereicht",
  "in Prüfung",
  "freigegeben",
  "abgelehnt",
  "umgewandelt in Bestellung",
] as const;

export const PURCHASE_PAYMENT_STATUS_OPTIONS = ["offen", "in Prüfung", "zahlungsbereit", "bezahlt", "gesperrt"] as const;

export const PURCHASING_WORKSHEETS = {
  ORDERS: "Einkauf",
  REQUESTS: "Bestellanforderung",
  SUPPLIERS: "Lieferanten",
  INVOICES: "Rechnungen",
  AUDIT: "Einkauf_Audit",
} as const;
