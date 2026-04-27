/**
 * Purpose:
 *   Renders purchasing overview KPI cards.
 *
 * Architecture:
 *   Purchasing component layer. Pure presentation using values passed via props.
 *
 * Notes:
 *   No server logic or data fetching is allowed in this file.
 */
export default function PurchasingKpiCards({ Num, fE, s, procPurchases, todayIsoDate }){
  const overdueCount = (procPurchases || []).filter((p) => {
    const status = (p.status || "offen").toLowerCase();
    if (["erhalten", "abgeholt", "storniert"].includes(status)) return false;
    if (!p.delivery_date) return false;
    return String(p.delivery_date) < todayIsoDate();
  }).length;

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 10 }}>
      <Num label="Fixkosten / Monat" value={fE((s.costs || []).reduce((a, c) => a + (c.amt || 0), 0))} sub={`${(s.costs || []).length} Positionen`} />
      <Num label="Einkäufe (gebucht)" value={fE((procPurchases || []).reduce((a, p) => a + (Number(p.amount) || 0), 0))} sub={`${(procPurchases || []).length} Buchungen`} />
      <Num label="Projekte gesamt" value={`${(s.projects || []).length}`} sub="aus Projekte-Reiter" />
      <Num label="Überfällige Lieferungen" value={`${overdueCount}`} sub="Liefer-/Abholdatum überschritten" status={overdueCount > 0 ? "warn" : "ok"} />
    </div>
  );
}
