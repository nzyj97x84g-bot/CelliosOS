import { NextResponse } from "next/server";
import { readExcelRange } from "@/src/integrations/microsoft-graph/excel.client";

export const runtime = "nodejs";

export async function POST(req) {
  try {
    const payload = await req.json();
    const driveId = payload?.driveId || process.env.GRAPH_EXCEL_DRIVE_ID;
    const itemId = payload?.itemId || process.env.GRAPH_EXCEL_ITEM_ID;
    const worksheet = payload?.worksheet || process.env.GRAPH_EXCEL_WORKSHEET || "Sheet1";
    const range = payload?.range || "A1:C10";

    if (!driveId || !itemId) {
      return NextResponse.json(
        { error: "driveId und itemId fehlen (Body oder ENV GRAPH_EXCEL_DRIVE_ID/GRAPH_EXCEL_ITEM_ID)." },
        { status: 400 }
      );
    }

    const result = await readExcelRange({ driveId, itemId, worksheet }, range);

    return NextResponse.json({
      worksheet,
      range,
      address: result?.address || null,
      values: result?.values || [],
      text: result?.text || [],
    });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Unbekannter Fehler" }, { status: 500 });
  }
}
