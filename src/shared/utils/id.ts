/**
 * Purpose:
 *   Shared ID helper utilities for temporary client-side identifiers.
 *
 * Architecture:
 *   Shared utility layer. Safe for UI and non-security-critical domain helpers.
 *
 * Notes:
 *   This ID strategy is not globally unique and should not replace database IDs.
 */

export function gid(): string {
  return Math.random().toString(36).slice(2, 9);
}
