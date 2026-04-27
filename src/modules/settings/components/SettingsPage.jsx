/**
 * Purpose:
 *   Renders admin and settings surfaces with standardized design-system layouts.
 *
 * Architecture:
 *   Settings module UI layer. Business logic remains in the host page.
 *
 * Notes:
 *   This is a UI refactor only; no permission or role logic is changed.
 */
import { useMemo, useState } from "react";
import { Alert } from "@/src/design-system/components/Alert";
import { Badge } from "@/src/design-system/components/Badge";
import { Card } from "@/src/design-system/components/Card";
import { ModulePage } from "@/src/design-system/layouts/ModulePage";
import { SettingsLayout } from "@/src/design-system/layouts/SettingsLayout";
import { DataTable } from "@/src/design-system/patterns/DataTable";
import { EmptyState } from "@/src/design-system/patterns/EmptyState";
import { LoadingState } from "@/src/design-system/patterns/LoadingState";
import { MetricCard } from "@/src/design-system/patterns/MetricCard";
import { SectionHeader } from "@/src/design-system/patterns/SectionHeader";
import { StatusBadge } from "@/src/design-system/patterns/StatusBadge";

export default function SettingsPage(props) {
  const {
    s, session, C, IR, SR, SH, Btn, BadgeLegacy, Tog,
    ROLE_MITARBEITEND, ROLE_LEITUNG, TABS, mS,
    up, fmt, INIT, setS,
    mergedDemoPerms, DEFAULT_DEMO_PERMS,
    loadAdminUsers, adminErr, adminLoading, adminUsers, adminBusyUser,
    changeAdminRole, appRoleFromDb, normalizedPerms, adminPermUserId, setAdminPermUserId,
    adminPermDraft, setAdminPermDraft, saveAdminPerms,
    inviteEmail, setInviteEmail, inviteName, setInviteName, inviteRole, setInviteRole,
    sendInvite, inviteBusy, inviteMsg,
    loadDirectory, directoryErr, directoryLoading, directoryRows,
    dirForm, setDirForm, DEPARTMENT_OPTIONS, saveDirectoryRow, dirBusy,
    deleteDirectoryRow, addDirectoryPersonToTeam, memberKey,
    loadSt,
  } = props;

  const [section, setSection] = useState("general");
  const sections = useMemo(() => {
    const list = [{ id: "general", label: "Allgemein" }, { id: "model", label: "Planungsmodell" }, { id: "data", label: "Datenverwaltung" }];
    if (s.userRole === ROLE_LEITUNG) {
      list.splice(1, 0, { id: "demo", label: "Demo-Rolle" });
      list.splice(2, 0, { id: "admin", label: "Benutzer & Rollen" });
      list.splice(3, 0, { id: "directory", label: "Mitarbeiter-Stammdaten" });
    }
    return list;
  }, [ROLE_LEITUNG, s.userRole]);

  return (
    <ModulePage
      title="Einstellungen"
      subtitle="Konfiguration von Rollen, Rechten, Stammdaten und Modellparametern."
      actions={<Badge tone={s.userRole === ROLE_LEITUNG ? "info" : "neutral"}>{s.userRole || ROLE_MITARBEITEND}</Badge>}
    >
      <SettingsLayout
        sections={sections.map((x) => ({ ...x, active: section === x.id, onClick: () => setSection(x.id) }))}
        content={(
          <div style={{ display: "grid", gap: 12 }}>
            {section === "general" && (
              <Card>
                <SectionHeader title="Allgemein" description="Basisdaten zur Instanz und aktuellem Nutzerkontext." />
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 8, marginBottom: 10 }}>
                  <MetricCard title="Aktuelle Rolle" value={s.userRole || ROLE_MITARBEITEND} status={s.userRole === ROLE_LEITUNG ? "Aktiv" : "OK"} />
                  <MetricCard title="Sichtbare Module (Demo)" value={Object.entries(mergedDemoPerms(s)).filter(([k, v]) => v && !["editData", "wiMode"].includes(k)).length} trend="aktive Reiter" />
                  <MetricCard title="Modellhorizont" value={`${s.pm} Mo.`} trend={`${s.sy} / ${mS(s.sm, 0)}`} />
                </div>
                <IR label="Firmenname" value={s.name} onChange={(v) => up((x) => { x.name = v; })} />
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <div style={{ fontSize: 11, color: C.t2 }}>Angemeldeter User<div style={{ fontSize: 12, color: C.t, fontWeight: 600, marginTop: 2 }}>{session?.user?.email || "—"}</div></div>
                  <div style={{ fontSize: 11, color: C.t2 }}>Rolle aus Supabase<div style={{ fontSize: 12, color: C.t, fontWeight: 600, marginTop: 2 }}>{s.userRole || ROLE_MITARBEITEND}</div></div>
                </div>
              </Card>
            )}

            {section === "demo" && s.userRole === ROLE_LEITUNG && (
              <Card>
                <SH>Demo-Rolle — sichtbare Reiter & Rechte</SH>
                <div style={{ fontSize: 11, color: C.t2, marginBottom: 8 }}>Optionales Demo-Profil fuer Praesentationen. Nur Admin kann diese Vorgaben anpassen.</div>
                {TABS.filter((t) => t.id !== "set").map((t) => {
                  const dp = mergedDemoPerms(s);
                  return (
                    <div key={t.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
                      <span style={{ fontSize: 11 }}>{t.l}</span>
                      <Tog on={!!dp[t.id]} set={(v) => up((x) => { x.demoPerms = { ...DEFAULT_DEMO_PERMS, ...x.demoPerms, [t.id]: v }; })} />
                    </div>
                  );
                })}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
                  <span style={{ fontSize: 11 }}>Daten bearbeiten (Projekte, Formulare ...)</span>
                  <Tog on={!!mergedDemoPerms(s).editData} set={(v) => up((x) => { x.demoPerms = { ...DEFAULT_DEMO_PERMS, ...x.demoPerms, editData: v }; })} />
                </div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <span style={{ fontSize: 11 }}>Was-waere-wenn (Button oben)</span>
                  <Tog on={!!mergedDemoPerms(s).wiMode} set={(v) => up((x) => { x.demoPerms = { ...DEFAULT_DEMO_PERMS, ...x.demoPerms, wiMode: v }; })} />
                </div>
              </Card>
            )}

            {section === "admin" && s.userRole === ROLE_LEITUNG && (
              <>
                <Card>
                  <SectionHeader title="Admin-Panel — Benutzer & Rollen" description="Einladungen, Rollenvergabe und individuelle Rechte zentral verwalten." actions={<Btn small onClick={loadAdminUsers}>Neu laden</Btn>} />
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 8, marginBottom: 10 }}>
                    <MetricCard title="Benutzer gesamt" value={adminUsers.length} trend="in Benutzerverwaltung" />
                    <MetricCard title="Admins" value={adminUsers.filter((u) => appRoleFromDb(u.role) === ROLE_LEITUNG).length} status="Aktiv" />
                    <MetricCard title="Mitarbeitende" value={adminUsers.filter((u) => appRoleFromDb(u.role) !== ROLE_LEITUNG).length} />
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "2fr 1.2fr 1.2fr auto", gap: 6 }}>
                    <input type="email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="Neue Mitarbeiter-E-Mail" style={{ padding: "6px 8px", fontSize: 11, borderRadius: 6, border: `0.5px solid ${C.b}`, background: C.bg, color: C.t }} />
                    <input value={inviteName} onChange={(e) => setInviteName(e.target.value)} placeholder="Name (optional)" style={{ padding: "6px 8px", fontSize: 11, borderRadius: 6, border: `0.5px solid ${C.b}`, background: C.bg, color: C.t }} />
                    <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value)} style={{ padding: "6px 8px", fontSize: 11, borderRadius: 6, border: `0.5px solid ${C.b}`, background: C.bg, color: C.t }}>
                      <option value={ROLE_MITARBEITEND}>{ROLE_MITARBEITEND}</option>
                      <option value={ROLE_LEITUNG}>{ROLE_LEITUNG}</option>
                    </select>
                    <Btn small color="primary" onClick={sendInvite}>{inviteBusy ? "Sende..." : "Einladen"}</Btn>
                  </div>
                </Card>

                {inviteMsg ? <Alert tone={inviteMsg.includes("fehlgeschlagen") ? "danger" : "success"}>{inviteMsg}</Alert> : null}
                {adminErr ? <Alert tone="danger">{adminErr}</Alert> : null}
                {adminLoading ? <LoadingState label="Lade Benutzer..." /> : null}
                {!adminLoading && adminUsers.length === 0 ? <EmptyState title="Keine Profile gefunden" description="Nutzer werden beim ersten Login automatisch angelegt." /> : null}
                {!adminLoading && adminUsers.length > 0 ? (
                  <DataTable
                    headers={["Benutzer", "Rolle", "Aktionen"]}
                    rows={adminUsers.map((u) => {
                      const roleLabel = appRoleFromDb(u.role);
                      const isSelf = session?.user?.id === u.user_id;
                      const busy = adminBusyUser === u.user_id;
                      const perms = normalizedPerms(u.permissions, roleLabel);
                      return [
                        <div key={`u1-${u.user_id}`} style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 11, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{u.display_name || u.email || u.user_id}</div>
                          <div style={{ fontSize: 10, color: C.t3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{u.email || u.user_id}</div>
                          <div style={{ fontSize: 9, color: C.t3, marginTop: 2 }}>Tabs: {Object.entries(perms).filter(([k, v]) => v && ["dash", "kpi", "cash", "sales", "cap", "proj", "fund", "risk", "ai", "survey", "onedrive"].includes(k)).map(([k]) => k).join(", ") || "—"}</div>
                          <div style={{ marginTop: 4 }}><StatusBadge status={roleLabel} /></div>
                        </div>,
                        <select key={`u2-${u.user_id}`} value={roleLabel} disabled={busy} onChange={(e) => changeAdminRole(u.user_id, e.target.value)} style={{ padding: "3px 6px", fontSize: 11, borderRadius: 6, border: `0.5px solid ${C.b}`, background: C.bg, color: C.t }}>
                          <option value={ROLE_MITARBEITEND}>{ROLE_MITARBEITEND}</option>
                          <option value={ROLE_LEITUNG}>{ROLE_LEITUNG}</option>
                        </select>,
                        <div key={`u3-${u.user_id}`} style={{ display: "flex", gap: 4, alignItems: "center" }}>
                          <Btn small onClick={() => { setAdminPermUserId(u.user_id); setAdminPermDraft(normalizedPerms(u.permissions, roleLabel)); }}>Rechte</Btn>
                          {isSelf ? <BadgeLegacy color="blue">Du</BadgeLegacy> : <span style={{ fontSize: 10, color: C.t3 }}>{busy ? "speichert..." : " "}</span>}
                        </div>,
                      ];
                    })}
                  />
                ) : null}

                {adminPermUserId ? (
                  <Card>
                    <SectionHeader title="Individuelle Rechte" description="Module und Sonderrechte pro Benutzer feinjustieren." actions={<div style={{ display: "flex", gap: 4 }}><Btn small onClick={() => setAdminPermUserId("")}>Schliessen</Btn><Btn small color="primary" onClick={saveAdminPerms}>Speichern</Btn></div>} />
                    <div style={{ fontSize: 10, color: C.t3, marginBottom: 8 }}>Aktiviere pro Benutzer Module und Sonderrechte.</div>
                    {TABS.filter((t) => t.id !== "set").map((t) => (
                      <div key={t.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
                        <span style={{ fontSize: 11 }}>{t.l}</span>
                        <Tog on={!!adminPermDraft[t.id]} set={(v) => setAdminPermDraft((p) => ({ ...p, [t.id]: v }))} />
                      </div>
                    ))}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
                      <span style={{ fontSize: 11 }}>Daten bearbeiten</span>
                      <Tog on={!!adminPermDraft.editData} set={(v) => setAdminPermDraft((p) => ({ ...p, editData: v }))} />
                    </div>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <span style={{ fontSize: 11 }}>Was-waere-wenn nutzen</span>
                      <Tog on={!!adminPermDraft.wiMode} set={(v) => setAdminPermDraft((p) => ({ ...p, wiMode: v }))} />
                    </div>
                  </Card>
                ) : null}
              </>
            )}

            {section === "directory" && s.userRole === ROLE_LEITUNG && (
              <>
                <Card>
                  <SectionHeader title="Mitarbeiter-Stammdaten (Datenbank)" description="Mitarbeitende zentral pflegen und optional ins Team übernehmen." actions={<Btn small onClick={loadDirectory}>Neu laden</Btn>} />
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 8, marginBottom: 10 }}>
                    <MetricCard title="Einträge gesamt" value={directoryRows.length} />
                    <MetricCard title="Im Team verknüpft" value={directoryRows.filter((row) => (s.team || []).some((t) => ((t.email || "").trim().toLowerCase() === String(row.email || "").trim().toLowerCase()) || ((memberKey(t) || "").trim().toLowerCase() === (row.full_name || "").trim().toLowerCase()))).length} />
                    <MetricCard title="Durchschnitt Std./Woche" value={directoryRows.length ? Math.round(directoryRows.reduce((a, row) => a + (Number(row.weekly_hours) || 40), 0) / directoryRows.length) : 0} />
                  </div>
                  <div style={{ fontSize: 11, color: C.t2, marginBottom: 8 }}>Lege hier Mitarbeitende zentral an. Mit „Als Teammitglied“ uebernimmst du sie in den Mitarbeitende-Reiter.</div>
                  <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1.4fr 1fr 1fr 0.8fr 0.8fr auto", gap: 6 }}>
                    <input value={dirForm.full_name} onChange={(e) => setDirForm((p) => ({ ...p, full_name: e.target.value }))} placeholder="Name" style={{ padding: "6px 8px", fontSize: 11, borderRadius: 6, border: `0.5px solid ${C.b}`, background: C.bg, color: C.t }} />
                    <input type="email" value={dirForm.email} onChange={(e) => setDirForm((p) => ({ ...p, email: e.target.value }))} placeholder="E-Mail" style={{ padding: "6px 8px", fontSize: 11, borderRadius: 6, border: `0.5px solid ${C.b}`, background: C.bg, color: C.t }} />
                    <input value={dirForm.job_title} onChange={(e) => setDirForm((p) => ({ ...p, job_title: e.target.value }))} placeholder="Rolle" style={{ padding: "6px 8px", fontSize: 11, borderRadius: 6, border: `0.5px solid ${C.b}`, background: C.bg, color: C.t }} />
                    <select value={dirForm.department} onChange={(e) => setDirForm((p) => ({ ...p, department: e.target.value }))} style={{ padding: "6px 8px", fontSize: 11, borderRadius: 6, border: `0.5px solid ${C.b}`, background: C.bg, color: C.t }}>
                      {DEPARTMENT_OPTIONS.map((dep) => <option key={dep} value={dep}>{dep}</option>)}
                    </select>
                    <div style={{ display: "flex", alignItems: "center", border: `0.5px solid ${C.b}`, borderRadius: 6, background: C.bg, padding: "0 6px" }}>
                      <input type="number" min={1} value={dirForm.weekly_hours} onChange={(e) => setDirForm((p) => ({ ...p, weekly_hours: +e.target.value || 40 }))} placeholder="40" style={{ border: 0, outline: "none", background: "transparent", color: C.t, fontSize: 11, padding: "6px 0", width: "100%" }} />
                      <span style={{ fontSize: 10, color: C.t3, whiteSpace: "nowrap" }}>Std./Woche</span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", border: `0.5px solid ${C.b}`, borderRadius: 6, background: C.bg, padding: "0 6px" }}>
                      <input type="number" min={0} value={dirForm.monthly_cost} onChange={(e) => setDirForm((p) => ({ ...p, monthly_cost: +e.target.value || 0 }))} placeholder="5000" style={{ border: 0, outline: "none", background: "transparent", color: C.t, fontSize: 11, padding: "6px 0", width: "100%" }} />
                      <span style={{ fontSize: 10, color: C.t3, whiteSpace: "nowrap" }}>EUR/Monat</span>
                    </div>
                    <Btn small color="primary" onClick={saveDirectoryRow}>{dirBusy ? "Speichere..." : dirForm.id ? "Update" : "Anlegen"}</Btn>
                  </div>
                </Card>
                {directoryErr ? <Alert tone="danger">{directoryErr}</Alert> : null}
                {directoryLoading ? <LoadingState label="Lade Stammdaten..." /> : null}
                {!directoryLoading && directoryRows.length === 0 ? <EmptyState title="Noch keine Eintraege vorhanden" description="Erfasse den ersten Mitarbeitenden in der Liste." /> : null}
                {!directoryLoading && directoryRows.length > 0 ? (
                  <DataTable
                    headers={["Mitarbeitende", "Rolle / Abteilung", "Details", "Aktionen", "Team"]}
                    rows={directoryRows.map((row) => {
                      const inTeam = (s.team || []).some((t) => ((t.email || "").trim().toLowerCase() === String(row.email || "").trim().toLowerCase()) || ((memberKey(t) || "").trim().toLowerCase() === (row.full_name || "").trim().toLowerCase()));
                      return [
                        <div key={`d1-${row.id}`} style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 11, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{row.full_name || "—"}</div>
                          <div style={{ fontSize: 10, color: C.t3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{row.email || "—"}</div>
                        </div>,
                        <div key={`d2-${row.id}`} style={{ fontSize: 10, color: C.t3 }}>{row.job_title || "Mitarbeiter"} / {row.department || "Team"}</div>,
                        <div key={`d3-${row.id}`} style={{ fontSize: 10, color: C.t3 }}>{row.weekly_hours || 40}h / {fmt(row.monthly_cost || 0)} EUR</div>,
                        <div key={`d4-${row.id}`} style={{ display: "flex", gap: 4 }}>
                          <Btn small onClick={() => setDirForm({ id: row.id, full_name: row.full_name || "", email: row.email || "", job_title: row.job_title || "", department: row.department || DEPARTMENT_OPTIONS[1], weekly_hours: row.weekly_hours || 40, monthly_cost: row.monthly_cost || 0, active: !!row.active })}>Bearbeiten</Btn>
                          <Btn small color="danger" onClick={() => deleteDirectoryRow(row)}>{dirBusy ? "..." : "Loeschen"}</Btn>
                        </div>,
                        <div key={`d5-${row.id}`} style={{ display: "flex", gap: 4, justifyContent: "flex-end" }}>
                          {inTeam ? <BadgeLegacy color="green">Im Team</BadgeLegacy> : <Btn small color="primary" onClick={() => addDirectoryPersonToTeam(row)}>Als Teammitglied</Btn>}
                        </div>,
                      ];
                    })}
                  />
                ) : null}
              </>
            )}

            {section === "model" && (
              <Card>
                <SH>Planungsmodell</SH>
                <SR label="Planungshorizont" value={s.pm} min={6} max={48} step={1} onChange={(v) => up((x) => { x.pm = v; })} suffix=" Mo." />
                <SR label="Startjahr" value={s.sy} min={2024} max={2030} step={1} onChange={(v) => up((x) => { x.sy = v; })} />
                <SR label="Startmonat" value={s.sm} min={0} max={11} step={1} onChange={(v) => up((x) => { x.sm = v; })} format={(v) => mS(v, 0)} />
                <SR label="MRR" value={s.mrr0} min={0} max={1e5} step={500} onChange={(v) => up((x) => { x.mrr0 = v; })} format={fmt} suffix=" EUR" />
                <SR label="Startkapital" value={s.cash} min={1e4} max={5e6} step={1e4} onChange={(v) => up((x) => { x.cash = v; })} format={fmt} suffix=" EUR" />
                <SR label="Org. Wachstum" value={s.orgG} min={0} max={25} step={0.5} onChange={(v) => up((x) => { x.orgG = v; })} suffix="%" />
                <SR label="Churn" value={s.churn} min={0} max={15} step={0.5} onChange={(v) => up((x) => { x.churn = v; })} suffix="%" />
                <IR label="Warnung ab # Projekten" value={s.overloadWarnProjects ?? 3} type="number" onChange={(v) => up((x) => { x.overloadWarnProjects = Math.max(1, v || 1); if ((x.overloadDangerProjects ?? 4) <= x.overloadWarnProjects) x.overloadDangerProjects = x.overloadWarnProjects + 1; })} />
                <IR label="Kritisch ab # Projekten" value={s.overloadDangerProjects ?? 4} type="number" onChange={(v) => up((x) => { x.overloadDangerProjects = Math.max((x.overloadWarnProjects ?? 3) + 1, v || ((x.overloadWarnProjects ?? 3) + 1)); })} />
              </Card>
            )}

            {section === "data" && (
              <Card>
                {s.saves?.length > 0 ? (
                  <DataTable
                    title="Gespeicherte Staende"
                    headers={["Name", "Datum", "Aktionen"]}
                    rows={s.saves.map((sv) => [
                      <span key={`sv1-${sv.id}`} style={{ fontWeight: 500 }}>{sv.name}</span>,
                      <span key={`sv2-${sv.id}`} style={{ color: C.t3 }}>{sv.date}</span>,
                      <div key={`sv3-${sv.id}`} style={{ display: "flex", gap: 6 }}>
                        <Btn small onClick={() => loadSt(sv)}>Laden</Btn>
                        <Btn small color="danger" onClick={() => up((x) => { x.saves = (x.saves || []).filter((v) => v.id !== sv.id); })}>x</Btn>
                      </div>,
                    ])}
                  />
                ) : <EmptyState title="Keine gespeicherten Staende" description="Erstelle zuerst einen Speicherstand im Header-Menue." />}
                <div style={{ marginTop: 10 }}>
                  <SH>Daten</SH>
                  <Btn color="danger" onClick={async () => {
                    if (window.confirm("Reset?")) {
                      const next = { ...INIT, userRole: s.userRole || ROLE_MITARBEITEND, currentUser: s.currentUser || ((session?.user?.email || "").split("@")[0] || "Nutzer") };
                      setS(next);
                      try { await window.storage.set("lp-v5", JSON.stringify(next)); } catch (e) {}
                    }
                  }}>Alles zuruecksetzen</Btn>
                </div>
              </Card>
            )}
          </div>
        )}
      />
    </ModulePage>
  );
}
