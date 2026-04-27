import { NextResponse } from "next/server";
import { writeExcelRange } from "@/src/integrations/microsoft-graph/excel.client";

export const runtime = "nodejs";

export async function POST(req) {
  try {
    const payload = await req.json();
    const driveId = payload?.driveId || process.env.GRAPH_EXCEL_DRIVE_ID;
    const itemId = payload?.itemId || process.env.GRAPH_EXCEL_ITEM_ID;
    const worksheet = payload?.worksheet || process.env.GRAPH_EXCEL_WORKSHEET || "Sheet1";
    const range = payload?.range;
    const values = payload?.values;

    if (!driveId || !itemId) {
      return NextResponse.json(
        { error: "driveId und itemId fehlen (Body oder ENV GRAPH_EXCEL_DRIVE_ID/GRAPH_EXCEL_ITEM_ID)." },
        { status: 400 }
      );
    }
    if (!range) {
      return NextResponse.json({ error: "range fehlt, z. B. 'B2:C3'." }, { status: 400 });
    }
    if (!Array.isArray(values)) {
      return NextResponse.json({ error: "values muss ein 2D-Array sein, z. B. [[\"X\",123]]." }, { status: 400 });
    }

    const result = await writeExcelRange({ driveId, itemId, worksheet }, range, values);

    return NextResponse.json({
      ok: true,
      worksheet,
      range,
      updatedAddress: result?.address || null,
      values: result?.values || values,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message || "Unbekannter Fehler" }, { status: 500 });
  }
}
