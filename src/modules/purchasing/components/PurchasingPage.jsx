/**
 * Purpose:
 *   Renders the purchasing tab UI including overview, requests, orders, suppliers and receipt/invoice flows.
 *
 * Architecture:
 *   Purchasing UI component layer. Receives all state/actions via props from host page.
 *
 * Notes:
 *   This extraction keeps behavior unchanged while reducing `app/page.jsx` size.
 */
import InvoiceTable from "@/src/modules/purchasing/components/InvoiceTable";
import PurchaseOrderTable from "@/src/modules/purchasing/components/PurchaseOrderTable";
import PurchaseRequestTable from "@/src/modules/purchasing/components/PurchaseRequestTable";
import PurchasingAuditTimeline from "@/src/modules/purchasing/components/PurchasingAuditTimeline";
import PurchasingKpiCards from "@/src/modules/purchasing/components/PurchasingKpiCards";
import SupplierTable from "@/src/modules/purchasing/components/SupplierTable";
import { Alert } from "@/src/design-system/components/Alert";
import { Button } from "@/src/design-system/components/Button";
import { ModulePage } from "@/src/design-system/layouts/ModulePage";
import { Tabs } from "@/src/design-system/components/Tabs";
import { LoadingState } from "@/src/design-system/patterns/LoadingState";
import { EmptyState, SectionHeader, StatusBadge } from "@/src/design-system/patterns";

export default function PurchasingPage(props){
  const {
    SH, Btn, Card, Num, IR, Sel, Badge,
    C, s, roleCanEdit, ROLE_LEITUNG, fE, todayIsoDate,
    BUY_TABS, BUY_STATUS_OPTIONS, REQ_STATUS_OPTIONS, PURCHASE_PAYMENT_STATUS_OPTIONS,
    buySubTab, setBuySubTab, loadProcurement, exportProcurementData, exportBusy,
    procErr, procMsg, reqErr, reqMsg, supplierErr, supplierMsg, invErr, invMsg, procAuditErr,
    procLoading, reqLoading, supplierLoading, invLoading, procAuditLoading,
    procPurchases, procAuditRows,
    procForm, setProcForm, procBusy, createPurchase, procSearch, setProcSearch, procStatusFilter, setProcStatusFilter, updatePurchaseStatus,
    reqForm, setReqForm, reqBusy, createRequisition, reqSearch, setReqSearch, reqStatusFilter, setReqStatusFilter, reqRows, updateReqStatus, createPurchaseFromReq,
    supplierForm, setSupplierForm, supplierBusy, createSupplier, supplierSearch, setSupplierSearch, supplierRows,
    receiptPurchaseNo, setReceiptPurchaseNo, receiptStatus, setReceiptStatus, applyReceiptStatus,
    invForm, setInvForm, invBusy, createInvoice, invRows,
  }=props;

  return <ModulePage
    title="Einkauf"
    actions={<div style={{display:"flex",gap:6}}><Button onClick={loadProcurement}>Neu laden</Button><Button variant="primary" onClick={exportProcurementData}>{exportBusy?"Export...":"Export CSV"}</Button></div>}
    subNavigation={<Tabs items={BUY_TABS.map((t)=>({id:t.id,label:t.l}))} value={buySubTab} onChange={setBuySubTab} />}
  >
    {procErr&&<Alert tone="danger">{procErr}</Alert>}
    {procMsg&&<Alert tone="info">{procMsg}</Alert>}
    {reqErr&&<Alert tone="danger">{reqErr}</Alert>}
    {reqMsg&&<Alert tone="info">{reqMsg}</Alert>}
    {supplierErr&&<Alert tone="danger">{supplierErr}</Alert>}
    {supplierMsg&&<Alert tone="info">{supplierMsg}</Alert>}
    {invErr&&<Alert tone="danger">{invErr}</Alert>}
    {invMsg&&<Alert tone="info">{invMsg}</Alert>}
    {procAuditErr&&<Alert tone="danger">{procAuditErr}</Alert>}
    {procLoading&&<LoadingState label="Lade Einkaufsdaten..." />}
    {reqLoading&&<LoadingState label="Lade Bestellanforderungen..." />}
    {supplierLoading&&<LoadingState label="Lade Lieferanten..." />}
    {invLoading&&<LoadingState label="Lade Rechnungen..." />}
    {procAuditLoading&&<LoadingState label="Lade Audit-Protokoll..." />}

    {buySubTab==="overview"&&<>
      <Card>
        <SectionHeader title="Einkaufsüberblick" description="Kernkennzahlen zu Kosten, Buchungen, Projekten und Lieferstatus." />
        <PurchasingKpiCards Num={Num} fE={fE} s={s} procPurchases={procPurchases} todayIsoDate={todayIsoDate}/>
      </Card>
      <Card>
        <SectionHeader title="Statusverteilung" description="Aggregierte Anzahl und Volumen je Einkaufsstatus." />
        {BUY_STATUS_OPTIONS.map(st=>{const sum=(procPurchases||[]).filter(p=>(p.status||"offen")===st).reduce((a,p)=>a+(Number(p.amount)||0),0);const cnt=(procPurchases||[]).filter(p=>(p.status||"offen")===st).length;return <div key={st} style={{display:"grid",gridTemplateColumns:"1.4fr .6fr .8fr",gap:8,padding:"6px 0",borderBottom:`0.5px solid ${C.b}`,fontSize:11}}><StatusBadge status={st}/><span style={{textAlign:"right",color:C.t2}}>{cnt}x</span><strong style={{textAlign:"right"}}>{fE(sum)}</strong></div>;})}
      </Card>
      <Card>
        <SectionHeader title="Projektüberblick: gebuchte Einkäufe" description="Budget- und Einkaufsstand je Projekt." />
        {(s.projects||[]).map(pr=>{const sum=(procPurchases||[]).filter(p=>p.project_id===pr.id).reduce((a,p)=>a+(Number(p.amount)||0),0);return <div key={pr.id} style={{display:"grid",gridTemplateColumns:"1.6fr .9fr .9fr",gap:8,padding:"6px 0",borderBottom:`0.5px solid ${C.b}`,fontSize:11}}><div><div style={{fontWeight:600}}>{pr.name||"Projekt"}</div><div style={{fontSize:10,color:C.t3}}>{pr.category||"—"} · {pr.status||"—"}</div></div><div style={{textAlign:"right"}}>{fE(sum)}</div><div style={{textAlign:"right",color:C.t2}}>Budget {fE(Number(pr.budget)||0)}</div></div>;})}
        {(s.projects||[]).length===0&&<EmptyState title="Keine Projekte vorhanden" description="Lege zuerst ein Projekt an, um Einkaufsbuchungen zuordnen zu können." />}
      </Card>
      <Card>
        <SectionHeader title="Audit-Protokoll" description="Letzte Änderungen mit Feldbezug, Wertänderung und Benutzer." />
        <PurchasingAuditTimeline C={C} procAuditRows={procAuditRows}/>
      </Card>
    </>}

    {buySubTab==="orders"&&<>
      <Card><SectionHeader title="Neuen Einkauf buchen" description="Erfasse Bestellung, Projektbezug und Lieferstatus in einem Schritt." /><div className="lp-edit-grid"><div style={{display:"flex",alignItems:"center",gap:6,marginBottom:5,fontSize:11}}><label style={{minWidth:100,color:C.t2,flexShrink:0}}>Projekt</label><select value={procForm.project_id} onChange={e=>setProcForm(p=>({...p,project_id:e.target.value}))} style={{flex:1,padding:"3px 6px",fontSize:11,borderRadius:5,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}><option value="">— wählen —</option>{(s.projects||[]).map(p=><option key={p.id} value={p.id}>{p.name||p.id}</option>)}</select></div><div style={{display:"flex",alignItems:"center",gap:6,marginBottom:5,fontSize:11}}><label style={{minWidth:100,color:C.t2,flexShrink:0}}>Lieferant</label><select value={procForm.supplier} onChange={e=>setProcForm(p=>({...p,supplier:e.target.value}))} style={{flex:1,padding:"3px 6px",fontSize:11,borderRadius:5,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}><option value="">— wählen —</option>{(supplierRows||[]).filter(sr=>(sr.status||"aktiv").toLowerCase()!=="gesperrt").map(sr=><option key={sr.id} value={sr.name}>{sr.name}</option>)}</select></div><IR label="Beschreibung" value={procForm.description} onChange={v=>setProcForm(p=>({...p,description:v}))}/><IR label="Wo gekauft" value={procForm.where_bought} onChange={v=>setProcForm(p=>({...p,where_bought:v}))}/><IR label="Betrag (EUR)" type="number" value={procForm.amount} onChange={v=>setProcForm(p=>({...p,amount:v}))}/><IR label="Kaufdatum" type="date" value={procForm.purchased_at} onChange={v=>setProcForm(p=>({...p,purchased_at:v}))}/><Sel label="Status" value={procForm.status} onChange={v=>setProcForm(p=>({...p,status:v}))} options={BUY_STATUS_OPTIONS}/><IR label="Liefer-/Abholdatum" type="date" value={procForm.delivery_date} onChange={v=>setProcForm(p=>({...p,delivery_date:v}))}/><IR label="Bestätigt von" value={procForm.confirmed_by} onChange={v=>setProcForm(p=>({...p,confirmed_by:v}))}/><IR label="Notiz" value={procForm.notes} onChange={v=>setProcForm(p=>({...p,notes:v}))}/></div><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:8}}>{!roleCanEdit(s)?<Alert tone="warning">Keine Bearbeitungsrechte für neue Einkaufsbuchungen.</Alert>:<span />}<div>{roleCanEdit(s)?<Btn color="primary" onClick={createPurchase}>{procBusy?"Speichert...":"Einkauf anlegen (nächste EK-Nr.)"}</Btn>:<Badge color="amber">Read-only</Badge>}</div></div></Card>
      <Card><SectionHeader title="Letzte Einkäufe" description="Suche, Filter und Statuspflege für bestehende Bestellungen." /><PurchaseOrderTable C={C} s={s} IR={IR} Sel={Sel} fE={fE} roleCanEdit={roleCanEdit} procSearch={procSearch} setProcSearch={setProcSearch} procStatusFilter={procStatusFilter} setProcStatusFilter={setProcStatusFilter} procPurchases={procPurchases} BUY_STATUS_OPTIONS={BUY_STATUS_OPTIONS} updatePurchaseStatus={updatePurchaseStatus}/></Card>
    </>}

    {buySubTab==="req"&&<>
      <Card><SectionHeader title="Neue Bestellanforderung" description="BANF mit Projekt, Betrag und Fälligkeit erfassen." /><div className="lp-edit-grid"><div style={{display:"flex",alignItems:"center",gap:6,marginBottom:5,fontSize:11}}><label style={{minWidth:100,color:C.t2,flexShrink:0}}>Projekt</label><select value={reqForm.project_id} onChange={e=>setReqForm(p=>({...p,project_id:e.target.value}))} style={{flex:1,padding:"3px 6px",fontSize:11,borderRadius:5,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}><option value="">— wählen —</option>{(s.projects||[]).map(p=><option key={p.id} value={p.id}>{p.name||p.id}</option>)}</select></div><IR label="Titel" value={reqForm.title} onChange={v=>setReqForm(p=>({...p,title:v}))}/><IR label="Beschreibung" value={reqForm.description} onChange={v=>setReqForm(p=>({...p,description:v}))}/><IR label="Betrag (EUR)" type="number" value={reqForm.estimated_amount} onChange={v=>setReqForm(p=>({...p,estimated_amount:v}))}/><IR label="Bedarf bis" type="date" value={reqForm.needed_by} onChange={v=>setReqForm(p=>({...p,needed_by:v}))}/></div><div style={{display:"flex",justifyContent:"flex-end",gap:6,marginTop:8}}><Btn onClick={()=>createRequisition("Entwurf")}>{reqBusy?"Speichert...":"Als Entwurf"}</Btn><Btn color="primary" onClick={()=>createRequisition("eingereicht")}>{reqBusy?"Speichert...":"Einreichen"}</Btn></div></Card>
      <Card><SectionHeader title="Bestellanforderungen" description="Workflow von Entwurf über Freigabe bis Umwandlung in Bestellung." /><PurchaseRequestTable C={C} s={s} IR={IR} Sel={Sel} Btn={Btn} fE={fE} roleCanEdit={roleCanEdit} ROLE_LEITUNG={ROLE_LEITUNG} reqSearch={reqSearch} setReqSearch={setReqSearch} reqStatusFilter={reqStatusFilter} setReqStatusFilter={setReqStatusFilter} REQ_STATUS_OPTIONS={REQ_STATUS_OPTIONS} reqRows={reqRows} updateReqStatus={updateReqStatus} createPurchaseFromReq={createPurchaseFromReq}/></Card>
    </>}

    {buySubTab==="suppliers"&&<>
      <Card><SectionHeader title="Lieferant anlegen" description="Stammdaten, Kontakt und Zahlungsbedingungen erfassen." /><div className="lp-edit-grid"><IR label="Name" value={supplierForm.name} onChange={v=>setSupplierForm(p=>({...p,name:v}))}/><Sel label="Status" value={supplierForm.status} onChange={v=>setSupplierForm(p=>({...p,status:v}))} options={["aktiv","inaktiv","gesperrt"]}/><IR label="Kontakt" value={supplierForm.contact} onChange={v=>setSupplierForm(p=>({...p,contact:v}))}/><IR label="E-Mail" value={supplierForm.email} onChange={v=>setSupplierForm(p=>({...p,email:v}))}/><IR label="Telefon" value={supplierForm.phone} onChange={v=>setSupplierForm(p=>({...p,phone:v}))}/><IR label="Zahlungsziel" value={supplierForm.payment_terms} onChange={v=>setSupplierForm(p=>({...p,payment_terms:v}))}/><IR label="Notiz" value={supplierForm.notes} onChange={v=>setSupplierForm(p=>({...p,notes:v}))}/></div><div style={{display:"flex",justifyContent:"flex-end",marginTop:8}}><Btn color="primary" onClick={createSupplier}>{supplierBusy?"Speichert...":"Lieferant anlegen"}</Btn></div></Card>
      <Card><SectionHeader title="Lieferantenstamm" description="Durchsuchbare Übersicht aller Lieferanten mit Status und Kontaktdaten." /><SupplierTable C={C} IR={IR} supplierRows={supplierRows} supplierSearch={supplierSearch} setSupplierSearch={setSupplierSearch}/></Card>
    </>}

    {buySubTab==="receipt"&&<>
      <Card><SectionHeader title="Wareneingang / Leistungserfassung" description="Statusfortschritt für vorhandene Bestellungen dokumentieren." /><div className="lp-edit-grid"><div style={{display:"flex",alignItems:"center",gap:6,marginBottom:5,fontSize:11}}><label style={{minWidth:100,color:C.t2,flexShrink:0}}>Einkauf (EK)</label><select value={receiptPurchaseNo} onChange={e=>setReceiptPurchaseNo(e.target.value)} style={{flex:1,padding:"3px 6px",fontSize:11,borderRadius:5,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}><option value="">— wählen —</option>{(procPurchases||[]).map(p=><option key={p.id} value={p.purchase_no}>{p.purchase_no} · {p.description||"—"}</option>)}</select></div><Sel label="Neuer Status" value={receiptStatus} onChange={v=>setReceiptStatus(v)} options={BUY_STATUS_OPTIONS}/></div><div style={{display:"flex",justifyContent:"flex-end",marginTop:8}}><Btn color="primary" onClick={applyReceiptStatus}>Status übernehmen</Btn></div></Card>
      <Card><SectionHeader title="Rechnung erfassen und zuordnen" description="Rechnungsdaten inkl. Zahlungsstatus mit Bestellung verknüpfen." /><div className="lp-edit-grid"><div style={{display:"flex",alignItems:"center",gap:6,marginBottom:5,fontSize:11}}><label style={{minWidth:100,color:C.t2,flexShrink:0}}>Einkauf (EK)</label><select value={invForm.purchase_no} onChange={e=>setInvForm(p=>({...p,purchase_no:e.target.value}))} style={{flex:1,padding:"3px 6px",fontSize:11,borderRadius:5,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}><option value="">— wählen —</option>{(procPurchases||[]).map(p=><option key={p.id} value={p.purchase_no}>{p.purchase_no} · {fE(Number(p.amount)||0)}</option>)}</select></div><IR label="Rechnungsbetrag" type="number" value={invForm.invoice_amount} onChange={v=>setInvForm(p=>({...p,invoice_amount:v}))}/><IR label="Rechnungsdatum" type="date" value={invForm.invoice_date} onChange={v=>setInvForm(p=>({...p,invoice_date:v}))}/><IR label="Fällig am" type="date" value={invForm.due_date} onChange={v=>setInvForm(p=>({...p,due_date:v}))}/><Sel label="Zahlstatus" value={invForm.payment_status} onChange={v=>setInvForm(p=>({...p,payment_status:v}))} options={[...PURCHASE_PAYMENT_STATUS_OPTIONS]}/><IR label="Notiz" value={invForm.notes} onChange={v=>setInvForm(p=>({...p,notes:v}))}/></div><div style={{display:"flex",justifyContent:"flex-end",marginTop:8}}><Btn color="primary" onClick={createInvoice}>{invBusy?"Speichert...":"Rechnung speichern"}</Btn></div></Card>
      <Card><SectionHeader title="Rechnungen & Abweichungen" description="Rechnungsstatus, Match-Qualität und Abweichungen im Überblick." /><InvoiceTable C={C} fE={fE} invRows={invRows}/></Card>
    </>}
  </ModulePage>;
}
