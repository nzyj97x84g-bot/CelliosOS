/**
 * Purpose:
 *   Central Microsoft Graph client used by server-side integrations.
 *
 * Architecture:
 *   Integration layer. This file must only be imported from server code.
 *
 * Notes:
 *   Uses app credentials from server environment variables.
 */

import type { GraphRequestOptions } from "@/src/integrations/microsoft-graph/graph.types";

const GRAPH_BASE_URL = "https://graph.microsoft.com/v1.0";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env var: ${name}`);
  return value;
}

export async function getGraphAccessToken(): Promise<string> {
  const tenantId = requiredEnv("AZURE_TENANT_ID");
  const clientId = requiredEnv("AZURE_CLIENT_ID");
  const clientSecret = requiredEnv("AZURE_CLIENT_SECRET");
  const tokenUrl = `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`;
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    scope: "https://graph.microsoft.com/.default",
    grant_type: "client_credentials",
  });

  const res = await fetch(tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
  });
  const json = await res.json();
  if (!res.ok || !json?.access_token) {
    throw new Error(`Graph token request failed: ${json?.error_description || json?.error || res.status}`);
  }
  return json.access_token as string;
}

export async function graphRequest(path: string, { method = "GET", body }: GraphRequestOptions = {}) {
  const token = await getGraphAccessToken();
  const res = await fetch(`${GRAPH_BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : {};
  if (!res.ok) {
    throw new Error(`Graph request failed (${res.status}): ${json?.error?.message || text || "unknown error"}`);
  }
  return json;
}
