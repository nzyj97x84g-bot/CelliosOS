/**
 * Purpose:
 *   Renders supplier master list with search filtering.
 *
 * Architecture:
 *   Purchasing component layer. Pure UI component.
 *
 * Notes:
 *   Keeps supplier table rendering separate from form and page orchestration.
 */
import { DataTable } from "@/src/design-system/patterns/DataTable";
import { EmptyState } from "@/src/design-system/patterns/EmptyState";
import { StatusBadge } from "@/src/design-system/patterns/StatusBadge";

export default function SupplierTable({ C, IR, supplierRows, supplierSearch, setSupplierSearch }){
  const rows = (supplierRows || []).filter((sr) => {
    const q = (supplierSearch || "").trim().toLowerCase();
    if (!q) return true;
    const hay = [sr.supplier_no, sr.name, sr.contact, sr.email, sr.phone, sr.status, sr.payment_terms]
      .map((v) => String(v || "").toLowerCase())
      .join(" ");
    return hay.includes(q);
  });

  return (
    <>
      <IR label="Suche" value={supplierSearch} onChange={(v) => setSupplierSearch(v)} ph="Name, Kontakt, E-Mail, Status..." />
      <DataTable
        headers={["Lieferant", "Stammdaten", "Kontakt"]}
        rows={rows.map((sr) => [
          <div key={`s1-${sr.id}`}>
            <div style={{ fontWeight: 700 }}>{sr.supplier_no || "—"}</div>
            <StatusBadge status={sr.status || "—"} />
          </div>,
          <div key={`s2-${sr.id}`}>
            <div style={{ fontWeight: 600 }}>{sr.name || "—"}</div>
            <div style={{ fontSize: 10, color: C.t3 }}>{sr.contact || "—"} · {sr.email || "—"}</div>
          </div>,
          <div key={`s3-${sr.id}`} style={{ textAlign: "right" }}>
            <div>{sr.phone || "—"}</div>
            <div style={{ fontSize: 10, color: C.t3 }}>{sr.payment_terms || "—"}</div>
          </div>,
        ])}
        emptyState={<EmptyState title="Noch keine Lieferanten im Stamm." description="Lege den ersten Lieferanten über das Formular an." />}
      />
    </>
  );
}
