/**
 * Purpose:
 *   Shared Microsoft Graph integration types.
 *
 * Architecture:
 *   Integration layer type definitions, reusable by graph and excel clients.
 *
 * Notes:
 *   Keep transport-level types here, not domain-specific purchasing types.
 */

export type GraphRequestOptions = {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
};
