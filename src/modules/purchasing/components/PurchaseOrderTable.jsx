/**
 * Purpose:
 *   Renders purchasing order list with search and status filtering.
 *
 * Architecture:
 *   Purchasing component layer. Receives all state and handlers via props.
 *
 * Notes:
 *   Status updates are delegated to parent callbacks.
 */
import { DataTable } from "@/src/design-system/patterns/DataTable";
import { FilterBar } from "@/src/design-system/patterns/FilterBar";
import { EmptyState } from "@/src/design-system/patterns/EmptyState";
import { StatusBadge } from "@/src/design-system/patterns/StatusBadge";
import { Select } from "@/src/design-system/components/Select";

export default function PurchaseOrderTable({
  C, s, IR, Sel, fE, roleCanEdit,
  procSearch, setProcSearch, procStatusFilter, setProcStatusFilter,
  procPurchases, BUY_STATUS_OPTIONS, updatePurchaseStatus,
}){
  const rows = (procPurchases || []).filter((p) => {
    const okStatus = procStatusFilter === "alle" || (p.status || "offen") === procStatusFilter;
    const q = (procSearch || "").trim().toLowerCase();
    if (!q) return okStatus;
    const pr = (s.projects || []).find((x) => x.id === p.project_id);
    const hay = [p.purchase_no, p.supplier, p.description, p.project_name, pr?.name, p.where_bought, p.notes]
      .map((v) => String(v || "").toLowerCase())
      .join(" ");
    return okStatus && hay.includes(q);
  }).slice(0, 120);

  return (
    <>
      <FilterBar left={<div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <IR label="Suche" value={procSearch} onChange={(v) => setProcSearch(v)} ph="EK-Nr., Lieferant, Projekt, Text..." />
        <Sel label="Statusfilter" value={procStatusFilter} onChange={(v) => setProcStatusFilter(v)} options={["alle", ...BUY_STATUS_OPTIONS]} />
      </div>} />
      <DataTable
        headers={["EK-Nr.", "Beschreibung", "Betrag / Status"]}
        rows={rows.map((p) => {
        const pr = (s.projects || []).find((x) => x.id === p.project_id);
        return [
            <div key={`k1-${p.id || p.purchase_no}`}>
              <div style={{ fontWeight: 700 }}>{p.purchase_no || "—"}</div>
              <div style={{ fontSize: 10, color: C.t3 }}>{p.purchased_at || "—"} · {p.where_bought || "—"}</div>
            </div>,
            <div key={`k2-${p.id || p.purchase_no}`}>
              <div style={{ fontWeight: 600 }}>{p.description || "—"}</div>
              <div style={{ fontSize: 10, color: C.t3 }}>{pr?.name || p.project_id || "—"} · {p.supplier || "—"}</div>
            </div>,
            <div key={`k3-${p.id || p.purchase_no}`} style={{ textAlign: "right" }}>
              <div style={{ fontWeight: 700 }}>{fE(Number(p.amount) || 0)}</div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 6, alignItems: "center", marginTop: 3 }}>
                <StatusBadge status={p.status || "offen"} />
                {roleCanEdit(s) && (
                  <Select value={p.status || "offen"} onChange={(e) => updatePurchaseStatus(p, e.target.value)} style={{ fontSize: 10, padding: "2px 4px", height: 24 }}>
                    {BUY_STATUS_OPTIONS.map((st) => <option key={st} value={st}>{st}</option>)}
                  </Select>
                )}
              </div>
            </div>
          ];
      })}
        emptyState={<EmptyState title="Noch keine Einkäufe gebucht." description="Lege den ersten Einkauf über das Formular an." />}
      />
    </>
  );
}
