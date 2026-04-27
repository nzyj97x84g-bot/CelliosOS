/**
 * Purpose:
 *   Defines GDPR export contracts and a composable export builder.
 *
 * Architecture:
 *   Core privacy layer. Export orchestration without persistence coupling.
 *
 * Notes:
 *   Data fetchers are injected to keep this module testable and storage-agnostic.
 */
import type { DataSubjectRequest, GdprExportPayload } from "@/src/core/privacy/privacy.types";

export type GdprExportFetcher = (subjectId: string) => Promise<Record<string, unknown[]>>;

export async function buildGdprExport(
  request: DataSubjectRequest,
  fetcher: GdprExportFetcher
): Promise<GdprExportPayload> {
  if (request.type !== "export") {
    throw new Error(`Invalid request type for export: ${request.type}`);
  }
  const records = await fetcher(request.subjectId);
  return {
    subjectId: request.subjectId,
    generatedAt: new Date().toISOString(),
    records,
  };
}

