/**
 * Purpose:
 *   Displays invoices and deviation information.
 *
 * Architecture:
 *   Purchasing component layer. Receives invoice rows via props.
 *
 * Notes:
 *   Deviation highlighting is purely visual and does not implement business rules.
 */
import { DataTable } from "@/src/design-system/patterns/DataTable";
import { EmptyState } from "@/src/design-system/patterns/EmptyState";
import { StatusBadge } from "@/src/design-system/patterns/StatusBadge";

export default function InvoiceTable({ C, fE, invRows }){
  return (
    <>
      <DataTable
        headers={["Rechnung", "Zuordnung", "Betrag / Abweichung"]}
        rows={(invRows || []).slice(0, 120).map((r) => {
        const warn = Math.abs(Number(r.deviation_amount) || 0) > 0.01;
        return [
            <div key={`i1-${r.id}`}>
              <div style={{ fontWeight: 700 }}>{r.invoice_no || "—"}</div>
              <div style={{ fontSize: 10, color: C.t3 }}>{r.invoice_date || "—"} · fällig {r.due_date || "—"}</div>
            </div>,
            <div key={`i2-${r.id}`}>
              <div style={{ fontWeight: 600 }}>{r.purchase_no || "—"} · {r.supplier || "—"}</div>
              <div style={{ display: "flex", gap: 6, justifyContent: "flex-start", flexWrap: "wrap" }}>
                <StatusBadge status={r.payment_status || "offen"} />
                <StatusBadge status={r.match_status || "ok"} />
              </div>
            </div>,
            <div key={`i3-${r.id}`} style={{ textAlign: "right", background: warn ? "rgba(242,92,25,.08)" : "transparent", padding: "2px 4px", borderRadius: 4 }}>
              <div style={{ fontWeight: 700 }}>{fE(Number(r.invoice_amount) || 0)}</div>
              <div style={{ fontSize: 10, color: warn ? C.r8 : C.t3 }}>Abw.: {fE(Number(r.deviation_amount) || 0)}</div>
            </div>,
        ];
      })}
        emptyState={<EmptyState title="Noch keine Rechnungen erfasst." description="Erfasse die erste Rechnung im Bereich Rechnungserfassung." />}
      />
    </>
  );
}
