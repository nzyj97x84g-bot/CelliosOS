/**
 * Purpose:
 *   Renders the executive dashboard using design-system layouts and patterns.
 *
 * Architecture:
 *   Dashboard module UI layer. Receives precomputed view-model data via props.
 *
 * Notes:
 *   This component intentionally keeps business logic in the host page/service layer.
 */
import { Badge } from "@/src/design-system/components/Badge";
import { Card } from "@/src/design-system/components/Card";
import { ModulePage } from "@/src/design-system/layouts/ModulePage";
import { DashboardGrid } from "@/src/design-system/layouts/DashboardGrid";
import { DataTable } from "@/src/design-system/patterns/DataTable";
import { EmptyState } from "@/src/design-system/patterns/EmptyState";
import { SuccessState } from "@/src/design-system/patterns/SuccessState";
import { WarningState } from "@/src/design-system/patterns/WarningState";

function warningTone(level) {
  if (level === "high") return "danger";
  if (level === "med") return "warning";
  return "info";
}

function recommendationTone(priority) {
  if (priority === "high") return "danger";
  if (priority === "med") return "warning";
  if (priority === "ok") return "success";
  return "info";
}

export default function DashboardPage({
  s,
  fE,
  nb,
  proj,
  rs,
  ar,
  ew,
  ai,
  buyKpis,
  procPurchases,
  invRows,
  projOverview,
  weeklyCashData,
  kpiRows,
  Num,
  CashChart,
  KpiTile,
  setModal,
}) {
  return (
    <ModulePage
      title="Executive Dashboard"
      subtitle="Zentraler Überblick über Liquidität, Runway, Portfolio-Leistung und Frühwarnsignale in Echtzeit."
      actions={
        <>
          <Badge tone="info">Live-Status</Badge>
          <Badge tone="neutral">{s.name}</Badge>
        </>
      }
    >
      {(ew || []).length > 0 ? (
        <DataTable
          title="Frühwarnsystem (laufend)"
          headers={["Priorität", "Hinweis", "Detail"]}
          rows={(ew || []).slice(0, 6).map((w) => [
            <Badge key={`sev-${w.id}`} tone={warningTone(w.sev)}>
              {w.sev === "high" ? "High" : w.sev === "med" ? "Medium" : "Info"}
            </Badge>,
            <div key={`title-${w.id}`} style={{ fontWeight: 600 }}>{w.title}</div>,
            <span key={`detail-${w.id}`} style={{ color: "var(--lp-text2)" }}>{w.detail}</span>,
          ])}
        />
      ) : (
        <SuccessState title="Keine kritischen Frühwarnungen" message="Derzeit liegen keine aktiven Warnungen mit Priorität vor." />
      )}

      <DashboardGrid minColumnWidth={210}>
        <Num label="Cash" value={fE(s.cash)} sub={`Burn ${fE(nb)}/Mo.`} status={nb > s.cash / 6 ? "danger" : "ok"} />
        <Num label="Runway" value={(proj.rw >= s.pm ? `${s.pm}+` : proj.rw) + " Mo."} status={rs} />
        <Num label="MRR" value={fE(s.mrr0)} sub={`+${s.orgG}%`} />
        <Num label="Pipeline" value={fE(s.deals.reduce((a, d) => a + d.val * (d.prob / 100), 0))} sub={`${s.deals.length} Deals`} />
        <Num label="Risiken" value={`${ar.filter((r) => r.sev * r.lik >= 12).length} krit.`} status={ar.some((r) => r.sev * r.lik >= 12) ? "danger" : "ok"} />
      </DashboardGrid>

      <DashboardGrid minColumnWidth={210}>
        <Num label="Einkauf gesamt" value={fE(buyKpis.totalBooked)} sub={`${(procPurchases || []).length} Buchungen`} />
        <Num label="Rechnungen gesamt" value={fE(buyKpis.totalInvoiced)} sub={`${(invRows || []).length} Rechnungen`} />
        <Num label="Offene Rechnungen" value={`${buyKpis.openInvoices}`} sub="nicht bezahlt" status={buyKpis.openInvoices > 0 ? "warn" : "ok"} />
        <Num label="Rechnungsabweichungen" value={`${buyKpis.invoiceDeviationCount}`} sub="Betrag weicht von EK ab" status={buyKpis.invoiceDeviationCount > 0 ? "warn" : "ok"} />
        <Num label="Überfällige Lieferungen" value={`${buyKpis.overdueDeliveries}`} sub="gemäß Liefer-/Abholdatum" status={buyKpis.overdueDeliveries > 0 ? "danger" : "ok"} />
      </DashboardGrid>

      {projOverview ? (
        <DashboardGrid minColumnWidth={260}>
          <Num label="Team-Auslastung (Portfolio)" value={`${projOverview.utilPct}%`} sub="geplante Projektstunden / Gesamtverfügbarkeit" status={projOverview.utilPct > 85 ? "danger" : projOverview.utilPct > 70 ? "warn" : "ok"} />
          <Num label="Projektkosten inkl. Reserve" value={fE(projOverview.totals.totalWithReserve)} sub={`Reserve ${fE(projOverview.totals.contingency)}`} />
          <Num label="Projekt-Erlöse (Worst/Base/Best)" value={fE(projOverview.totals.revenue)} sub={`${fE(projOverview.totals.worst)} / ${fE(projOverview.totals.best)}`} />
          <Num label="Finanzoptionen" value={projOverview.options[0]} sub={`Cash deckt ca. ${projOverview.cashCover} Monate inkl. Projekt-Opex`} status={projOverview.cashCover < 8 ? "warn" : "ok"} />
        </DashboardGrid>
      ) : (
        <WarningState title="Portfolio-Überblick nicht verfügbar" message="Sobald Projektdaten vorliegen, werden Portfolio-Kennzahlen automatisch eingeblendet." />
      )}

      <Card>
        <div style={{ marginBottom: 8, fontWeight: 600 }}>Cash-Entwicklung</div>
        <CashChart data={weeklyCashData} height={228} />
      </Card>

      <Card>
        <div style={{ marginBottom: 8, fontWeight: 600 }}>KPI-Übersicht</div>
        <div className="lp-kpi-grid lp-kpi-grid--dash">
          {kpiRows.map((k) => (
            <KpiTile key={k.id} k={k} showSource onClick={() => setModal({ type: "kpi", id: k.id })} />
          ))}
        </div>
      </Card>

      <DataTable
        title="Top-Empfehlungen"
        headers={["Priorität", "Empfehlung"]}
        rows={(ai || []).slice(0, 3).map((tip, idx) => [
          <Badge key={`tip-b-${idx}`} tone={recommendationTone(tip.p)}>{tip.t}</Badge>,
          <span key={`tip-x-${idx}`} style={{ color: "var(--lp-text2)" }}>{tip.x}</span>,
        ])}
        emptyState={<EmptyState title="Keine Empfehlungen verfügbar" description="Sobald neue Hinweise vorliegen, erscheinen sie hier." />}
      />
    </ModulePage>
  );
}
