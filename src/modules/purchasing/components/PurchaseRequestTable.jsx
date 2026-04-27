/**
 * Purpose:
 *   Renders purchase request list including workflow action buttons.
 *
 * Architecture:
 *   Purchasing component layer. Workflow actions are delegated via callbacks.
 *
 * Notes:
 *   No workflow rules are implemented here; this component is strictly presentational.
 */
import { useState } from "react";
import { Button } from "@/src/design-system/components/Button";
import { ConfirmDialog } from "@/src/design-system/patterns/ConfirmDialog";
import { DataTable } from "@/src/design-system/patterns/DataTable";
import { EmptyState } from "@/src/design-system/patterns/EmptyState";
import { FilterBar } from "@/src/design-system/patterns/FilterBar";
import { StatusBadge } from "@/src/design-system/patterns/StatusBadge";

export default function PurchaseRequestTable({
  C, s, IR, Sel, Btn, fE, roleCanEdit, ROLE_LEITUNG,
  reqSearch, setReqSearch, reqStatusFilter, setReqStatusFilter, REQ_STATUS_OPTIONS,
  reqRows, updateReqStatus, createPurchaseFromReq,
}){
  const [confirmReject, setConfirmReject] = useState(null);
  const rows = (reqRows || []).filter((r) => {
    const stOk = reqStatusFilter === "alle" || r.status === reqStatusFilter;
    const q = (reqSearch || "").trim().toLowerCase();
    if (!q) return stOk;
    const hay = [r.req_no, r.project_name, r.title, r.description, r.requester, r.status]
      .map((v) => String(v || "").toLowerCase())
      .join(" ");
    return stOk && hay.includes(q);
  }).slice(0, 200);

  return (
    <>
      <FilterBar left={<div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <IR label="Suche" value={reqSearch} onChange={(v) => setReqSearch(v)} ph="BANF, Projekt, Titel, Antragsteller..." />
        <Sel label="Statusfilter" value={reqStatusFilter} onChange={(v) => setReqStatusFilter(v)} options={["alle", ...REQ_STATUS_OPTIONS]} />
      </div>} />
      <DataTable
        headers={["BANF", "Anforderung", "Betrag / Aktionen"]}
        rows={rows.map((r) => [
          <div key={`r1-${r.id}`}>
            <div style={{ fontWeight: 700 }}>{r.req_no || "—"}</div>
            <div style={{ fontSize: 10, color: C.t3 }}>{r.requester || "—"} · Bedarf bis {r.needed_by || "—"}</div>
          </div>,
          <div key={`r2-${r.id}`}>
            <div style={{ fontWeight: 600 }}>{r.title || "—"}</div>
            <div style={{ fontSize: 10, color: C.t3 }}>{r.project_name || r.project_id || "—"} · {r.description || "—"}</div>
          </div>,
          <div key={`r3-${r.id}`} style={{ textAlign: "right" }}>
            <div style={{ fontWeight: 700 }}>{fE(r.estimated_amount || 0)}</div>
            <StatusBadge status={r.status || "—"} />
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 4, marginTop: 4, flexWrap: "wrap" }}>
              {r.status !== "umgewandelt in Bestellung" && roleCanEdit(s) && <Btn small onClick={() => updateReqStatus(r, "in Prüfung")}>Prüfen</Btn>}
              {s.userRole === ROLE_LEITUNG && r.status !== "umgewandelt in Bestellung" && <Button variant="primary" style={{ height: 24 }} onClick={() => updateReqStatus(r, "freigegeben")}>Freigeben</Button>}
              {s.userRole === ROLE_LEITUNG && r.status !== "umgewandelt in Bestellung" && <Button variant="danger" style={{ height: 24 }} onClick={() => setConfirmReject(r)}>Ablehnen</Button>}
              {r.status === "freigegeben" && roleCanEdit(s) && <Btn small onClick={() => createPurchaseFromReq(r)}>In Einkauf</Btn>}
            </div>
          </div>
        ])}
        emptyState={<EmptyState title="Noch keine Bestellanforderungen vorhanden." description="Erfasse eine neue Anforderung oder importiere bestehende Daten." />}
      />
      <ConfirmDialog
        open={!!confirmReject}
        title="Anforderung ablehnen?"
        message={confirmReject ? `BANF ${confirmReject.req_no || ""} wird auf „abgelehnt“ gesetzt.` : ""}
        danger
        confirmLabel="Ablehnen"
        onCancel={() => setConfirmReject(null)}
        onConfirm={() => {
          if (confirmReject) updateReqStatus(confirmReject, "abgelehnt");
          setConfirmReject(null);
        }}
      />
    </>
  );
}
