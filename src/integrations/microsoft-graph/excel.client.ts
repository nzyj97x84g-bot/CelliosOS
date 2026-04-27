/**
 * Purpose:
 *   Encapsulates Excel range read/write operations via Microsoft Graph.
 *
 * Architecture:
 *   Integration layer. Called by repositories/services, never directly by UI.
 *
 * Notes:
 *   Worksheet and range values are technical integration details and should be
 *   hidden behind repository interfaces in module code.
 */

import { graphRequest } from "@/src/integrations/microsoft-graph/graph.client";

type ExcelTarget = {
  driveId: string;
  itemId: string;
  worksheet: string;
};

export async function readExcelRange(target: ExcelTarget, range: string) {
  const encodedWorksheet = encodeURIComponent(target.worksheet);
  const encodedRange = encodeURIComponent(range);
  return graphRequest(
    `/drives/${target.driveId}/items/${target.itemId}/workbook/worksheets/${encodedWorksheet}/range(address='${encodedRange}')`
  );
}

export async function writeExcelRange(target: ExcelTarget, range: string, values: unknown[][]) {
  const encodedWorksheet = encodeURIComponent(target.worksheet);
  const encodedRange = encodeURIComponent(range);
  return graphRequest(
    `/drives/${target.driveId}/items/${target.itemId}/workbook/worksheets/${encodedWorksheet}/range(address='${encodedRange}')`,
    { method: "PATCH", body: { values } }
  );
}
