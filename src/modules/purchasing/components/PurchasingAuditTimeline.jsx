/**
 * Purpose:
 *   Displays recent purchasing audit entries in a compact timeline.
 *
 * Architecture:
 *   Purchasing component layer. Pure UI, receives mapped audit rows from parent.
 *
 * Notes:
 *   Keeps audit visualization isolated from page-level layout concerns.
 */
export default function PurchasingAuditTimeline({ C, procAuditRows }){
  return (
    <div style={{ display: "grid", gap: 8 }}>
      {(procAuditRows || []).slice(0, 30).map((a) => (
        <div
          key={a.id}
          style={{ display: "grid", gridTemplateColumns: "1.2fr .8fr 1.2fr 1fr", gap: 8, padding: "8px 0", borderBottom: `0.5px solid ${C.b}`, fontSize: 11 }}
        >
          <div>
            <div style={{ fontWeight: 700 }}>{a.action || "—"}</div>
            <div style={{ fontSize: 10, color: C.t3 }}>{a.at ? new Date(a.at).toLocaleString("de-DE") : "—"}</div>
          </div>
          <div style={{ fontSize: 10, color: C.t2 }}>{a.purchase_no || "—"}</div>
          <div style={{ fontSize: 10, color: C.t2 }}>
            {a.field || "—"}: {String(a.old_value || "").slice(0, 24)}
            {String(a.old_value || "").length > 24 ? "…" : ""} → {String(a.new_value || "").slice(0, 24)}
            {String(a.new_value || "").length > 24 ? "…" : ""}
          </div>
          <div style={{ textAlign: "right", color: C.t3 }}>{a.by || "—"}</div>
        </div>
      ))}
      {(procAuditRows || []).length === 0 && <div style={{ fontSize: 11, color: C.t2 }}>Noch keine protokollierten Änderungen vorhanden.</div>}
    </div>
  );
}
