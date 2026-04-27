"use client";

import { Fragment, useState, useMemo, useCallback, useEffect, useRef } from "react";
import { supabaseBrowser as supabase } from "@/src/integrations/supabase/supabase.browser";
import { gid } from "@/src/shared/utils/id";
import { formatIcsUtc, nowIsoTimestamp, todayIsoDate, toDatetimeLocalValue } from "@/src/shared/utils/date";
import { buildCsv, downloadCsv } from "@/src/shared/utils/csv";
import { formatCompactEuro, formatCompactNumber, monthLabel, monthShort } from "@/src/shared/utils/format";
import { can } from "@/src/core/permissions/can";
import { PERMISSIONS } from "@/src/core/permissions/permissions";
import { PURCHASING_AUDIT_HEADERS, PURCHASING_AUDIT_WORKSHEET } from "@/src/core/audit/audit.constants";
import {
  PURCHASE_ORDER_STATUS_OPTIONS,
  PURCHASE_PAYMENT_STATUS_OPTIONS,
  PURCHASE_REQUEST_STATUS_OPTIONS,
} from "@/src/modules/purchasing/domain/purchasing.constants";
import { assertValidPurchaseRequestTransition } from "@/src/modules/purchasing/domain/purchaseRequest.workflow";
import { purchasingExcelRepository } from "@/src/modules/purchasing/server/purchasingExcel.repository";
import { purchasingService } from "@/src/modules/purchasing/server/purchasing.service";
import DashboardPage from "@/src/modules/dashboard/components/DashboardPage";
import PurchasingPage from "@/src/modules/purchasing/components/PurchasingPage";
import SettingsPage from "@/src/modules/settings/components/SettingsPage";
import { ModulePage } from "@/src/design-system/layouts/ModulePage";
import { EmptyState, LoadingState, MetricCard, SectionHeader, StatusBadge } from "@/src/design-system/patterns";

/* ── utils ── */
function escapeIcsText(v){return String(v||"").replace(/\\/g,"\\\\").replace(/;/g,"\\;").replace(/,/g,"\\,").replace(/\r?\n/g,"\\n");}
function downloadIcsFile({title,description,location,start,end,attendees=[]}){
  const uid=`${gid()}@launchpad-local`;
  const lines=[
    "BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Launchpad//DE","CALSCALE:GREGORIAN","METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${formatIcsUtc(new Date())}`,
    `DTSTART:${formatIcsUtc(start)}`,
    `DTEND:${formatIcsUtc(end)}`,
    `SUMMARY:${escapeIcsText(title)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    location?`LOCATION:${escapeIcsText(location)}`:"",
    ...attendees.filter(a=>a.email).map(a=>`ATTENDEE;CN=${escapeIcsText(a.name)};RSVP=TRUE:mailto:${a.email}`),
    "END:VEVENT","END:VCALENDAR",
  ].filter(Boolean);
  const blob=new Blob([lines.join("\r\n")],{type:"text/calendar;charset=utf-8"});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");
  a.href=url;
  a.download=`${(title||"termin").replace(/[^\w\-]+/g,"_").slice(0,72)}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
function defaultPmKit(){return{charter:{goal:"",scopeIn:"",scopeOut:"",successKpis:"",sponsor:""},deliverables:[],raci:[],issues:[],changeRequests:[],meetings:[],lessons:"",commsCadence:""};}
function mergePmKit(pr){return{...defaultPmKit(),...(pr?.pmKit||{})};}
function teamAttendees(s,teamIds){return(teamIds||[]).map(id=>{const tm=(s.team||[]).find(t=>t.id===id);return tm?{name:memberKey(tm),email:(tm.email||"").trim()}:null;}).filter(x=>x&&x.email);}
const fmt=formatCompactNumber;
const fE=formatCompactEuro;
const mL=monthLabel;
const mS=monthShort;
function clampW(w){return Math.min(4,Math.max(1,Number(w)||1));}
function memberKey(m){return m?.name||m?.role||"";}
function syncNodeDone(n){
  const subs=(n?.subtasks||[]).map(syncNodeDone);
  const done=subs.length>0?subs.every(x=>x.done):!!n?.done;
  return {...n,subtasks:subs,done};
}
function syncTree(nodes=[]){return (nodes||[]).map(syncNodeDone);}
function taskStatusFromTree(nodes=[],fallback="Geplant"){
  const s=syncTree(nodes);
  if(s.length===0) return fallback;
  const all=s.every(x=>x.done);
  const any=s.some(x=>x.done);
  return all?"Done":(any?"In Arbeit":"Geplant");
}
function workNodeObj(n,fallbackOwner=""){
  const subs=syncTree((n?.subtasks||[]).map(x=>workNodeObj(x,n?.owner||fallbackOwner)));
  const done=subs.length>0?subs.every(s=>s.done):!!n?.done;
  return {id:n?.id||gid(),text:n?.text||"",done,owner:n?.owner||fallbackOwner,required:n?.required!==false,s:Number.isFinite(n?.s)?n.s:0,e:Number.isFinite(n?.e)?n.e:0,sWeek:clampW(n?.sWeek),eWeek:clampW(n?.eWeek),subtasks:subs};
}
function newWorkNode(base={}){
  return {id:gid(),text:base.text||"Neue Unteraufgabe",done:false,owner:base.owner||"",required:base.required!==false,s:Number.isFinite(base.s)?base.s:0,e:Number.isFinite(base.e)?base.e:0,sWeek:clampW(base.sWeek??1),eWeek:clampW(base.eWeek??4),subtasks:[]};
}
function workdayLoadSum(m){const d=m?.workdays;return Array.isArray(d)?d.reduce((a,v)=>a+Math.max(0,Math.min(1,Number(v)||0)),0):5;}
function activeWorkdays(m){return workdayLoadSum(m);}
function effectiveWeeklyHours(m){return (m?.hw||40)*(workdayLoadSum(m)/5);}
function gateCheckObj(c){
  const subs=syncTree((c?.subtasks||[]).map(s=>workNodeObj(s,c?.owner||"")));
  const done=subs.length>0?subs.every(s=>s.done):!!c?.done;
  return {id:c?.id||gid(),text:c?.text||"",done,subtasks:subs,taskId:c?.taskId||"",owner:c?.owner||"",required:c?.required!==false,s:Number.isFinite(c?.s)?c.s:0,e:Number.isFinite(c?.e)?c.e:0,sWeek:clampW(c?.sWeek),eWeek:clampW(c?.eWeek)};
}
function gateObj(g,start=0){return {id:g?.id||gid(),name:g?.name||"Gate",mo:Number.isFinite(g?.mo)?g.mo:start,week:clampW(g?.week??4),checklist:Array.isArray(g?.checklist)?g.checklist.map(gateCheckObj):[]};}
function taskObj(t,fallbackOwner=""){
  const subs=syncTree((t?.subtasks||[]).map(s=>workNodeObj(s,t?.owner||fallbackOwner)));
  const done=subs.length>0?subs.every(s=>s.done):t?.status==="Done";
  const hasProgress=subs.some(s=>s.done);
  const status=done?"Done":(hasProgress?"In Arbeit":(t?.status||"Geplant"));
  return {...t,owner:t?.owner||fallbackOwner,subtasks:subs,status,sWeek:clampW(t?.sWeek),eWeek:clampW(t?.eWeek),gateMode:t?.gateMode==="optional"?"optional":"required",priority:Number.isFinite(t?.priority)?t.priority:3};
}
function gateChecklistForProject(g,tasks=[],allGates=[]){
  const gg=gateObj(g);
  const tNorm=(tasks||[]).map(t=>taskObj(t));
  const gates=(allGates||[]).map(x=>gateObj(x)).sort((a,b)=>(a.mo-b.mo)||((a.week||4)-(b.week||4)));
  const firstEligibleGate=(t)=>{
    return gates.find(gx=>(t.e??0)<gx.mo||((t.e??0)===gx.mo&&clampW(t.eWeek)<=gx.week));
  };
  const auto=tNorm
    .filter(t=>{
      if(gates.length===0) return false;
      const fg=firstEligibleGate(t);
      return fg&&fg.id===gg.id;
    })
    .map(t=>({id:`task-${t.id}`,taskId:t.id,text:t.name||"Aufgabe",owner:t.owner||"",required:t.gateMode!=="optional",done:t.status==="Done",subtasks:t.subtasks||[],s:t.s??0,e:t.e??0,sWeek:clampW(t.sWeek),eWeek:clampW(t.eWeek)}));
  const manual=(gg.checklist||[]).filter(c=>!c.taskId).map(gateCheckObj);
  return [...auto,...manual];
}
function gateProgress(g,tasks=[],allGates=[]){
  const c=gateChecklistForProject(g,tasks,allGates);
  const req=c.filter(x=>x.required!==false);
  if(req.length===0) return 100;
  return Math.round((req.filter(x=>x.done).length/req.length)*100);
}
function firstOpenGateMonth(pr){
  const gates=(pr?.milestones||[]).map(g=>gateObj(g,pr?.start||0)).sort((a,b)=>(a.mo||0)-(b.mo||0));
  const open=gates.find(g=>gateProgress(g,pr?.tasks||[],pr?.milestones||[])<100);
  return open?{mo:open.mo,week:open.week}:null;
}
function projComplexityLabel(v){return v==="expert"?"Experte":v==="advanced"?"Erweitert":"Einfach";}
function projComplexityRank(v){return v==="expert"?3:v==="advanced"?2:1;}
function dclone(v){return JSON.parse(JSON.stringify(v));}
function wk(m,w){return (Number(m)||0)*4+(clampW(w)-1);}
function taskStartW(t){return wk(t?.s||0,t?.sWeek||1);}
function taskEndW(t){return wk(t?.e||0,t?.eWeek||4);}
function projectDelta(pr){
  const b=pr?.baseline?.snapshot;
  if(!b) return null;
  const cTasks=(pr?.tasks||[]);const bTasks=(b?.tasks||[]);
  const cProc=cTasks.reduce((a,t)=>a+((t.proc||[]).reduce((p,x)=>p+(x.cost||0),0)),0);
  const bProc=bTasks.reduce((a,t)=>a+((t.proc||[]).reduce((p,x)=>p+(x.cost||0),0)),0);
  const cHours=cTasks.reduce((a,t)=>a+(t.h||0),0);
  const bHours=bTasks.reduce((a,t)=>a+(t.h||0),0);
  return {budget:(pr?.budget||0)-(b?.budget||0),proc:cProc-bProc,hours:cHours-bHours,start:(pr?.start||0)-(b?.start||0),end:(pr?.end||0)-(b?.end||0),tasks:cTasks.length-bTasks.length};
}
function criticalPathAnalysis(pr){
  const ts=(pr?.tasks||[]).map(t=>taskObj(t));
  if(ts.length===0) return {path:[],durationW:0};
  const byId=Object.fromEntries(ts.map(t=>[t.id,t]));
  const preds={};const succ={};ts.forEach(t=>{preds[t.id]=[];succ[t.id]=[];});
  ts.forEach(t=>(t.deps||[]).forEach(d=>{if(byId[d]){preds[t.id].push(d);succ[d].push(t.id);}}));
  const indeg={};ts.forEach(t=>{indeg[t.id]=preds[t.id].length;});
  const q=ts.filter(t=>indeg[t.id]===0).map(t=>t.id);const order=[];
  while(q.length){const id=q.shift();order.push(id);(succ[id]||[]).forEach(n=>{indeg[n]-=1;if(indeg[n]===0)q.push(n);});}
  const startScore={};const prev={};ts.forEach(t=>{startScore[t.id]=taskStartW(t);prev[t.id]=null;});
  order.forEach(id=>{const base=startScore[id]+Math.max(1,taskEndW(byId[id])-taskStartW(byId[id]));(succ[id]||[]).forEach(n=>{if(base>startScore[n]){startScore[n]=base;prev[n]=id;}});});
  let endId=ts[0].id;ts.forEach(t=>{if(startScore[t.id]>startScore[endId])endId=t.id;});
  const path=[];let cur=endId;while(cur){path.unshift(byId[cur]);cur=prev[cur];}
  return {path,durationW:Math.max(0,startScore[endId]-taskStartW(path[0]||{s:0,sWeek:1}))};
}
function delayImpact(pr,taskId,delayW=2){
  const ts=(pr?.tasks||[]).map(t=>taskObj(t));const byId=Object.fromEntries(ts.map(t=>[t.id,t]));
  const succ={};ts.forEach(t=>{succ[t.id]=[];});ts.forEach(t=>(t.deps||[]).forEach(d=>{if(byId[d])succ[d].push(t.id);}));
  const affected=new Set([taskId]);const stack=[taskId];while(stack.length){const id=stack.pop();(succ[id]||[]).forEach(n=>{if(!affected.has(n)){affected.add(n);stack.push(n);}});}
  const gates=(pr?.milestones||[]).map(g=>gateObj(g,pr?.start||0));
  return gates.map(g=>{const gw=wk(g.mo,g.week);const risk=[...affected].some(id=>{const t=byId[id];if(!t) return false;return (taskEndW(t)+Math.max(0,delayW))>gw;});return {gate:g,risk};}).filter(x=>x.risk);
}
function portfolioConflicts(s){
  const ownerUse={};const vendorUse={};const stationUse={};
  (s?.projects||[]).forEach(pr=>(pr.tasks||[]).forEach(t=>{
    const k=t.owner||"";if(k){ownerUse[k]=(ownerUse[k]||0)+1;}
    const v=t.vendor||"";if(v){vendorUse[v]=(vendorUse[v]||0)+1;}
    const st=t.station||"";if(st){stationUse[st]=(stationUse[st]||0)+1;}
  }));
  return {
    owners:Object.entries(ownerUse).filter(([,n])=>n>3).map(([k,n])=>`${k} (${n})`),
    vendors:Object.entries(vendorUse).filter(([,n])=>n>4).map(([k,n])=>`${k} (${n})`),
    stations:Object.entries(stationUse).filter(([,n])=>n>2).map(([k,n])=>`${k} (${n})`),
  };
}
function earlyWarningEngine(s,proj){
  if(!s||!proj?.months?.length) return [];
  const sig=[];
  const months=proj.months||[];
  const last=months[months.length-1]||months[0];
  const first=months[0]||last;
  const netSeries=months.map(m=>m.net||0);
  const avgNet=netSeries.reduce((a,v)=>a+v,0)/Math.max(1,netSeries.length);
  const minCash=Math.min(...months.map(m=>m.cash||0));
  const maxDraw=Math.max(0,(first.cash||0)-minCash);
  const negRun=(()=>{let cur=0,best=0;for(const v of netSeries){if(v<0){cur++;best=Math.max(best,cur);}else cur=0;}return best;})();
  if((proj.rw||0)<=9) sig.push({id:"runway",sev:"high",area:"Cash",title:"Runway kritisch",detail:`${proj.rw} Monate bis Cash <= 0`});
  else if((proj.rw||0)<=14) sig.push({id:"runway-mid",sev:"med",area:"Cash",title:"Runway im Warnbereich",detail:`${proj.rw} Monate, Gegenmaßnahmen vorbereiten`});
  if(avgNet<0&&negRun>=3) sig.push({id:"burn-trend",sev:"high",area:"Cash",title:"Negativer Nettotrend",detail:`Ø Netto ${fE(Math.round(avgNet))}, ${negRun} Monate in Folge negativ`});
  if(maxDraw>0.25*Math.max(1,(s.cash||1))) sig.push({id:"drawdown",sev:"med",area:"Cash",title:"Erhöhter Drawdown",detail:`${fE(Math.round(maxDraw))} Cash-Rückgang im Horizont`});

  const cap=capacitySignals(s);
  cap.immediate.forEach(x=>sig.push({id:`cap-${x.role}`,sev:"high",area:"Kapazität",title:`Überlastung ${x.role}`,detail:`${x.util}% Auslastung, +${Math.max(1,x.extraFte)} FTE Bedarf`}));
  cap.soon.forEach(x=>sig.push({id:`cap-soon-${x.role}`,sev:"med",area:"Kapazität",title:`Kapazität eng: ${x.role}`,detail:`${x.util}% in den nächsten 3 Monaten`}));

  (s.projects||[]).forEach(pr=>{
    const st=projectStats(pr,s);
    if(st.dependencyIssues.length>0) sig.push({id:`dep-${pr.id}`,sev:st.dependencyIssues.length>2?"high":"med",area:"Projekt",title:`Abhängigkeiten kritisch: ${pr.name}`,detail:st.dependencyIssues.slice(0,2).join(" · ")});
    if(st.budgetRisk) sig.push({id:`budget-${pr.id}`,sev:"high",area:"Projekt",title:`Budget-Risiko: ${pr.name}`,detail:`Einkauf ${fE(st.procCost)} > Budget ${fE(st.budget)}`});
    const gates=(pr.milestones||[]);
    const lowGate=gates.length?Math.round(gates.reduce((a,g)=>a+gateProgress(g,pr.tasks,pr.milestones),0)/gates.length):100;
    if(lowGate<60) sig.push({id:`gate-${pr.id}`,sev:"med",area:"Gate",title:`Gate-Reife niedrig: ${pr.name}`,detail:`Ø Gate-Fortschritt ${lowGate}%`});
  });

  const fund=(s.rounds||[]).filter(r=>r.status!=="Done");
  const weighted=fund.reduce((a,r)=>a+((r.amt||0)*((r.prob||0)/100)),0);
  if(fund.length>0&&weighted<(s.costs||[]).reduce((a,c)=>a+(c.amt||0),0)*6) sig.push({id:"funding-gap",sev:"med",area:"Funding",title:"Funding-Puffer begrenzt",detail:`Weighted Funding ${fE(weighted)} wirkt niedrig`});

  const riskDensity=(s.risks||[]).reduce((a,r)=>a+((r.sev||0)*(r.lik||0)),0)+(s.risks?.length||0?0:0);
  if(riskDensity>=40) sig.push({id:"risk-density",sev:"med",area:"Risiko",title:"Risikodichte hoch",detail:`Summierter manueller Risk-Score ${riskDensity}`});

  const rank={high:0,med:1,info:2};
  return sig.sort((a,b)=>rank[a.sev]-rank[b.sev]).slice(0,18);
}
function taskPlanSort(tasks=[]){
  return [...tasks].sort((a0,b0)=>{
    const a=taskObj(a0);const b=taskObj(b0);
    const ad=(a.deps||[]).length;const bd=(b.deps||[]).length;
    if(ad===0&&bd===0) return (a.priority??3)-(b.priority??3);
    if(ad===0&&bd>0) return -1;
    if(ad>0&&bd===0) return 1;
    return ad-bd;
  });
}

/* ── colors ── */
const C={bg:"var(--lp-bg)",bg2:"var(--lp-card)",t:"var(--lp-text)",t2:"var(--lp-text2)",t3:"var(--lp-text3)",b:"var(--lp-border)",b2:"#D8D5CF",g50:"#EAF8EF",g8:"var(--lp-green)",a50:"#FFF4E6",a8:"var(--lp-amber)",r50:"#FEECEC",r8:"var(--lp-red)",tl50:"#E6F8F1",tl8:"#0F766E",p50:"#F1EFFF",p8:"#5B21B6",co50:"#FDF0EA",co8:"#9A3412",bl50:"#E8F0FF",bl8:"var(--lp-accent)"};

const ROLE_LEITUNG="Admin";
const ROLE_MITARBEITEND="Mitarbeiter";
const ROLE_DEMO="Demo";
const USER_PROFILE_TABLE="user_profiles";
const EMPLOYEE_DIRECTORY_TABLE="employee_directory";
const DEPARTMENT_OPTIONS=["Mgmt","Tech","Produkt","Sales","Finance","HR","Operations","Support"];
const DEFAULT_EMPLOYEE_PERMS={dash:true,kpi:true,cash:true,sales:false,buy:true,cap:false,proj:true,fund:false,risk:true,ai:true,survey:false,onedrive:false,set:true,editData:false,wiMode:false};
const DEFAULT_ADMIN_PERMS={dash:true,kpi:true,cash:true,sales:true,buy:true,cap:true,proj:true,fund:true,risk:true,ai:true,survey:true,onedrive:true,set:true,editData:true,wiMode:true};
function normalizedPerms(raw,role){
  const base=role===ROLE_LEITUNG?DEFAULT_ADMIN_PERMS:DEFAULT_EMPLOYEE_PERMS;
  const src=raw&&typeof raw==="object"?raw:{};
  return {...base,...src};
}
function appRoleFromDb(v){
  const x=String(v||"").toLowerCase().trim();
  if(x==="admin"||x==="leitung") return ROLE_LEITUNG;
  if(x==="mitarbeiter"||x==="employee"||x==="staff") return ROLE_MITARBEITEND;
  return ROLE_MITARBEITEND;
}
/** Standardfreigaben für Rolle „Demo“ (Reiter-IDs, plus editData / wiMode). */
const DEFAULT_DEMO_PERMS={dash:true,kpi:true,cash:true,sales:true,buy:true,cap:true,proj:true,fund:true,risk:true,ai:true,survey:true,onedrive:true,set:true,editData:true,wiMode:true};
function mergedDemoPerms(s){return {...DEFAULT_DEMO_PERMS,...(s?.demoPerms||{})};}
function demoPermOn(s,key){return !!mergedDemoPerms(s)[key];}
function roleTabVisible(s,tabId){
  if(!s) return true;
  return can(s,PERMISSIONS.TAB_VIEW,{tabId});
}
function roleCanEdit(s){
  if(!s) return false;
  return can(s,PERMISSIONS.DATA_EDIT);
}
function roleCanWi(s){
  if(!s) return false;
  return can(s,PERMISSIONS.WI_MODE);
}

/** Durchschnitts-/Plan-Zusatz nur im Was-wäre-wenn-Modus (kein einzelnes Projekt nötig). */
const DEFAULT_WI_PROJECT_BLEND={
  fromMo:0,
  toMo:null,
  monthlyRevExtra:0,
  monthlyProcExtra:0,
  monthlyHoursExtra:0,
  equivActiveExtra:0,
  capacityOwner:"",
  /** flat | linear | hockey | custom — Auftragsverlauf in Plan-Quartalen (% der Basis-Monatswerte). */
  wiRampPreset:"flat",
  /** Nur bei wiRampPreset==="custom": Prozent je Quartal im gewählten Zeitraum (erstes Quartal = erste3 Planmonate ab „Von“). */
  quarterlyPct:[],
};
function mergeWiProjectBlend(b){
  const raw=typeof b==="object"&&b?b:{};
  const out={...DEFAULT_WI_PROJECT_BLEND,...raw};
  out.quarterlyPct=Array.isArray(raw.quarterlyPct)?[...raw.quarterlyPct]:[];
  if(out.wiRampPreset==null||out.wiRampPreset==="") out.wiRampPreset="flat";
  return out;
}
function wiBlendSpan(b,s){
  const pm=s?.pm??12;
  const from=Math.max(0,Math.min(pm-1,Number.isFinite(Number(b?.fromMo))?Number(b.fromMo):0));
  const toRaw=b?.toMo;
  const toUnclamped=toRaw==null||toRaw===""||!Number.isFinite(Number(toRaw))?pm-1:Number(toRaw);
  const to=Math.max(from,Math.min(pm-1,toUnclamped));
  return {from,to};
}
/** Anzahl Plan-Quartale im Blend-Zeitraum (je3 Monate ab „Von“). */
function wiBlendQuarterCount(from,to){return Math.max(1,Math.ceil((to-from+1)/3));}
/** Preset-Kurve als % der Basis (100 = wie eingegebene Monatswerte). */
function wiBlendPresetSeries(preset,nQ){
  if(nQ<=0) return [100];
  if(preset==="linear"){
    return Array.from({length:nQ},(_,i)=>Math.round(30+(70*i/Math.max(1,nQ-1))));
  }
  if(preset==="hockey"){
    const curve=[20,26,34,48,65,88,115,145,175];
    return Array.from({length:nQ},(_,i)=>{
      const t=nQ===1?1:i/Math.max(1,nQ-1);
      const x=t*(curve.length-1);
      const i0=Math.floor(x),i1=Math.min(curve.length-1,i0+1);
      return Math.round(curve[i0]+(curve[i1]-curve[i0])*(x-i0));
    });
  }
  return Array(nQ).fill(100);
}
function wiBlendEffectiveQuarterPct(bb,s){
  const b=mergeWiProjectBlend(bb);
  const {from,to}=wiBlendSpan(b,s);
  const nQ=wiBlendQuarterCount(from,to);
  const preset=b.wiRampPreset||"flat";
  if(preset==="custom"){
    const u=(b.quarterlyPct||[]).map(x=>Math.max(0,Number(x)||0));
    if(!u.length) return Array(nQ).fill(100);
    return Array.from({length:nQ},(_,i)=>u[Math.min(i,u.length-1)]??u[u.length-1]??100);
  }
  if(preset==="flat") return Array(nQ).fill(100);
  return wiBlendPresetSeries(preset,nQ);
}
/** Faktor 0..n für Monat m (Anteil der Quartals-% am Basis-Monatswert). */
function wiBlendMonthFactor(bb,s,m){
  const b=mergeWiProjectBlend(bb);
  const {from,to}=wiBlendSpan(b,s);
  if(m<from||m>to) return 0;
  const qs=wiBlendEffectiveQuarterPct(b,s);
  const q=Math.floor((m-from)/3);
  const pct=qs[Math.min(q,qs.length-1)]??100;
  return Math.max(0,Number(pct)||0)/100;
}
function wiBlendWeightedMonthlySum(s,baseMonthly){
  if(!s?.wiMode||!baseMonthly)return 0;
  const bb=mergeWiProjectBlend(s.wiProjectBlend);
  const {from,to}=wiBlendSpan(bb,s);
  let sum=0;
  for(let m=from;m<=to;m++)sum+=baseMonthly*wiBlendMonthFactor(bb,s,m);
  return sum;
}
function wiBlendCashForMonth(m,s){
  if(!s?.wiMode) return {rev:0,proc:0};
  const bb=mergeWiProjectBlend(s.wiProjectBlend);
  const rev=Math.max(0,Number(bb.monthlyRevExtra)||0);
  const proc=Math.max(0,Number(bb.monthlyProcExtra)||0);
  if(rev<=0&&proc<=0) return {rev:0,proc:0};
  const {from,to}=wiBlendSpan(bb,s);
  if(m<from||m>to) return {rev:0,proc:0};
  const f=wiBlendMonthFactor(bb,s,m);
  return {rev:rev*f,proc:proc*f};
}
function wiBlendCapacityOwner(s){
  const bb=mergeWiProjectBlend(s.wiProjectBlend);
  const o=(bb.capacityOwner||"").trim();
  if(o) return o;
  return memberKey(s.team?.[0]||{})||"Team";
}

/* ── initial data ── */
const INIT={
  name:"Mein Startup",cash:450000,pm:24,sy:2026,sm:0,mrr0:3500,orgG:5,churn:3,
  userRole:ROLE_LEITUNG,currentUser:"Max",userPerms:{...DEFAULT_ADMIN_PERMS},demoPerms:{...DEFAULT_DEMO_PERMS},
  wiMode:false,
  wiProjectBlend:{...DEFAULT_WI_PROJECT_BLEND},
  team:[
    {id:gid(),name:"Max",role:"CEO",email:"max@firma.de",cost:6000,cnt:1,hw:45,dept:"Mgmt",workdays:[1,1,1,1,1,0,0]},
    {id:gid(),name:"Lea",role:"CTO",email:"lea@firma.de",cost:6000,cnt:1,hw:45,dept:"Tech",workdays:[1,1,1,1,1,0,0]},
    {id:gid(),name:"Jonas",role:"Sr. Dev",email:"jonas@firma.de",cost:7500,cnt:1,hw:40,dept:"Tech",workdays:[1,1,1,1,1,0,0]},
    {id:gid(),name:"Mia",role:"Designer",email:"mia@firma.de",cost:5000,cnt:1,hw:40,dept:"Produkt",workdays:[1,1,1,1,1,0,0]},
    {id:gid(),name:"Noah",role:"Sales",email:"noah@firma.de",cost:5500,cnt:1,hw:40,dept:"Sales",workdays:[1,1,1,1,1,0,0]},
  ],
  hires:[
    {id:gid(),role:"Jr. Dev",cost:4500,mo:3,on:true,hw:40,dept:"Tech",rampUp:2},
    {id:gid(),role:"Sales Mgr",cost:6000,mo:5,on:false,hw:40,dept:"Sales",rampUp:1},
  ],
  companies:[
    {id:"crm-c1",name:"Bosch",industry:"Automotive / Industrial",city:"Stuttgart",country:"DE",website:"",notes:""},
    {id:"crm-c2",name:"Ecosia",industry:"Internet / NGO",city:"Berlin",country:"DE",website:"",notes:""},
    {id:"crm-c3",name:"Siemens",industry:"Industrial",city:"München",country:"DE",website:"",notes:""},
  ],
  contacts:[
    {id:"crm-p1",firstName:"Einkauf",lastName:"Leitung",email:"",phone:"",role:"Einkauf",companyId:"crm-c1",notes:""},
    {id:"crm-p2",firstName:"Head of",lastName:"Ops",email:"",phone:"",role:"Operations",companyId:"crm-c2",notes:""},
    {id:"crm-p3",firstName:"Program",lastName:"Director",email:"",phone:"",role:"Program Director",companyId:"crm-c3",notes:""},
  ],
  costs:[
    {id:gid(),n:"Büro",amt:1800,cat:"Office"},{id:gid(),n:"Cloud",amt:2200,cat:"Tech"},
    {id:gid(),n:"Tools",amt:1500,cat:"Tech"},{id:gid(),n:"Legal",amt:800,cat:"Legal"},
    {id:gid(),n:"Reise",amt:1200,cat:"Sales"},{id:gid(),n:"Marketing",amt:2000,cat:"Marketing"},
    {id:gid(),n:"Versicherung",amt:600,cat:"Legal"},{id:gid(),n:"Sonstiges",amt:1000,cat:"Sonstiges"},
  ],
  deals:[
    {id:gid(),name:"Enterprise A",co:"Bosch",companyId:"crm-c1",contactId:"crm-p1",prob:70,val:54000,close:2,cycle:4,stage:"Verhandlung",owner:"Sales",channel:"Outbound",contact:"Einkauf Leitung",nextStep:"Tech-Workshop terminieren",comp:"SI A",risk:"Procurement Delay",expMrr:3000,notes:"",noteLog:[],
     pay:[{l:"Anzahlung",amt:18000,mo:2},{l:"MS1",amt:18000,mo:5},{l:"Final",amt:18000,mo:8}],
     proc:[{item:"Cloud-Lizenzen",cost:2400,mo:2},{item:"API",cost:5000,mo:3}],
     work:[{who:"Sr. Dev",h:160,s:1,e:4},{who:"Sales",h:60,s:0,e:2}],wi:false},
    {id:gid(),name:"Mid-Market C",co:"Ecosia",companyId:"crm-c2",contactId:"crm-p2",prob:85,val:30000,close:1,cycle:2,stage:"Abschluss",owner:"CEO",channel:"Inbound",contact:"Head of Ops",nextStep:"Master Service Agreement",comp:"-",risk:"Legal Turnaround",expMrr:2200,notes:"",noteLog:[],
     pay:[{l:"50% Start",amt:15000,mo:1},{l:"50% Go-Live",amt:15000,mo:4}],
     proc:[{item:"Migration",cost:1500,mo:1}],
     work:[{who:"Sr. Dev",h:80,s:1,e:3},{who:"Designer",h:20,s:1,e:2}],wi:false},
    {id:gid(),name:"Enterprise B",co:"Siemens",companyId:"crm-c3",contactId:"crm-p3",prob:35,val:96000,close:5,cycle:7,stage:"Evaluation",owner:"Sales",channel:"Partner",contact:"Program Director",nextStep:"Pilot Scope fixieren",comp:"SI B",risk:"Long procurement",expMrr:4500,notes:"",noteLog:[],
     pay:[{l:"Setup",amt:24000,mo:5},{l:"P1",amt:36000,mo:8},{l:"P2",amt:36000,mo:11}],
     proc:[{item:"Hardware",cost:8000,mo:5},{item:"Zertif.",cost:3000,mo:4}],
     work:[{who:"Sr. Dev",h:320,s:4,e:10},{who:"CTO",h:80,s:4,e:7},{who:"Sales",h:100,s:0,e:5}],wi:false},
  ],
  rounds:[
    {id:gid(),name:"Pre-Seed",amt:300000,mo:-1,prob:100,dil:12,status:"Done",lead:"Angels"},
    {id:gid(),name:"Seed",amt:750000,mo:6,prob:55,dil:15,status:"Prep",lead:"Earlybird/Cherry",metrics:"10k MRR, 100 User"},
    {id:gid(),name:"Series A",amt:3e6,mo:18,prob:20,dil:18,status:"Plan",lead:"TBD",metrics:"100k MRR, PMF"},
  ],
  risks:[
    {id:gid(),n:"Key-Person",sev:3,lik:2,cat:"Team",src:"2 Gründer = Core",fix:"Doku, Pairing"},
    {id:gid(),n:"Regulatorik",sev:4,lik:1,cat:"Legal",src:"EU-Reg",fix:"Legal Q3"},
    {id:gid(),n:"Tech Debt",sev:2,lik:4,cat:"Produkt",src:"MVP rush",fix:"20% Refactoring"},
  ],
  projects:[
    {id:gid(),name:"Anlage Alpha — Demo-Projekt",demo:true,category:"Kunde",status:"Aktiv",start:1,end:10,budget:45000,wi:false,baseline:null,changeLog:[{id:gid(),at:"02.04.2026, 09:10",by:"Max",reason:"Demo-Initialisierung"}],
     tasks:[
       {id:gid(),name:"Engineering & Design",s:1,e:3,owner:"CTO",h:200,status:"In Arbeit",proc:[{item:"CAD-Software",cost:2000,mo:1}]},
       {id:gid(),name:"Beschaffung Komponenten",s:3,e:5,owner:"CEO",h:40,status:"Geplant",proc:[{item:"Kernkomponenten",cost:18000,mo:3},{item:"Elektronik",cost:5000,mo:4}]},
       {id:gid(),name:"Montage & Test",s:5,e:7,owner:"Sr. Dev",h:160,status:"Geplant",proc:[{item:"Testequipment",cost:3000,mo:5}]},
       {id:gid(),name:"Abnahme & Auslieferung",s:7,e:9,owner:"CEO",h:60,status:"Geplant",proc:[]},
       {id:gid(),name:"Kundenschulung",s:9,e:10,owner:"Sales",h:30,status:"Geplant",proc:[]},
     ],
     milestones:[{name:"Design freeze",mo:3},{name:"Montage-Start",mo:5},{name:"FAT",mo:7},{name:"Auslieferung",mo:9}],
     revenue:[{l:"Anzahlung",amt:20000,mo:1},{l:"Zwischenzahlung",amt:30000,mo:5},{l:"Abnahme",amt:40000,mo:9}],
     pmKit:{
       charter:{goal:"Linienfähige Kundenanlage in 10 Monaten liefern und mit Referenzprojekt Folgepipeline öffnen.",scopeIn:"Engineering, Beschaffung, Montage, FAT/SAT, Schulung und Hypercare.",scopeOut:"Serie, Ersatzteil-Logistik und globale Rollouts.",successKpis:"FAT ohne kritische Findings; Go-Live <= M10; Bruttomarge >= 30%; NPS >= 8.",sponsor:"Max (Geschäftsführung)"},
       deliverables:[
         {id:gid(),name:"Freigegebene Konstruktionsunterlagen",dueMo:3,owner:"CTO",status:"In Arbeit"},
         {id:gid(),name:"Abgenommene FAT-Dokumentation",dueMo:7,owner:"Sr. Dev",status:"Geplant"},
         {id:gid(),name:"Schulungs- und Übergabepaket",dueMo:10,owner:"Sales",status:"Geplant"}
       ],
       raci:[
         {id:gid(),wp:"Engineering-Paket",r:"CTO",a:"CEO",c:"Sr. Dev",i:"Sales"},
         {id:gid(),wp:"Beschaffung Kernkomponenten",r:"CEO",a:"CEO",c:"CTO",i:"Finance"},
         {id:gid(),wp:"FAT + Auslieferung",r:"Sr. Dev",a:"CEO",c:"CTO",i:"Sales"}
       ],
       issues:[
         {id:gid(),title:"Lieferant X bestätigt Lieferzeit nicht",owner:"CEO",status:"Offen",dueMo:4},
         {id:gid(),title:"Testbench Kapazität in M6 begrenzt",owner:"Sr. Dev",status:"In Arbeit",dueMo:6}
       ],
       changeRequests:[
         {id:gid(),title:"Zusätzliche Sensorik im Abnahmeumfang",impact:"+2 Wochen, +7.5k Einkauf",status:"Zur Freigabe"},
         {id:gid(),title:"Erweiterte Schulungsdokumentation",impact:"+20h Sales/Enablement",status:"Entwurf"}
       ],
       meetings:[
         {id:gid(),title:"Weekly Delivery",desc:"Status, Risiken, Abhängigkeiten",location:"Teams",startLocal:"2026-04-07T09:00",durationMin:45,agendaLink:"https://contoso.sharepoint.com/sites/launchpad/weekly",attendeeTeamIds:[]},
         {id:gid(),title:"Gate-Review FAT",desc:"FAT-Readiness inkl. QA-Checkliste",location:"Werk Stuttgart",startLocal:"2026-07-02T10:30",durationMin:90,agendaLink:"https://contoso.sharepoint.com/sites/launchpad/gates",attendeeTeamIds:[]}
       ],
       lessons:"Frühe Lieferantenbindung hat Risiko reduziert; nächstes Projekt mit verbindlicher Vorserien-Checkliste ab M2 starten.",
       commsCadence:"Ops Weekly dienstags 09:00, Steering monatlich (1. Donnerstag), Gate-Reviews je Meilenstein."
     }},
  ],
  overloadWarnProjects:3,
  overloadDangerProjects:4,
  saves:[],
};

/* ── UI primitives ── */
function Badge({children,color="green"}){return <span className={`lp-badge ${color}`}>{children}</span>;}
function Num({label,value,sub,status,onClick}){const sc=status==="ok"?C.g8:status==="warn"?C.a8:status==="danger"?C.r8:C.t2;return <div onClick={onClick} style={{background:C.bg2,padding:"8px 10px",borderRadius:8,minWidth:0,cursor:onClick?"pointer":"default"}}><div style={{fontSize:9,color:C.t3}}>{label}</div><div style={{fontSize:16,fontWeight:500}}>{value}</div>{sub&&<div style={{fontSize:9,color:sc}}>{sub}</div>}</div>;}
function SR({label,value,min,max,step,onChange,format,suffix,wi}){return <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:5,fontSize:11,background:wi?"rgba(37,99,235,0.06)":"transparent",padding:wi?"4px 6px":"0",borderRadius:wi?6:0}}>{wi&&<span style={{color:C.bl8,fontSize:9}}>WI</span>}<label style={{minWidth:110,color:C.t2,flexShrink:0}}>{label}</label><input className="lp-range" type="range" min={min} max={max} step={step} value={value} onChange={e=>onChange(+e.target.value)} style={{flex:1}}/><div style={{minWidth:60,textAlign:"right",fontWeight:500,fontSize:12}}>{format?format(value):value}{suffix||""}</div></div>;}
function Btn({children,onClick,small,color,type,...rest}){const variant=color==="primary"?"primary":color==="danger"?"danger":"default";const wi=color==="wi"?" wi":"";return <button type={type||"button"} onClick={onClick} className={`lp-btn ${variant}${small?" sm":""}${wi}`} {...rest}>{children}</button>;}
function Tog({on,set}){return <div style={{position:"relative",width:32,height:18,background:on?"var(--lp-accent)":"var(--lp-border)",borderRadius:9,cursor:"pointer",flexShrink:0}} onClick={()=>set(!on)}><span style={{position:"absolute",top:2,left:on?16:2,width:14,height:14,background:"#fff",borderRadius:"50%",transition:"left .2s"}}/></div>;}
function Card({children,accent,wi}){return <div className={`lp-card${wi?" wi":""}`} style={accent?{borderLeft:`3px solid ${accent}`}:{}}>{children}</div>;}
function SH({children,right}){return <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:6,marginTop:14,flexWrap:"wrap",gap:4}}><div style={{fontSize:13,fontWeight:500}}>{children}</div>{right}</div>;}
function Modal({title,onClose,children,maxWidth}){return <div className="lp-modal-overlay" onClick={onClose}><div className="lp-modal" style={maxWidth?{maxWidth}:{}} onClick={e=>e.stopPropagation()}><div style={{display:"flex",justifyContent:"space-between",marginBottom:10}}><span style={{fontSize:14,fontWeight:600}}>{title}</span><Btn small onClick={onClose}>×</Btn></div>{children}</div></div>;}
function Bar({value,max=100,color,h=5,track}){
  const p=Math.min(Math.max(value/(max||1)*100,0),100);
  const cl=color||(p>66?C.g8:p>33?C.a8:C.r8);
  const tb=track==="soft"?"color-mix(in srgb, var(--lp-border) 55%, var(--lp-bg))":C.bg2;
  return <div style={{height:h,background:tb,borderRadius:4,overflow:"hidden",width:"100%",minWidth:0}}><div style={{height:"100%",width:p+"%",background:cl,borderRadius:4,transition:"width .3s"}}/></div>;
}
function IR({label,value,onChange,type="text",ph}){return <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:5,fontSize:11}}><label style={{minWidth:100,color:C.t2,flexShrink:0}}>{label}</label><input type={type} value={value} onChange={e=>onChange(type==="number"?+e.target.value:e.target.value)} placeholder={ph} style={{flex:1,padding:"3px 6px",fontSize:11,borderRadius:5,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/></div>;}
function Sel({label,value,onChange,options}){return <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:5,fontSize:11}}><label style={{minWidth:100,color:C.t2,flexShrink:0}}>{label}</label><select value={value} onChange={e=>onChange(e.target.value)} style={{flex:1,padding:"3px 6px",fontSize:11,borderRadius:5,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}>{options.map(o=> <option key={o} value={o}>{o}</option>)}</select></div>;}
function Spark({data,w=80,h=24,color=C.bl8}){if(!data||data.length<2) return null;const mn=Math.min(...data);const mx=Math.max(...data);const r=mx-mn||1;const pts=data.map((v,i)=>`${(i/(data.length-1))*w},${h-(((v-mn)/r)*h*0.8+h*0.1)}`).join(" ");return <svg width={w} height={h} style={{display:"block"}}><polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round"/></svg>;}
function WorkTreeEditor({nodes,onChange,depth=1,maxDepth=5,ownerOptions=[],defaults={}}){
  const list=syncTree((nodes||[]).map(n=>workNodeObj(n,defaults.owner||"")));
  const setList=(next)=>onChange(syncTree(next));
  return <div style={{display:"flex",flexDirection:"column",gap:3}}>
    {list.map((n,i)=><div key={n.id||i} style={{marginLeft:(depth-1)*14,paddingLeft:6,borderLeft:`1px solid ${C.b}`}}>
      <div style={{display:"flex",gap:4,alignItems:"center"}}>
        <input type="checkbox" checked={!!n.done} onChange={e=>{const next=[...list];next[i]={...n,done:e.target.checked};setList(next);}}/>
        <input value={n.text||""} onChange={e=>{const next=[...list];next[i]={...n,text:e.target.value};setList(next);}} placeholder={depth===1?"Unteraufgabe":"Detailaufgabe"} style={{flex:1,padding:"2px 4px",fontSize:9,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
        <select value={n.owner||defaults.owner||""} onChange={e=>{const next=[...list];next[i]={...n,owner:e.target.value};setList(next);}} style={{minWidth:72,padding:"2px 4px",fontSize:9,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}>
          {[...new Set([...(ownerOptions||[]),n.owner||defaults.owner||""])].filter(Boolean).map(o=><option key={o} value={o}>{o}</option>)}
        </select>
        <select value={n.required===false?"optional":"required"} onChange={e=>{const next=[...list];next[i]={...n,required:e.target.value!=="optional"};setList(next);}} style={{minWidth:72,padding:"2px 4px",fontSize:9,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}>
          <option value="required">Notwendig</option><option value="optional">Optional</option>
        </select>
        <span style={{fontSize:9,color:C.t3}}>M</span><input type="number" value={n.s??defaults.s??0} min={0} onChange={e=>{const next=[...list];next[i]={...n,s:+e.target.value};setList(next);}} style={{width:22,padding:"2px",fontSize:9,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
        <span style={{fontSize:9,color:C.t3}}>W</span><input type="number" value={clampW(n.sWeek??defaults.sWeek??1)} min={1} max={4} onChange={e=>{const next=[...list];next[i]={...n,sWeek:clampW(e.target.value)};setList(next);}} style={{width:18,padding:"2px",fontSize:9,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
        <span style={{fontSize:9,color:C.t3}}>—</span><input type="number" value={n.e??defaults.e??0} min={0} onChange={e=>{const next=[...list];next[i]={...n,e:+e.target.value};setList(next);}} style={{width:22,padding:"2px",fontSize:9,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
        <span style={{fontSize:9,color:C.t3}}>W</span><input type="number" value={clampW(n.eWeek??defaults.eWeek??4)} min={1} max={4} onChange={e=>{const next=[...list];next[i]={...n,eWeek:clampW(e.target.value)};setList(next);}} style={{width:18,padding:"2px",fontSize:9,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
        <Btn small color="danger" onClick={()=>{const next=[...list];next.splice(i,1);setList(next);}}>×</Btn>
      </div>
      {depth<maxDepth&&<div style={{marginTop:2}}>
        <WorkTreeEditor nodes={n.subtasks||[]} depth={depth+1} maxDepth={maxDepth} ownerOptions={ownerOptions} defaults={{owner:n.owner||defaults.owner||"",s:n.s??defaults.s??0,e:n.e??defaults.e??0,sWeek:clampW(n.sWeek??defaults.sWeek??1),eWeek:clampW(n.eWeek??defaults.eWeek??4)}} onChange={(sub)=>{const next=[...list];next[i]={...n,subtasks:sub};setList(next);}}/>
      </div>}
      {depth<maxDepth&&<div style={{marginTop:2,marginLeft:14}}><Btn small onClick={()=>{const next=[...list];next[i]={...n,subtasks:[...(n.subtasks||[]),newWorkNode({owner:n.owner||defaults.owner||"",s:n.s??defaults.s??0,e:n.e??defaults.e??0,sWeek:clampW(n.sWeek??defaults.sWeek??1),eWeek:clampW(n.eWeek??defaults.eWeek??4)})]};setList(next);}}>+ Unteraufgabe</Btn></div>}
    </div>)}
    {depth===1&&depth<=maxDepth&&<div><Btn small onClick={()=>setList([...(list||[]),newWorkNode(defaults)])}>+ Unteraufgabe (Ebene {depth})</Btn></div>}
  </div>;
}
function WorkTreeReadOnly({nodes,depth=1,maxDepth=5}){
  const list=syncTree((nodes||[]).map(n=>workNodeObj(n)));
  if(list.length===0) return <div style={{fontSize:9,color:C.t3}}>—</div>;
  return <div style={{display:"flex",flexDirection:"column",gap:3}}>
    {list.map((n,i)=><div key={n.id||i} style={{marginLeft:(depth-1)*12,paddingLeft:6,borderLeft:`1px solid ${C.b}`}}>
      <div style={{display:"flex",gap:4,alignItems:"center",fontSize:9,flexWrap:"wrap"}}>
        <Badge color={n.done?"green":"amber"}>{n.done?"Done":"Offen"}</Badge>
        <span style={{fontWeight:500}}>{n.text||"Aufgabe"}</span>
        <span style={{color:C.t3}}>{n.owner||"—"}</span>
        <span style={{color:C.t3}}>{mL(n.s||0)} W{clampW(n.sWeek)} — {mL(n.e||0)} W{clampW(n.eWeek)}</span>
        <Badge color={n.required===false?"blue":"purple"}>{n.required===false?"Optional":"Notwendig"}</Badge>
      </div>
      {depth<maxDepth&&<WorkTreeReadOnly nodes={n.subtasks||[]} depth={depth+1} maxDepth={maxDepth}/>}
    </div>)}
  </div>;
}

/* ── compute engine ── */
function compute(s){
  const months=[];let cash=s.cash;let mrr=s.mrr0;
  for(let m=0;m<s.pm;m++){
    let tc=s.team.reduce((a,t)=>a+t.cost*t.cnt,0);
    s.hires.forEach(h=>{if(h.on&&m>=h.mo){tc+=h.cost;}});
    const fc=s.costs.reduce((a,c)=>a+c.amt,0);
    let pc=0;
    s.deals.filter(d=>!d.wi||s.wiMode).forEach(d=>{d.proc?.forEach(p=>{if(p.mo===m)pc+=p.cost*(d.prob/100);});});
    s.projects.filter(p=>!p.wi||s.wiMode).forEach(pr=>{pr.tasks?.forEach(t=>{t.proc?.forEach(p=>{if(p.mo===m)pc+=p.cost;});});});
    const total=tc+fc+pc;
    mrr=mrr*(1-s.churn/100)*(1+s.orgG/100);
    let dr=0;
    s.deals.filter(d=>!d.wi||s.wiMode).forEach(d=>{d.pay?.forEach(p=>{if(p.mo===m)dr+=p.amt*(d.prob/100);});});
    let pr=0;
    s.projects.filter(p=>!p.wi||s.wiMode).forEach(proj=>{proj.revenue?.forEach(r=>{if(r.mo===m)pr+=r.amt;});});
    const wiX=wiBlendCashForMonth(m,s);
    pr+=wiX.rev;
    pc+=wiX.proc;
    let fi=0;s.rounds.forEach(r=>{if(r.mo===m&&r.mo>=0)fi+=r.amt*(r.prob/100);});
    const totalIn=mrr+dr+pr+fi;cash+=totalIn-total;
    months.push({m,label:mL(m,s.sy,s.sm),short:mS(m,s.sm),tc:Math.round(tc),fc:Math.round(fc),pc:Math.round(pc),total:Math.round(total),mrr:Math.round(mrr),dr:Math.round(dr),pr:Math.round(pr),fi:Math.round(fi),totalIn:Math.round(totalIn),net:Math.round(totalIn-total),cash:Math.round(cash)});
  }
  const rw=months.findIndex(x=>x.cash<=0);const be=months.findIndex(x=>x.mrr+x.dr+x.pr>=x.total);
  return {months,rw:rw===-1?s.pm:rw,be:be===-1?null:be};
}

function autoRisks(s,p){
  const r=[];
  if(p.rw<8)r.push({n:"Kritischer Runway",sev:5,lik:5,cat:"Finanzen",src:`${p.rw} Mo.`,fix:"Sofort Kosten senken"});
  else if(p.rw<14)r.push({n:"Runway-Warnung",sev:3,lik:4,cat:"Finanzen",src:`${p.rw} Mo.`,fix:"Fundraising starten"});
  const tH={};const tC={};
  const allWork=[...s.deals.filter(d=>!d.wi||s.wiMode).flatMap(d=>d.work||[]),...s.projects.filter(p2=>!p2.wi||s.wiMode).flatMap(p2=>p2.tasks||[]).map(t=>({who:t.owner,h:t.h,s:t.s,e:t.e}))];
  if(s.wiMode){
    const bb=mergeWiProjectBlend(s.wiProjectBlend);
    const mh=Math.max(0,Number(bb.monthlyHoursExtra)||0);
    if(mh>0){
      const {from,to}=wiBlendSpan(bb,s);
      const who=wiBlendCapacityOwner(s);
      const hSum=wiBlendWeightedMonthlySum(s,mh);
      if(hSum>0) allWork.push({who,h:hSum,s:from,e:to+1});
    }
  }
  allWork.forEach(w=>{tH[w.who]=(tH[w.who]||0)+w.h;});
  s.team.forEach(t=>{tC[t.role]=effectiveWeeklyHours(t)*4.33*3*(t.cnt||1);tC[memberKey(t)]=effectiveWeeklyHours(t)*4.33*3*(t.cnt||1);});
  Object.keys(tH).forEach(p2=>{const av=tC[p2]||520;if(tH[p2]>av*0.8)r.push({n:`Überlastung: ${p2}`,sev:3,lik:4,cat:"Kapazität",src:`${Math.round(tH[p2])}h/${Math.round(av)}h`,fix:"Priorisieren oder Hire"});});
  const conc=s.deals.length>0?Math.max(...s.deals.map(d=>d.val))/Math.max(1,s.deals.reduce((a,d)=>a+d.val,0))*100:0;
  if(conc>50)r.push({n:"Revenue-Konzentration",sev:4,lik:3,cat:"Revenue",src:`${Math.round(conc)}% in 1 Deal`,fix:"Pipeline diversifizieren"});
  return r;
}

function genAI(s,p,ar){
  const tips=[];
  if(p.rw<6)tips.push({p:"high",t:"Runway kritisch",x:`Nur ${p.rw} Mo. Sofort: 1) Non-essentielles streichen 2) Bridge bei Angels 3) Deals beschleunigen`});
  else if(p.rw<12)tips.push({p:"med",t:"Fundraising starten",x:`${p.rw} Mo. Runway. In 4-6 Monaten muss das Closing stehen. Diese Woche: Deck finalisieren, erste 5 Intros.`});
  else tips.push({p:"ok",t:"Runway komfortabel",x:`${p.rw} Mo. gibt euch Verhandlungsstärke. Nutzt das.`});
  if(p.be!==null)tips.push({p:"ok",t:"Break-even erreichbar",x:`In ${mL(p.be,s.sy,s.sm)}. Option: Ohne weitere Dilution weiter.`});
  const wp=s.deals.reduce((a,d)=>a+d.val*(d.prob/100),0);
  tips.push({p:"info",t:`Pipeline: ${fE(wp)}`,x:`${s.deals.length} Deals, Ø ${s.deals.length?Math.round(s.deals.reduce((a,d)=>a+d.cycle,0)/s.deals.length):0} Mo. Cycle. Fokus auf 70%+ Deals.`});
  ar.forEach(r=>tips.push({p:r.sev*r.lik>=15?"high":"med",t:r.n,x:`${r.src}. ${r.fix}.`}));
  const projCost=(s.projects||[]).filter(p=>!p.wi||s.wiMode).reduce((a,pr)=>a+(pr.tasks||[]).reduce((b,t)=>b+((t.proc||[]).reduce((c2,p2)=>c2+(p2.cost||0),0)),0),0);
  if(projCost>0)tips.push({p:"info",t:`Projekt-Einkauf: ${fE(projCost)}`,x:"Prüfe ob Projekt-Beschaffungskosten im Cash-Plan berücksichtigt sind."});
  if(s.wiMode){
    const bb=mergeWiProjectBlend(s.wiProjectBlend);
    const {from,to}=wiBlendSpan(bb,s);
    const mr=Math.max(0,Number(bb.monthlyRevExtra)||0),mp=Math.max(0,Number(bb.monthlyProcExtra)||0),mh=Math.max(0,Number(bb.monthlyHoursExtra)||0);
    const wr=wiBlendWeightedMonthlySum(s,mr),wp=wiBlendWeightedMonthlySum(s,mp),wh=wiBlendWeightedMonthlySum(s,mh);
    if(wr>0||wp>0||wh>0){
      const qs=wiBlendEffectiveQuarterPct(bb,s).join(" · ");
      const prLab=bb.wiRampPreset==="flat"?"konstant":bb.wiRampPreset==="linear"?"linear":bb.wiRampPreset==="hockey"?"Hockey-Stick":bb.wiRampPreset==="custom"?"eigene %":"—";
      tips.push({p:"info",t:"Plan-Zusatz (Projekte)",x:`${mL(from,s.sy,s.sm)}–${mL(to,s.sy,s.sm)}, Profil „${prLab}“: Quartals-% ${qs} (Basis100%). Summen im Zeitraum: +${fE(wr)} Erlöse, +${fE(wp)} Einkauf, +${fmt(wh)}h Engineering.`});
    }
  }
  const catCosts={};s.costs.forEach(c=>{catCosts[c.cat]=(catCosts[c.cat]||0)+c.amt;});
  const totalFC=s.costs.reduce((a,c)=>a+c.amt,0);
  tips.push({p:"info",t:`Fixkosten: ${fE(totalFC)}/Mo.`,x:Object.entries(catCosts).map(([k,v])=>`${k}: ${fE(v)} (${Math.round(v/totalFC*100)}%)`).join(", ")});
  return tips;
}

function projectStats(pr,s){
  const tasks=pr.tasks||[];
  const duration=Math.max(1,(pr.end??0)-(pr.start??0));
  const teamMap={};(s.team||[]).forEach(t=>{teamMap[t.role]=t;teamMap[memberKey(t)]=t;});
  const taskById=Object.fromEntries(tasks.map(t=>[t.id,t]));
  const taskByName=Object.fromEntries(tasks.map(t=>[t.name,t]));
  const totalHours=tasks.reduce((a,t)=>a+(t.h||0),0);
  const procCost=tasks.reduce((a,t)=>a+((t.proc||[]).reduce((b,p)=>b+(p.cost||0),0)),0);
  const plannedRevenue=(pr.revenue||[]).reduce((a,r)=>a+(r.amt||0),0);
  const budget=pr.budget||0;
  const done=tasks.filter(t=>t.status==="Done").length;
  const progress=tasks.length?Math.round(done/tasks.length*100):0;
  const ownerHours={};
  tasks.forEach(t=>{ownerHours[t.owner]=(ownerHours[t.owner]||0)+(t.h||0);});
  const capacityWarnings=Object.entries(ownerHours).filter(([owner,hours])=>{
    const tm=teamMap[owner];
    if(!tm) return false;
    const cap=effectiveWeeklyHours(tm)*4.33*duration*(tm.cnt||1);
    return cap>0&&hours>cap*0.9;
  }).map(([owner])=>owner);
  const dependencyIssues=[];
  tasks.forEach(t=>{
    const depIds=t.deps||[];
    depIds.forEach(depId=>{
      const depTask=taskById[depId]||taskByName[depId];
      if(depTask&&(depTask.e??0)>(t.s??0)){
        dependencyIssues.push(`${t.name} wartet auf ${depTask.name}`);
      }
    });
  });
  const timelineRisk=tasks.some(t=>(t.e??0)>(pr.end??0))||tasks.some(t=>(t.s??0)<(pr.start??0));
  const budgetRisk=budget>0&&procCost>budget;
  const riskLevel=dependencyIssues.length>0||budgetRisk||timelineRisk?"high":capacityWarnings.length>0?"med":"low";
  const contingencyPct=pr.contingencyPct??12;
  const contingency=procCost*(contingencyPct/100);
  const totalCostWithContingency=procCost+contingency+(pr.hardwareNre||0)+(pr.softwareNre||0);
  const monthlyOpex=pr.opexMonthly||0;
  const revBase=plannedRevenue;
  const revBest=plannedRevenue*((pr.revBestFactor??120)/100);
  const revWorst=plannedRevenue*((pr.revWorstFactor??75)/100);
  return {totalHours,procCost,plannedRevenue,budget,progress,capacityWarnings,dependencyIssues,timelineRisk,budgetRisk,riskLevel,contingency,totalCostWithContingency,monthlyOpex,revBase,revBest,revWorst};
}

function projectPortfolioInsights(s){
  const projects=(s.projects||[]).filter(p=>!p.wi||s.wiMode);
  let totalProjHours=projects.reduce((a,pr)=>a+(pr.tasks||[]).reduce((b,t)=>b+(t.h||0),0),0);
  if(s.wiMode){
    const bb=mergeWiProjectBlend(s.wiProjectBlend);
    const mh=Math.max(0,Number(bb.monthlyHoursExtra)||0);
    totalProjHours+=wiBlendWeightedMonthlySum(s,mh);
  }
  const totalAvail=(s.team||[]).reduce((a,t)=>a+(effectiveWeeklyHours(t)*4.33*(s.pm||12)*(t.cnt||1)),0);
  const utilPct=totalAvail>0?Math.round(totalProjHours/totalAvail*100):0;
  const totals=projects.reduce((acc,pr)=>{
    const st=projectStats(pr,s);
    acc.proc+=st.procCost;
    acc.revenue+=st.plannedRevenue;
    acc.contingency+=st.contingency;
    acc.totalWithReserve+=st.totalCostWithContingency;
    acc.opex+=st.monthlyOpex;
    acc.best+=st.revBest;
    acc.worst+=st.revWorst;
    return acc;
  },{proc:0,revenue:0,contingency:0,totalWithReserve:0,opex:0,best:0,worst:0});
  const monthlyBurn=(s.team||[]).reduce((a,t)=>a+(t.cost||0)*(t.cnt||1),0)+(s.costs||[]).reduce((a,c)=>a+(c.amt||0),0)+totals.opex;
  const cashCover=monthlyBurn>0?Math.round((s.cash||0)/monthlyBurn*10)/10:0;
  const options=[];
  if((s.cash||0)>totals.totalWithReserve*0.7) options.push("Bootstrapping moeglich");
  if((s.deals||[]).length>0) options.push("Bridge ueber Pipeline");
  if((s.rounds||[]).some(r=>r.status!=="Done")) options.push("Fundraising vorbereiten");
  if(options.length===0) options.push("Kostenstaffelung aufsetzen");
  return {utilPct,totals,cashCover,monthlyBurn,options};
}

function seriesTrendLabel(arr){
  if(!arr||arr.length<2) return "—";
  const a=arr[arr.length-1],b=arr[0];
  if(b===0) return a===0?"—":"↗";
  const p=Math.round((a-b)/Math.abs(b)*100);
  return (p>=0?"+":"")+p+"%";
}

/** Nur aus App-Daten berechnete Kennzahlen (Cashflow-Modell, Portfolio, Risiken, Stammdaten). */
function derivedKpis(s,proj,projOverview,ar){
  if(!s||!proj?.months?.length) return [];
  const po=projOverview??projectPortfolioInsights(s);
  const months=proj.months;
  const first=months[0],last=months[months.length-1];
  const sliceN=Math.min(12,months.length);
  const mrrHist=months.slice(0,sliceN).map(m=>m.mrr);
  const cashHist=months.slice(0,sliceN).map(m=>m.cash);
  const netHist=months.slice(0,sliceN).map(m=>m.net);
  const mb=po.monthlyBurn;
  const cashCover=po.cashCover;
  const avgNet=Math.round(months.reduce((a,m)=>a+m.net,0)/months.length);
  const pipeline=(s.deals||[]).reduce((a,d)=>a+(d.val||0)*((d.prob||0)/100),0);
  const fundingW=(s.rounds||[]).filter(r=>r.status!=="Done").reduce((a,r)=>a+(r.amt||0)*((r.prob||0)/100),0);
  const activeProj=(s.projects||[]).filter(p=>p.status==="Aktiv").length;
  const totalProj=(s.projects||[]).length;
  const dealsN=(s.deals||[]).length;
  const critRisks=(ar||[]).filter(r=>(r.sev||0)*(r.lik||0)>=12).length;
  const util=projOverview?.utilPct??0;
  const cashTgt=Math.max(1,Math.round(mb*6));
  const rwShown=proj.rw>=s.pm?s.pm:proj.rw;
  const beLabel=proj.be!==null&&proj.be!==undefined?mL(proj.be,s.sy,s.sm):"nicht im Horizont";

  const rows=[
    {id:"cash",n:"Liquidität",v:s.cash,tgt:cashTgt,u:"€",cat:"Finanzen",src:"Startkapital vs. ca. 6× Monats-Burn (Team + Fixkosten + Projekt-Opex).",trend:seriesTrendLabel(cashHist),history:cashHist,lowerBetter:false,detail:"Vergleich dient als grobe Reserve-Größe."},
    {id:"cashcover",n:"Cash-Deckung",v:Math.round(cashCover*10)/10,tgt:6,u:"Mo.",cat:"Finanzen",src:"Aktuelles Cash geteilt durch Monats-Burn inkl. Projekt-Opex (Portfolio).",trend:"—",history:[],lowerBetter:false,detail:`Monats-Burn (Basis): ${fE(Math.round(mb))}.`},
    {id:"runway",n:"Runway (Plan)",v:rwShown,tgt:12,u:"Mo.",cat:"Finanzen",src:`Monate bis Cash ≤ 0 im Monats-Cashflow-Modell (Horizont ${s.pm} Mo.).`,trend:seriesTrendLabel(cashHist),history:cashHist,lowerBetter:false,detail:proj.rw>=s.pm?"Im Planungshorizont kein Cash-Nullpunkt.":`Erster Monat mit Cash ≤ 0: ${months[proj.rw]?.label||"—"}.`},
    {id:"avgnet",n:"Ø Netto-Cashflow",v:avgNet,tgt:0,u:"€",cat:"Finanzen",src:"Mittelwert aus Monats-Netto (Einnahmen − Ausgaben) über den Plan.",trend:seriesTrendLabel(netHist),history:netHist,skipBar:true,lowerBetter:false,detail:"Negativ = durchschnittlicher Abfluss im Plan."},
    {id:"mrrEnd",n:"MRR (Plan-Ende)",v:last.mrr,tgt:Math.max(1,first.total),u:"€",cat:"Umsatz & Pipeline",src:`Modell: MRR nach Churn (${s.churn}%) und Org-Wachstum (${s.orgG}%) bis letzter Monat.`,trend:seriesTrendLabel(mrrHist),history:mrrHist,lowerBetter:false,detail:`Monat 1 im Modell: ${fE(first.mrr)}. Referenz-Ziel: monatliche Gesamtausgaben im ersten Planmonat (${fE(first.total)}).`},
    {id:"pipeline",n:"Pipeline gewichtet",v:Math.round(pipeline),tgt:Math.max(1,Math.round(mb*3)),u:"€",cat:"Umsatz & Pipeline",src:"Summe Deal-Werte × Abschlusswahrscheinlichkeit.",trend:"—",history:[],lowerBetter:false,detail:`${dealsN} Deal(s) in der Pipeline.`},
    {id:"funding",n:"Funding offen (gew.)",v:Math.round(fundingW),tgt:0,u:"€",cat:"Umsatz & Pipeline",src:"Offene Finanzierungsrunden: Betrag × Wahrscheinlichkeit.",trend:"—",history:[],skipBar:true,lowerBetter:false,detail:"Zur Einordnung neben Liquidität und Pipeline."},
    {id:"util",n:"Portfolio-Auslastung",v:util,tgt:75,u:"%",cat:"Projekte & Kapazität",src:"Geplante Projektstunden / theoretische Team-Kapazität über den Planungshorizont.",trend:"—",history:[],lowerBetter:true,detail:"Werte deutlich über 75% deuten auf Engpässe."},
    {id:"projects",n:"Projekte (aktiv / gesamt)",v:activeProj,tgt:Math.max(1,totalProj),u:"",cat:"Projekte & Kapazität",src:"Projektstatus im Portfolio.",trend:"—",history:[],skipBar:true,kind:"pair",v2:totalProj,detail:`${activeProj} aktiv, ${totalProj} erfasst.`},
    {id:"risks",n:"Risiken (automatisch)",v:(ar||[]).length,tgt:0,u:"",cat:"Risiko",src:"Aus Planungsdaten abgeleitete Warnungen (Runway, Kapazität, Konzentration …).",trend:"—",history:[],skipBar:true,lowerBetter:true,detail:`Kritisch (Score ≥12): ${critRisks}.`},
    {id:"churn",n:"Churn (Modell)",v:s.churn,tgt:5,u:"%",cat:"Modellparameter",src:"Eingabe unter Einstellungen; wirkt auf MRR im Cashflow.",trend:"—",history:[],lowerBetter:true,detail:"Niedriger ist in der Regel besser."},
    {id:"orgG",n:"Org-Wachstum (Modell)",v:s.orgG,tgt:15,u:"%",cat:"Modellparameter",src:"Eingabe unter Einstellungen; MRR-Wachstum pro Monat im Modell.",trend:"—",history:[],lowerBetter:false,detail:"Höhere Werte treiben MRR im Verlauf."},
    {id:"breakeven",n:"Break-even (Modell)",v:0,tgt:0,u:"",cat:"Finanzen",src:"Erster Monat, in dem MRR + Deals + Projektumsatz ≥ monatliche Gesamtausgaben.",trend:"—",history:[],skipBar:true,kind:"text",vDisplay:beLabel,detail:proj.be!==null?`Index-Monat ${proj.be} im Plan.`:"Kein Schnittpunkt im gewählten Horizont."},
  ];
  return rows;
}

function kpiPrimaryDisplay(k){
  if(k.kind==="text"&&k.vDisplay!=null) return k.vDisplay;
  if(k.kind==="pair") return `${k.v} / ${k.v2}`;
  const u=k.u||"";
  if(u==="%") return `${typeof k.v==="number"&&k.v%1!==0?k.v.toFixed(1):k.v}${u}`;
  if(u==="Mo."||u==="") return `${k.v}${u?` ${u}`:""}`;
  return `${fE(k.v)}`;
}

function kpiBarWidth(k){
  if(k.skipBar||k.kind==="text"||k.kind==="pair") return null;
  const tgt=Math.abs(k.tgt)||1;
  if(k.lowerBetter){
    const r=k.v/tgt;
    return Math.min(100,Math.max(0,200-r*100));
  }
  return Math.min(100,(k.v/tgt)*100);
}

function kpiIsGood(k){
  if(k.skipBar||k.kind==="text") return k.id==="avgnet"?k.v>=0:true;
  if(k.kind==="pair") return k.v2===0||k.v>=1;
  const tgt=Math.abs(k.tgt)||1;
  if(k.lowerBetter) return k.v<=tgt;
  return k.v>=tgt;
}

function CashflowSoon({which}){
  const blocks={
    exp:{t:"Ausgaben",d:"Hier sollen später Ist-Ausgaben, Lieferanten- und Kartenbuchungen sowie Zuordnung zu Kategorien und Projekten landen — für Abweichungen zum Cashflow-Plan."},
    inc:{t:"Einnahmen",d:"Geplant: Zahlungseingänge (Rechnungen, MRR-Ist, Sonstiges), Zuordnung zu Kunden und Forecast — ergänzend zum Modell oben."},
    ledger:{t:"Kontobewegungen",d:"Geplant: Bank- und Kontoimport oder manuelle Umsätze, Verrechnung mit internen Konten und Spiegelung in dieser Ansicht."},
  };
  const x=blocks[which];
  if(!x) return null;
  return (
    <div className="lp-surface lp-cf-soon">
      <div style={{display:"flex",alignItems:"center",gap:10,flexWrap:"wrap",marginBottom:10}}>
        <Badge color="amber">Coming soon</Badge>
        <span style={{fontSize:14,fontWeight:600,color:C.t}}>{x.t}</span>
      </div>
      <p style={{fontSize:11,color:C.t2,lineHeight:1.55,margin:0,maxWidth:620}}>{x.d}</p>
    </div>
  );
}

function CrmSoon(){
  return (
    <div className="lp-surface lp-cf-soon">
      <div style={{display:"flex",alignItems:"center",gap:10,flexWrap:"wrap",marginBottom:10}}>
        <Badge color="amber">Coming soon</Badge>
        <span style={{fontSize:14,fontWeight:600,color:C.t}}>Aktivitäten & Timeline</span>
      </div>
      <p style={{fontSize:11,color:C.t2,lineHeight:1.55,margin:0,maxWidth:620}}>Hier entsteht die Aktivitätschronik: Anrufe, E-Mails, Meetings und Aufgaben — verknüpft mit Kontakten, Unternehmen und Deals (inkl. Erinnerungen).</p>
    </div>
  );
}

function crmCompanyById(s,id){return(s.companies||[]).find(c=>c.id===id);}
function crmContactById(s,id){return(s.contacts||[]).find(c=>c.id===id);}
function crmContactDisplay(c){if(!c)return"";const n=[c.firstName,c.lastName].filter(Boolean).join(" ").trim();return n||c.email||"—";}
function crmDealCompanyLabel(d,s){const co=crmCompanyById(s,d.companyId);return co?.name||d.co||"";}
function crmDealContactLabel(d,s){const ct=crmContactById(s,d.contactId);return ct?crmContactDisplay(ct):d.contact||"";}

function KpiTile({k,onClick,showSource,sparkW=64,sparkH=22}){
  const good=kpiIsGood(k);
  const bw=kpiBarWidth(k);
  const valColor=k.id==="avgnet"?(k.v>=0?C.g8:C.r8):C.t;
  return (
    <button type="button" className="lp-kpi-tile" onClick={onClick}>
      <div className="lp-kpi-top">
        <span className="lp-kpi-name">{k.n}</span>
        {k.history?.length>=2&&<span className="lp-kpi-spark"><Spark data={k.history} w={sparkW} h={sparkH}/></span>}
      </div>
      <div className="lp-kpi-value" style={{color:valColor}}>{kpiPrimaryDisplay(k)}</div>
      <div className="lp-kpi-meter">
        <div className="lp-kpi-barcell">{bw!=null?<Bar value={bw} h={6} track="soft" color={good?C.g8:C.a8}/>:<div className="lp-kpi-barph"/>}</div>
        <span className="lp-kpi-trend">{k.trend}</span>
      </div>
      {showSource&&k.src&&<p className="lp-kpi-src">{k.src}</p>}
    </button>
  );
}

function monthWeekFlow(s,proj,mIdx){
  const month=proj.months?.[mIdx];
  if(!month) return null;
  const teamBase=(s.team||[]).reduce((a,t)=>a+(t.cost||0)*(t.cnt||1),0);
  let hiresBase=0;
  (s.hires||[]).forEach(h=>{
    if(h.on&&mIdx>=h.mo){
      hiresBase+=(h.cost||0);
    }
  });
  const fixedBase=(s.costs||[]).reduce((a,c)=>a+(c.amt||0),0);
  const baseOut=(teamBase+hiresBase+fixedBase)/4;
  const weeks=[1,2,3,4].map(w=>({w,in:Math.round((month.mrr||0)/4),out:Math.round(baseOut),notes:[]}));
  (s.deals||[]).filter(d=>!d.wi||s.wiMode).forEach(d=>{
    (d.pay||[]).forEach(p=>{if(p.mo===mIdx){const w=clampW(p.week)-1;const v=(p.amt||0)*((d.prob||0)/100);weeks[w].in+=Math.round(v);weeks[w].notes.push(`Deal: ${d.name||"?"}`);}});
    (d.proc||[]).forEach(p=>{if(p.mo===mIdx){const w=clampW(p.week)-1;const v=(p.cost||0)*((d.prob||0)/100);weeks[w].out+=Math.round(v);}});
  });
  (s.projects||[]).filter(p=>!p.wi||s.wiMode).forEach(pr=>{
    (pr.revenue||[]).forEach(r=>{if(r.mo===mIdx){const w=clampW(r.week)-1;weeks[w].in+=Math.round(r.amt||0);weeks[w].notes.push(`Projekt: ${pr.name||"?"}`);}});
    (pr.tasks||[]).forEach(t=>(t.proc||[]).forEach(p=>{if(p.mo===mIdx){const w=clampW(p.week)-1;weeks[w].out+=Math.round(p.cost||0);}}));
  });
  if(s.wiMode){
    const wx=wiBlendCashForMonth(mIdx,s);
    if(wx.rev>0||wx.proc>0){
      const rv=Math.round(wx.rev/4), pv=Math.round(wx.proc/4);
      weeks.forEach(wk=>{wk.in+=rv;wk.out+=pv;wk.notes.push("Plan-Zusatz (Was-wäre-wenn)");});
    }
  }
  (s.rounds||[]).forEach(r=>{if(r.mo===mIdx&&r.mo>=0){const w=clampW(r.week)-1;const v=(r.amt||0)*((r.prob||0)/100);weeks[w].in+=Math.round(v);weeks[w].notes.push(`Funding: ${r.name||"Runde"}`);}});
  let cash=mIdx===0?(s.cash||0):(proj.months?.[mIdx-1]?.cash??(s.cash||0));
  const out=weeks.map(w=>{
    const net=w.in-w.out;
    cash+=net;
    return {...w,net,cash:Math.round(cash)};
  });
  return out;
}

/** Eine Zeitreihe pro Woche (gleiche Logik wie Wochen-Drilldown im Cashflow-Reiter). */
function weeklyCashSeries(s,proj){
  if(!s||!proj?.months?.length) return [];
  const out=[];
  for(let mIdx=0;mIdx<proj.months.length;mIdx++){
    const weeks=monthWeekFlow(s,proj,mIdx);
    if(!weeks?.length) continue;
    const monthLabel=proj.months[mIdx].label||mL(mIdx,s.sy,s.sm);
    const shortMonth=proj.months[mIdx].short||mS(mIdx,s.sm);
    weeks.forEach(wk=>{
      out.push({
        ...wk,
        monthIdx:mIdx,
        total:wk.out,
        totalIn:wk.in,
        fi:0,
        short:`${shortMonth}·W${wk.w}`,
        label:`${monthLabel} · Woche ${wk.w}`,
        net:wk.net,
        cash:wk.cash,
      });
    });
  }
  return out;
}

function capacitySignals(s){
  const horizon=3;
  const roleHours={};
  const addWindowHours=(who,totalHours,start,end)=>{
    const dur=Math.max(1,(end??0)-(start??0));
    const overlapStart=Math.max(0,start??0);
    const overlapEnd=Math.min(horizon,end??0);
    const overlap=Math.max(0,overlapEnd-overlapStart);
    if(overlap<=0) return;
    roleHours[who]=(roleHours[who]||0)+((totalHours||0)*(overlap/dur));
  };
  (s.projects||[]).filter(p=>!p.wi||s.wiMode).forEach(pr=>(pr.tasks||[]).forEach(t=>addWindowHours(t.owner,t.h,t.s,t.e)));
  (s.deals||[]).filter(d=>!d.wi||s.wiMode).forEach(d=>(d.work||[]).forEach(w=>addWindowHours(w.who,w.h,w.s,w.e)));
  if(s.wiMode){
    const bb=mergeWiProjectBlend(s.wiProjectBlend);
    const mh=Math.max(0,Number(bb.monthlyHoursExtra)||0);
    if(mh>0){
      const {from,to}=wiBlendSpan(bb,s);
      const hSum=wiBlendWeightedMonthlySum(s,mh);
      if(hSum>0) addWindowHours(wiBlendCapacityOwner(s),hSum,from,to+1);
    }
  }
  const signals=(s.team||[]).map(t=>{
    const planned=memberKey(t)===t.role?(roleHours[t.role]||0):((roleHours[memberKey(t)]||0)+(roleHours[t.role]||0));
    const cap=effectiveWeeklyHours(t)*4.33*horizon*(t.cnt||1);
    const util=cap>0?Math.round(planned/cap*100):0;
    const extraFte=cap>0&&planned>cap?Math.ceil((planned-cap)/(effectiveWeeklyHours(t)*4.33*horizon||1)):0;
    return {role:t.role,planned,cap,util,extraFte};
  });
  return {
    immediate:signals.filter(x=>x.util>=95),
    soon:signals.filter(x=>x.util>=80&&x.util<95),
    ok:signals.filter(x=>x.util<80),
  };
}

function memberCapacityDetails(s,t){
  const personId=memberKey(t);
  const horizon=3;
  const yearly=12;
  const monthlyAvail=effectiveWeeklyHours(t)*4.33*(t.cnt||1);
  const horizonAvail=monthlyAvail*horizon;
  const deals=(s.deals||[]).filter(d=>!d.wi||s.wiMode).flatMap(d=>(d.work||[]).filter(w=>w.who===personId||w.who===t.role).map(w=>({...w,kind:"deal"})));
  const projects=(s.projects||[]).filter(p=>!p.wi||s.wiMode).flatMap(p=>(p.tasks||[]).filter(tsk=>tsk.owner===personId||tsk.owner===t.role).map(tsk=>({h:tsk.h,s:tsk.s,e:tsk.e,kind:"project"})));
  const inHorizon=(w)=>Math.max(0,Math.min(horizon,w.e||0)-Math.max(0,w.s||0));
  const dealH=deals.reduce((a,w)=>{const dur=Math.max(1,(w.e||0)-(w.s||0));return a+((w.h||0)*(inHorizon(w)/dur));},0);
  let projH=projects.reduce((a,w)=>{const dur=Math.max(1,(w.e||0)-(w.s||0));return a+((w.h||0)*(inHorizon(w)/dur));},0);
  const blendWorks=[];
  if(s.wiMode){
    const bb=mergeWiProjectBlend(s.wiProjectBlend);
    const mh=Math.max(0,Number(bb.monthlyHoursExtra)||0);
    if(mh>0){
      const who=wiBlendCapacityOwner(s);
      if(who===personId||who===t.role){
        const {from,to}=wiBlendSpan(bb,s);
        const hSum=wiBlendWeightedMonthlySum(s,mh);
        if(hSum>0){
          const bw={h:hSum,s:from,e:to+1,kind:"blend"};
          blendWorks.push(bw);
          const dur=Math.max(1,(bw.e||0)-(bw.s||0));
          projH+=(bw.h||0)*(inHorizon(bw)/dur);
        }
      }
    }
  }
  const planned=dealH+projH;
  const overtime=Math.max(0,planned-horizonAvail);
  const util=horizonAvail>0?Math.round((planned/horizonAvail)*100):0;
  const free=Math.max(0,Math.round(horizonAvail-planned));
  const monthlyLoad=Array.from({length:yearly},()=>0);
  [...deals,...projects,...blendWorks].forEach(w=>{
    const s0=Math.max(0,Math.min(yearly-1,w.s||0));
    const e0=Math.max(s0+1,Math.min(yearly,w.e||s0+1));
    const dur=Math.max(1,e0-s0);
    for(let m=s0;m<e0;m++) monthlyLoad[m]+=((w.h||0)/dur);
  });
  const monthUtil=monthlyLoad.map(h=>monthlyAvail>0?Math.round((h/monthlyAvail)*100):0);
  const action=util>=100?"Sofort entlasten/Hiring":util>=85?"Priorisieren + Hiring vorbereiten":util>=70?"Plan beobachten":"Kapazität ok";
  return {workH:Math.round(planned),overtimeH:Math.round(overtime),planned:Math.round(planned),horizonAvail:Math.round(horizonAvail),util,free,monthUtil,action};
}

function capacityCalendarMonth(s,monthIdx){
  const weeks=4,days=7;
  const labels=["Mo","Di","Mi","Do","Fr","Sa","So"];
  const rows=Array.from({length:weeks},()=>Array.from({length:days},()=>({total:0,members:[]})));
  (s.team||[]).forEach(t=>{
    const wd=t.workdays||[1,1,1,1,1,0,0];
    const active=wd.reduce((a,v)=>a+(Number(v)||0),0)||1;
    const weekly=effectiveWeeklyHours(t)*(t.cnt||1);
    for(let w=0;w<weeks;w++){
      for(let d=0;d<days;d++){
        const factor=Math.max(0,Math.min(1,Number(wd[d])||0));
        const h=Math.round((weekly*(factor/active))*10)/10;
        if(h>0){
          rows[w][d].members.push({name:memberKey(t),role:t.role,hours:h});
          rows[w][d].total=Math.round((rows[w][d].total+h)*10)/10;
        }
      }
    }
  });
  return {rows,labels,monthLabel:mL(monthIdx,s.sy,s.sm)};
}

/* ── interactive chart ── */
function CashChart({data,height=200}){
  const ref=useRef(null);const [hover,setHover]=useState(null);const [tipPos,setTipPos]=useState({x:8,y:8});
  useEffect(()=>{
    const c=ref.current;if(!c)return;
    const ctx=c.getContext("2d");const dpr=window.devicePixelRatio||2;
    const w=c.width=c.offsetWidth*dpr;const h2=c.height=height*dpr;
    ctx.scale(dpr,dpr);const cw=w/dpr,ch=h2/dpr;
    const pad={t:20,r:16,b:28,l:52};const pw=cw-pad.l-pad.r,ph=ch-pad.t-pad.b;
    const dk=window.matchMedia("(prefers-color-scheme:dark)").matches;
    const tc=dk?"rgba(255,255,255,0.45)":"rgba(15,23,42,0.5)";
    if(!data.length){
      ctx.clearRect(0,0,cw,ch);
      ctx.fillStyle=tc;ctx.font="11px sans-serif";ctx.textAlign="center";ctx.fillText("Keine Cash-Daten",cw/2,ch/2);
      return;
    }
    const allV=[...data.map(d=>d.cash),...data.map(d=>d.total),...data.map(d=>d.totalIn)];
    const minV=Math.min(...allV,0)*1.1;const maxV=Math.max(...allV)*1.1;const range=maxV-minV||1;
    ctx.clearRect(0,0,cw,ch);
    const gc=dk?"rgba(255,255,255,0.08)":"rgba(15,23,42,0.08)";
    const accent=dk?"#60A5FA":"#2563EB";
    const danger=dk?"rgba(248,113,113,0.4)":"rgba(220,38,38,0.24)";
    const income=dk?"rgba(34,197,94,0.42)":"rgba(22,163,74,0.24)";
    for(let i=0;i<=4;i++){const y=pad.t+ph*(1-i/4);ctx.strokeStyle=gc;ctx.lineWidth=0.5;ctx.beginPath();ctx.moveTo(pad.l,y);ctx.lineTo(pad.l+pw,y);ctx.stroke();ctx.fillStyle=tc;ctx.font="9px sans-serif";ctx.textAlign="right";ctx.fillText(fE(minV+range*i/4),pad.l-4,y+3);}
    const zY=pad.t+ph*(1-(0-minV)/range);const gap=pw/data.length;
    const bW=Math.min(Math.max(gap*0.36,1.2),Math.max(4,data.length>48?3:5));
    data.forEach((d,i)=>{const x=pad.l+i*gap;
      ctx.fillStyle=danger;ctx.fillRect(x,zY,bW,Math.abs(d.total/range*ph));
      ctx.fillStyle=income;const rH=Math.abs(d.totalIn/range*ph);ctx.fillRect(x+bW+1,zY-rH,bW,rH);
      if(d.fi>0){ctx.fillStyle=dk?"rgba(55,138,221,0.5)":"rgba(55,138,221,0.35)";ctx.fillRect(x+bW+1,zY-rH-Math.abs(d.fi/range*ph)-1,bW,Math.abs(d.fi/range*ph));}
    });
    // cash area
    ctx.beginPath();
    data.forEach((d,i)=>{const x=pad.l+i*gap+bW;const y=pad.t+ph*(1-(d.cash-minV)/range);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});
    ctx.lineTo(pad.l+(data.length-1)*gap+bW,pad.t+ph);
    ctx.lineTo(pad.l,pad.t+ph);
    ctx.closePath();
    const grad=ctx.createLinearGradient(0,pad.t,0,pad.t+ph);
    grad.addColorStop(0,dk?"rgba(96,165,250,0.26)":"rgba(37,99,235,0.18)");
    grad.addColorStop(1,dk?"rgba(96,165,250,0.02)":"rgba(37,99,235,0.01)");
    ctx.fillStyle=grad;ctx.fill();
    ctx.beginPath();ctx.strokeStyle=accent;ctx.lineWidth=2.2;ctx.lineJoin="round";
    data.forEach((d,i)=>{const x=pad.l+i*gap+bW;const y=pad.t+ph*(1-(d.cash-minV)/range);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();
    const ri=data.findIndex(d=>d.cash<=0);
    if(ri>0){const rx=pad.l+ri*gap;ctx.strokeStyle="#E24B4A";ctx.lineWidth=1.5;ctx.setLineDash([4,3]);ctx.beginPath();ctx.moveTo(rx,pad.t);ctx.lineTo(rx,pad.t+ph);ctx.stroke();ctx.setLineDash([]);}
    const step=Math.max(1,Math.ceil(data.length/16));
    data.forEach((d,i)=>{if(i%step===0){ctx.fillStyle=tc;ctx.font="9px sans-serif";ctx.textAlign="center";ctx.fillText(d.short,pad.l+i*gap+bW,ch-pad.b+12);}});
    if(hover!==null&&hover<data.length){const hx=pad.l+hover*gap+bW;ctx.strokeStyle=dk?"rgba(255,255,255,0.34)":"rgba(15,23,42,0.18)";ctx.lineWidth=1;ctx.setLineDash([]);ctx.beginPath();ctx.moveTo(hx,pad.t);ctx.lineTo(hx,pad.t+ph);ctx.stroke();
      const hy=pad.t+ph*(1-(data[hover].cash-minV)/range);ctx.beginPath();ctx.arc(hx,hy,4.5,0,Math.PI*2);ctx.fillStyle=accent;ctx.fill();ctx.strokeStyle="#fff";ctx.lineWidth=1.5;ctx.stroke();}
    ctx.font="9px sans-serif";ctx.textAlign="left";ctx.setLineDash([]);
    [["\u25A0",danger,"Kosten",pad.l],["\u25A0",income,"Einnahmen",pad.l+62],["\u25A0","rgba(55,138,221,0.5)","Funding",pad.l+136],["\u2014",accent,"Cash",pad.l+198]].forEach(([ic,cl,lb,x])=>{ctx.fillStyle=cl;ctx.fillText(`${ic} ${lb}`,x,12);});
  },[data,height,hover]);
  const onMove=useCallback(e=>{const c=ref.current;if(!c||!data.length)return;const rect=c.getBoundingClientRect();const x=e.clientX-rect.left;const y=e.clientY-rect.top;const pad=52;const pw=rect.width-pad-16;const gap=pw/data.length;const idx=Math.floor((x-pad)/gap);if(idx>=0&&idx<data.length){setHover(idx);setTipPos({x:Math.min(rect.width-156,Math.max(8,x+10)),y:Math.min(rect.height-96,Math.max(8,y-8))});}else setHover(null);},[data]);
  return <div style={{position:"relative"}}>
    <canvas ref={ref} style={{width:"100%",height,display:"block",cursor:"crosshair"}} onMouseMove={onMove} onMouseLeave={()=>setHover(null)}/>
    {hover!==null&&data[hover]&&<div style={{position:"absolute",left:tipPos.x,top:tipPos.y,background:C.bg,border:`1px solid ${C.b}`,borderRadius:10,padding:"7px 10px",fontSize:10,pointerEvents:"none",minWidth:145,boxShadow:"0 8px 20px rgba(0,0,0,0.12)"}}>
      <div style={{fontWeight:500,marginBottom:2}}>{data[hover].label}</div>
      <div style={{color:C.g8}}>Einnahmen: {fE(data[hover].totalIn)}</div>
      <div style={{color:C.r8}}>Kosten: {fE(data[hover].total)}</div>
      <div style={{color:C.bl8}}>Cash: {fE(data[hover].cash)}</div>
      {data[hover].fi>0&&<div style={{color:C.p8}}>Funding: {fE(data[hover].fi)}</div>}
      <div style={{color:data[hover].net>=0?C.g8:C.r8,fontWeight:500}}>Netto: {fE(data[hover].net)}</div>
    </div>}
  </div>;
}

/* ── risk matrix ── */
function RiskMatrix({risks}){
  const [hover,setHover]=useState(null);
  const cellRisks=(sev,lik)=>(risks||[]).filter(r=>r.sev===sev&&r.lik===lik);
  return <div style={{maxWidth:520}}>
    <div style={{display:"grid",gridTemplateColumns:"28px repeat(5,minmax(0,1fr))",gap:4,marginBottom:4}}>
      <div />
      {[1,2,3,4,5].map(i=><div key={`hx-${i}`} style={{textAlign:"center",fontSize:9,color:C.t3,fontWeight:600}}>S{i}</div>)}
      {[5,4,3,2,1].map(lik=><Fragment key={`row-${lik}`}>
        <div style={{fontSize:9,color:C.t3,textAlign:"right",lineHeight:"34px",fontWeight:600}}>L{lik}</div>
        {[1,2,3,4,5].map(sev=>{const sc=sev*lik;const ms=cellRisks(sev,lik);const active=hover&&hover.sev===sev&&hover.lik===lik;const bg=sc>=15?"rgba(226,75,74,0.18)":sc>=8?"rgba(186,117,23,0.12)":"rgba(99,153,34,0.08)";const br=sc>=15?C.r8:sc>=8?C.a8:C.g8;return <div key={`c-${lik}-${sev}`} onMouseEnter={()=>setHover({sev,lik})} onMouseLeave={()=>setHover(null)} style={{minHeight:34,background:bg,border:`1px solid ${active?br:C.b}`,borderRadius:6,display:"flex",alignItems:"center",justifyContent:"center",position:"relative",cursor:"pointer",boxShadow:active?"0 0 0 1px rgba(0,0,0,.04)":"none"}}>
          <span style={{fontSize:9,fontWeight:700,color:br}}>{ms.length||0}</span>
          {ms.length>0&&<div style={{position:"absolute",right:4,top:3,width:6,height:6,borderRadius:"50%",background:br}}/>}
        </div>;})}
      </Fragment>)}
    </div>
    <div style={{display:"flex",justifyContent:"space-between",fontSize:9,color:C.t3,marginBottom:6}}><span>Severity →</span><span>↑ Likelihood</span></div>
    <div style={{display:"flex",gap:8,flexWrap:"wrap",fontSize:9,color:C.t2,marginBottom:6}}>
      <Badge color="green">Niedrig (&lt;8)</Badge><Badge color="amber">Mittel (8-14)</Badge><Badge color="red">Hoch (≥15)</Badge>
    </div>
    <div style={{border:`1px solid ${C.b}`,borderRadius:8,padding:"6px 8px",minHeight:48,background:C.bg2}}>
      {!hover&&<div style={{fontSize:9,color:C.t3}}>Hover auf ein Feld für Details (Anzahl + Risiken).</div>}
      {hover&&(()=>{const ms=cellRisks(hover.sev,hover.lik);const sc=hover.sev*hover.lik;return <div>
        <div style={{fontSize:9,fontWeight:700,marginBottom:3}}>S{hover.sev} × L{hover.lik} = {sc} · {ms.length} Risiken</div>
        {ms.length===0&&<div style={{fontSize:9,color:C.t3}}>Keine Risiken in diesem Feld.</div>}
        {ms.slice(0,5).map((r,i)=><div key={r.id||i} style={{fontSize:9,color:C.t2,padding:"1px 0"}}>{r.n}</div>)}
        {ms.length>5&&<div style={{fontSize:9,color:C.t3}}>+{ms.length-5} weitere</div>}
      </div>;})()}
    </div>
  </div>;
}

/* ── main app ── */
const TABS=[{id:"dash",l:"Dashboard"},{id:"kpi",l:"KPIs"},{id:"cash",l:"Cashflow"},{id:"sales",l:"Sales"},{id:"buy",l:"Einkauf"},{id:"cap",l:"Mitarbeitende"},{id:"proj",l:"Projekte"},{id:"fund",l:"Finanzierung"},{id:"risk",l:"Risiken"},{id:"ai",l:"AI Copilot"},{id:"survey",l:"Umfragen"},{id:"onedrive",l:"OneDrive"},{id:"set",l:"Settings"}];
const CAP_TABS=[{id:"people",l:"Mitarbeitende"},{id:"capacity",l:"Kapazität"},{id:"hours",l:"Arbeitszeiten"}];
const CASH_TABS=[{id:"plan",l:"Übersicht"},{id:"exp",l:"Ausgaben"},{id:"inc",l:"Einnahmen"},{id:"ledger",l:"Kontobewegungen"}];
const SALES_TABS=[{id:"pipeline",l:"Pipeline"},{id:"contacts",l:"Kontakte"},{id:"companies",l:"Unternehmen"},{id:"activities",l:"Aktivitäten"}];
const BUY_TABS=[{id:"overview",l:"Übersicht"},{id:"req",l:"Anforderung"},{id:"orders",l:"Einkauf"},{id:"receipt",l:"Eingang & Rechnung"},{id:"suppliers",l:"Lieferanten"}];
const BUY_STATUS_OPTIONS=[...PURCHASE_ORDER_STATUS_OPTIONS];
const PROC_HEADERS=["purchase_no","project_id","project_name","supplier","description","amount","currency","purchased_at","where_bought","status","delivery_date","confirmed_by","notes"];
const PROC_AUDIT_HEADERS=PURCHASING_AUDIT_HEADERS;
const REQ_STATUS_OPTIONS=[...PURCHASE_REQUEST_STATUS_OPTIONS];
const REQ_HEADERS=["req_no","project_id","project_name","title","description","estimated_amount","currency","needed_by","requester","status","reviewer","review_comment","approved_at","created_at"];
const SUPPLIER_HEADERS=["supplier_no","name","status","contact","email","phone","payment_terms","notes","created_at"];
const INVOICE_HEADERS=["invoice_no","purchase_no","project_id","supplier","invoice_amount","currency","invoice_date","due_date","payment_status","deviation_amount","match_status","notes","created_at"];
const PROJECT_CATEGORIES=["Produkt","Kunde","Intern","Operations","Forschung"];
const PROJECT_STREAMS=["Mechanik","Elektrik","Software","Integration","Inbetriebnahme","Einkauf","Management"];
function getProjectStreams(pr){
  const custom=(pr?.customStreams||[]).map(x=>`${x}`.trim()).filter(Boolean);
  return [...new Set([...PROJECT_STREAMS,...custom])];
}

export default function App(){
  const [s,setS]=useState(null);const [tab,setTab]=useState("dash");const [loading,setLd]=useState(true);const [modal,setModal]=useState(null);const [catOpen,setCatOpen]=useState(null);const [capTab,setCapTab]=useState("people");const [projTabs,setProjTabs]=useState({});const [deptOpen,setDeptOpen]=useState({});const [capMonth,setCapMonth]=useState(0);const [capWeek,setCapWeek]=useState(0);const [capDay,setCapDay]=useState(0);const [projView,setProjView]=useState({});const [projEditTab,setProjEditTab]=useState({}); const [projComplexity,setProjComplexity]=useState({});const [expertSim,setExpertSim]=useState({});
  const [cashSubTab,setCashSubTab]=useState("plan");
  const [salesSubTab,setSalesSubTab]=useState("pipeline");
  const [buySubTab,setBuySubTab]=useState("overview");
  const [session,setSession]=useState(null);
  const [authLoading,setAuthLoading]=useState(true);
  const [authBusy,setAuthBusy]=useState(false);
  const [authMode,setAuthMode]=useState("login");
  const [isRecoveryFlow,setIsRecoveryFlow]=useState(false);
  const [authEmail,setAuthEmail]=useState("");
  const [authPassword,setAuthPassword]=useState("");
  const [authPassword2,setAuthPassword2]=useState("");
  const [authInfo,setAuthInfo]=useState("");
  const [authErr,setAuthErr]=useState("");
  const [profileLoading,setProfileLoading]=useState(true);
  const [adminUsers,setAdminUsers]=useState([]);
  const [adminLoading,setAdminLoading]=useState(false);
  const [adminErr,setAdminErr]=useState("");
  const [adminBusyUser,setAdminBusyUser]=useState("");
  const [adminPermUserId,setAdminPermUserId]=useState("");
  const [adminPermDraft,setAdminPermDraft]=useState({...DEFAULT_EMPLOYEE_PERMS});
  const [inviteEmail,setInviteEmail]=useState("");
  const [inviteName,setInviteName]=useState("");
  const [inviteRole,setInviteRole]=useState(ROLE_MITARBEITEND);
  const [inviteBusy,setInviteBusy]=useState(false);
  const [inviteMsg,setInviteMsg]=useState("");
  const [directoryRows,setDirectoryRows]=useState([]);
  const [directoryLoading,setDirectoryLoading]=useState(false);
  const [directoryErr,setDirectoryErr]=useState("");
  const [dirForm,setDirForm]=useState({id:"",full_name:"",email:"",job_title:"",department:DEPARTMENT_OPTIONS[1],weekly_hours:40,monthly_cost:5000,active:true});
  const [dirBusy,setDirBusy]=useState(false);
  const [procPurchases,setProcPurchases]=useState([]);
  const [procLoading,setProcLoading]=useState(false);
  const [procErr,setProcErr]=useState("");
  const [procMsg,setProcMsg]=useState("");
  const [procForm,setProcForm]=useState({project_id:"",supplier:"",description:"",amount:0,currency:"EUR",purchased_at:todayIsoDate(),where_bought:"",status:"bestellt",delivery_date:"",confirmed_by:"",notes:""});
  const [procBusy,setProcBusy]=useState(false);
  const [procSearch,setProcSearch]=useState("");
  const [procStatusFilter,setProcStatusFilter]=useState("alle");
  const [reqRows,setReqRows]=useState([]);
  const [reqLoading,setReqLoading]=useState(false);
  const [reqErr,setReqErr]=useState("");
  const [reqMsg,setReqMsg]=useState("");
  const [reqBusy,setReqBusy]=useState(false);
  const [reqSearch,setReqSearch]=useState("");
  const [reqStatusFilter,setReqStatusFilter]=useState("alle");
  const [reqForm,setReqForm]=useState({project_id:"",title:"",description:"",estimated_amount:0,currency:"EUR",needed_by:todayIsoDate()});
  const [supplierRows,setSupplierRows]=useState([]);
  const [supplierLoading,setSupplierLoading]=useState(false);
  const [supplierErr,setSupplierErr]=useState("");
  const [supplierMsg,setSupplierMsg]=useState("");
  const [supplierBusy,setSupplierBusy]=useState(false);
  const [supplierSearch,setSupplierSearch]=useState("");
  const [supplierForm,setSupplierForm]=useState({name:"",status:"aktiv",contact:"",email:"",phone:"",payment_terms:"30 Tage",notes:""});
  const [invRows,setInvRows]=useState([]);
  const [invLoading,setInvLoading]=useState(false);
  const [invErr,setInvErr]=useState("");
  const [invMsg,setInvMsg]=useState("");
  const [invBusy,setInvBusy]=useState(false);
  const [invForm,setInvForm]=useState({purchase_no:"",invoice_amount:0,currency:"EUR",invoice_date:todayIsoDate(),due_date:"",payment_status:"offen",notes:""});
  const [receiptPurchaseNo,setReceiptPurchaseNo]=useState("");
  const [receiptStatus,setReceiptStatus]=useState("erhalten");
  const [procAuditRows,setProcAuditRows]=useState([]);
  const [procAuditLoading,setProcAuditLoading]=useState(false);
  const [procAuditErr,setProcAuditErr]=useState("");
  const [exportBusy,setExportBusy]=useState(false);
  const [hardLoadFallback,setHardLoadFallback]=useState(false);

  const up=useCallback(fn=>{setS(prev=>{const n=JSON.parse(JSON.stringify(prev));fn(n);return n;});},[]);
  useEffect(()=>{
    let live=true;
    const timeoutMs=6000;
    const timeout=new Promise((_,reject)=>setTimeout(()=>reject(new Error("Supabase-Login Timeout")),timeoutMs));
    Promise.race([supabase.auth.getSession(),timeout]).then((res)=>{
      if(!live) return;
      const out=typeof res==="object"&&res?res:{};
      if(out.error) setAuthErr(out.error.message||"Session konnte nicht geladen werden.");
      setSession(out?.data?.session||null);
      setAuthLoading(false);
    }).catch(()=>{
      if(!live) return;
      setSession(null);
      setAuthErr("Login-Server nicht erreichbar. Bitte neu laden oder Internet/VPN pruefen.");
      setAuthLoading(false);
    });
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,nextSession)=>{
      setSession(nextSession||null);
    });
    return ()=>{live=false;subscription?.unsubscribe();};
  },[]);
  useEffect(()=>{
    if(typeof window==="undefined") return;
    const hash=window.location.hash||"";
    if(hash.includes("type=recovery")){
      setIsRecoveryFlow(true);
      setAuthMode("recovery");
      setAuthInfo("Bitte neues Passwort vergeben.");
      setAuthErr("");
    }
  },[]);
  useEffect(()=>{
    const timer=setTimeout(()=>{
      setHardLoadFallback(true);
      setAuthLoading(false);
      setProfileLoading(false);
      setLd(false);
      setS(prev=>prev||INIT);
      setAuthErr(prev=>prev||"Start hat zu lange gedauert. App wurde im Fallback-Modus geladen.");
    },9000);
    return ()=>clearTimeout(timer);
  },[]);
  useEffect(()=>{
    let live=true;
    async function syncProfileRole(){
      if(authMode==="recovery"||isRecoveryFlow){
        if(live) setProfileLoading(false);
        return;
      }
      if(!session?.user){
        if(live) setProfileLoading(false);
        return;
      }
      if(live) setProfileLoading(true);
      const fallbackName=(session.user.email||"Nutzer").split("@")[0];
      try{
        const profileReq=supabase.from(USER_PROFILE_TABLE).select("role,display_name,permissions").eq("user_id",session.user.id).maybeSingle();
        const timeout=new Promise((_,reject)=>setTimeout(()=>reject(new Error("profile-timeout")),5000));
        const res=await Promise.race([profileReq,timeout]);
        const {data:row,error}=res||{};
        if(error) throw error;
        let role=appRoleFromDb(row?.role);
        let displayName=(row?.display_name||"").trim()||fallbackName;
        let userPerms=normalizedPerms(row?.permissions,role);
        if(!row){
          const {error:insertError}=await supabase.from(USER_PROFILE_TABLE).insert({
            user_id:session.user.id,
            email:session.user.email||"",
            role:"mitarbeiter",
            display_name:displayName,
            permissions:{...DEFAULT_EMPLOYEE_PERMS},
          });
          if(insertError) throw insertError;
          role=ROLE_MITARBEITEND;
          userPerms={...DEFAULT_EMPLOYEE_PERMS};
        }
        setS(prev=>{
          if(!prev) return prev;
          const n=JSON.parse(JSON.stringify(prev));
          n.userRole=role;
          n.currentUser=displayName;
          n.userPerms=userPerms;
          return n;
        });
        if(live) setAuthErr("");
      }catch(e){
        // Fallback bleibt sicher auf Mitarbeiter, falls Profile-Tabelle noch fehlt.
        setS(prev=>{
          if(!prev) return prev;
          const n=JSON.parse(JSON.stringify(prev));
          n.userRole=ROLE_MITARBEITEND;
          n.currentUser=fallbackName;
          n.userPerms={...DEFAULT_EMPLOYEE_PERMS};
          return n;
        });
        if(live) setAuthErr("Rollenprofil fehlt/inkompatibel. Bitte SQL-Migration fuer user_profiles ausfuehren.");
      }
      if(live) setProfileLoading(false);
    }
    syncProfileRole();
    return ()=>{live=false;};
  },[session?.user?.id,session?.user?.email,authMode,isRecoveryFlow]);
  useEffect(()=>{(async()=>{
    try{
      const hasStorage=typeof window!=="undefined"&&window.storage&&typeof window.storage.get==="function";
      if(!hasStorage){setS(INIT);return;}
      const timeout=new Promise((_,reject)=>setTimeout(()=>reject(new Error("storage-timeout")),1800));
      const r=await Promise.race([window.storage.get("lp-v5"),timeout]);
      if(r?.value){
        const parsed=JSON.parse(r.value);
        if(!Array.isArray(parsed.companies))parsed.companies=JSON.parse(JSON.stringify(INIT.companies||[]));
        if(!Array.isArray(parsed.contacts))parsed.contacts=JSON.parse(JSON.stringify(INIT.contacts||[]));
        parsed.demoPerms=typeof parsed.demoPerms==="object"&&parsed.demoPerms?{...DEFAULT_DEMO_PERMS,...parsed.demoPerms}:{...DEFAULT_DEMO_PERMS};
        parsed.wiProjectBlend=mergeWiProjectBlend(parsed.wiProjectBlend);
        setS(parsed);
      }else setS(INIT);
    }catch(e){setS(INIT);}
    setLd(false);
  })();},[]);
  useEffect(()=>{if(!s||loading)return;if(s.userRole===ROLE_DEMO&&!demoPermOn(s,"wiMode")&&s.wiMode)up(x=>{x.wiMode=false;});},[s,loading,up]);
  useEffect(()=>{if(!s||loading)return;if(!roleTabVisible(s,tab)){const f=TABS.find(t=>roleTabVisible(s,t.id));if(f)setTab(f.id);}},[s,tab,loading]);
  useEffect(()=>{if(!s||loading)return;const t=setTimeout(async()=>{try{await window.storage.set("lp-v5",JSON.stringify(s));}catch(e){}},500);return ()=>clearTimeout(t);},[s,loading]);
  const loadAdminUsers=useCallback(async()=>{
    if(!session?.user||s?.userRole!==ROLE_LEITUNG) return;
    setAdminLoading(true);
    setAdminErr("");
    const {data,error}=await supabase.from(USER_PROFILE_TABLE).select("user_id,email,display_name,role,permissions,created_at").order("created_at",{ascending:true});
    if(error){
      setAdminErr(error.message||"Nutzer konnten nicht geladen werden.");
      setAdminUsers([]);
    }else{
      setAdminUsers(Array.isArray(data)?data:[]);
    }
    setAdminLoading(false);
  },[session?.user,s?.userRole]);
  useEffect(()=>{
    if(tab==="set"&&s?.userRole===ROLE_LEITUNG) loadAdminUsers();
  },[tab,s?.userRole,loadAdminUsers]);
  const changeAdminRole=useCallback(async(userId,nextRole)=>{
    if(!userId||!nextRole||s?.userRole!==ROLE_LEITUNG) return;
    setAdminBusyUser(userId);
    setAdminErr("");
    const dbRole=nextRole===ROLE_LEITUNG?"admin":"mitarbeiter";
    const nextPerms=normalizedPerms({},appRoleFromDb(dbRole));
    const {error}=await supabase.from(USER_PROFILE_TABLE).update({role:dbRole,permissions:nextPerms}).eq("user_id",userId);
    if(error){
      setAdminErr(error.message||"Rolle konnte nicht aktualisiert werden.");
    }else{
      setAdminUsers(prev=>(prev||[]).map(u=>u.user_id===userId?{...u,role:dbRole,permissions:nextPerms}:u));
      if(session?.user?.id===userId){
        setS(prev=>{
          if(!prev) return prev;
          const n=JSON.parse(JSON.stringify(prev));
          n.userRole=appRoleFromDb(dbRole);
          n.userPerms=nextPerms;
          return n;
        });
      }
    }
    setAdminBusyUser("");
  },[s?.userRole,session?.user?.id]);
  const saveAdminPerms=useCallback(async()=>{
    if(!adminPermUserId||s?.userRole!==ROLE_LEITUNG) return;
    setAdminBusyUser(adminPermUserId);
    setAdminErr("");
    const {error}=await supabase.from(USER_PROFILE_TABLE).update({permissions:adminPermDraft}).eq("user_id",adminPermUserId);
    if(error){
      setAdminErr(error.message||"Berechtigungen konnten nicht gespeichert werden.");
    }else{
      setAdminUsers(prev=>(prev||[]).map(u=>u.user_id===adminPermUserId?{...u,permissions:adminPermDraft}:u));
      if(session?.user?.id===adminPermUserId){
        setS(prev=>{
          if(!prev) return prev;
          const n=JSON.parse(JSON.stringify(prev));
          n.userPerms=adminPermDraft;
          return n;
        });
      }
    }
    setAdminBusyUser("");
  },[adminPermUserId,adminPermDraft,s?.userRole,session?.user?.id]);
  const sendInvite=useCallback(async()=>{
    if(s?.userRole!==ROLE_LEITUNG||inviteBusy) return;
    const email=inviteEmail.trim();
    if(!email){setInviteMsg("Bitte E-Mail eintragen.");return;}
    setInviteBusy(true);
    setInviteMsg("");
    const {error}=await supabase.auth.signInWithOtp({
      email,
      options:{shouldCreateUser:true,emailRedirectTo:window.location.origin},
    });
    if(error){
      setInviteMsg(`Einladung fehlgeschlagen: ${error.message}`);
    }else{
      setInviteMsg(`Einladung an ${email} gesendet. Rolle danach im Panel setzen: ${inviteRole}.`);
      setInviteEmail("");
      setInviteName("");
    }
    setInviteBusy(false);
  },[s?.userRole,inviteBusy,inviteEmail,inviteRole]);
  const loadDirectory=useCallback(async()=>{
    if(s?.userRole!==ROLE_LEITUNG) return;
    setDirectoryLoading(true);
    setDirectoryErr("");
    const {data,error}=await supabase.from(EMPLOYEE_DIRECTORY_TABLE).select("*").order("full_name",{ascending:true});
    if(error){
      setDirectoryRows([]);
      setDirectoryErr(error.message||"Mitarbeiter-Stammdaten konnten nicht geladen werden.");
    }else{
      setDirectoryRows(Array.isArray(data)?data:[]);
    }
    setDirectoryLoading(false);
  },[s?.userRole]);
  const saveDirectoryRow=useCallback(async()=>{
    if(s?.userRole!==ROLE_LEITUNG||dirBusy) return;
    const nm=(dirForm.full_name||"").trim();
    const em=(dirForm.email||"").trim();
    if(!nm||!em){
      setDirectoryErr("Bitte Name und E-Mail eintragen.");
      return;
    }
    setDirBusy(true);
    setDirectoryErr("");
    const payload={
      full_name:nm,
      email:em,
      job_title:(dirForm.job_title||"").trim(),
      department:(dirForm.department||DEPARTMENT_OPTIONS[1]).trim()||DEPARTMENT_OPTIONS[1],
      weekly_hours:Math.max(1,Number(dirForm.weekly_hours)||40),
      monthly_cost:Math.max(0,Number(dirForm.monthly_cost)||0),
      active:!!dirForm.active,
    };
    let error=null;
    if(dirForm.id){
      ({error}=await supabase.from(EMPLOYEE_DIRECTORY_TABLE).update(payload).eq("id",dirForm.id));
    }else{
      ({error}=await supabase.from(EMPLOYEE_DIRECTORY_TABLE).insert(payload));
    }
    if(error){
      setDirectoryErr(error.message||"Speichern fehlgeschlagen.");
    }else{
      setDirForm({id:"",full_name:"",email:"",job_title:"",department:DEPARTMENT_OPTIONS[1],weekly_hours:40,monthly_cost:5000,active:true});
      await loadDirectory();
    }
    setDirBusy(false);
  },[s?.userRole,dirBusy,dirForm,loadDirectory]);
  const deleteDirectoryRow=useCallback(async(row)=>{
    if(s?.userRole!==ROLE_LEITUNG||!row?.id) return;
    const label=(row.full_name||row.email||"diesen Eintrag").trim();
    if(!window.confirm(`Mitarbeiter "${label}" wirklich loeschen?`)) return;
    setDirBusy(true);
    setDirectoryErr("");
    const {error}=await supabase.from(EMPLOYEE_DIRECTORY_TABLE).delete().eq("id",row.id);
    if(error){
      setDirectoryErr(error.message||"Loeschen fehlgeschlagen.");
    }else{
      if(dirForm.id===row.id){
        setDirForm({id:"",full_name:"",email:"",job_title:"",department:DEPARTMENT_OPTIONS[1],weekly_hours:40,monthly_cost:5000,active:true});
      }
      await loadDirectory();
    }
    setDirBusy(false);
  },[s?.userRole,dirForm.id,loadDirectory]);
  const addDirectoryPersonToTeam=useCallback((row)=>{
    if(!row||!roleCanEdit(s)) return;
    const name=(row.full_name||"").trim();
    if(!name) return;
    up(x=>{
      if(!Array.isArray(x.team)) x.team=[];
      const exists=(x.team||[]).some(t=>(memberKey(t)||"").trim().toLowerCase()===name.toLowerCase()||((t.email||"").trim().toLowerCase()===String(row.email||"").trim().toLowerCase()));
      if(exists) return;
      x.team.push({
        id:gid(),
        name,
        role:(row.job_title||"Mitarbeiter").trim()||"Mitarbeiter",
        email:(row.email||"").trim(),
        cost:Math.max(0,Number(row.monthly_cost)||0),
        cnt:1,
        hw:Math.max(1,Number(row.weekly_hours)||40),
        dept:(row.department||"Team").trim()||"Team",
        workdays:[1,1,1,1,1,0,0],
      });
    });
  },[s,up]);
  useEffect(()=>{
    if(tab==="set"&&s?.userRole===ROLE_LEITUNG) loadDirectory();
  },[tab,s?.userRole,loadDirectory]);
  const loadProcurement=useCallback(async()=>{
    if(!session?.user) return;
    setProcLoading(true);
    setProcErr("");
    try{
      const rows=await purchasingExcelRepository.readPurchaseOrders();
      if(rows.length<=1){setProcPurchases([]);setProcLoading(false);return;}
      const header=(rows[0]||[]).map(x=>String(x||"").trim().toLowerCase());
      const idx=(k)=>header.indexOf(k);
      const mapped=rows.slice(1).filter(r=>Array.isArray(r)&&r.some(v=>String(v||"").trim()!=="")).map((r,i)=>({
        id:`excel-${i}`,
        excel_row:i+2,
        purchase_no:r[idx("purchase_no")]??"",
        project_id:r[idx("project_id")]??"",
        project_name:r[idx("project_name")]??"",
        supplier:r[idx("supplier")]??"",
        description:r[idx("description")]??"",
        amount:Number(r[idx("amount")]||0),
        currency:r[idx("currency")]||"EUR",
        purchased_at:r[idx("purchased_at")]||"",
        where_bought:r[idx("where_bought")]??"",
        status:r[idx("status")]||"offen",
        delivery_date:r[idx("delivery_date")]||"",
        confirmed_by:r[idx("confirmed_by")]||"",
        notes:r[idx("notes")]??"",
      })).sort((a,b)=>String(b.purchased_at).localeCompare(String(a.purchased_at)));
      setProcPurchases(mapped);
    }catch(e){
      setProcErr(e?.message||"Einkaufsdaten konnten nicht aus Excel geladen werden.");
      setProcPurchases([]);
    }
    setProcLoading(false);
  },[session?.user]);
  const createPurchase=useCallback(async()=>{
    if(!session?.user||procBusy) return;
    setProcBusy(true);
    setProcErr("");
    setProcMsg("");
    try{
      const res=await purchasingService.createPurchase(procForm,{
        user:{role:s?.userRole,userPerms:s?.userPerms,demoPerms:s?.demoPerms},
        actorId:s?.currentUser||session?.user?.email||"",
        projects:s?.projects||[],
      },{existingOrders:procPurchases||[],headers:PROC_HEADERS});
      const purchaseNo=res?.purchaseNo||"EK";
      setProcMsg(`Einkauf ${purchaseNo} angelegt.`);
      setProcForm(prev=>({...prev,supplier:"",description:"",amount:0,where_bought:"",status:"bestellt",delivery_date:"",confirmed_by:"",notes:""}));
      await loadProcurement();
    }catch(e){
      setProcErr(e?.message||"Einkauf konnte nicht in Excel geschrieben werden.");
    }
    setProcBusy(false);
  },[session?.user,procBusy,procForm,procPurchases,loadProcurement,s?.userRole,s?.userPerms,s?.demoPerms,s?.currentUser,s?.projects]);
  const loadRequisitions=useCallback(async()=>{
    if(!session?.user) return;
    setReqLoading(true);
    setReqErr("");
    try{
      const rows=await purchasingExcelRepository.readPurchaseRequests();
      if(rows.length<=1){setReqRows([]);setReqLoading(false);return;}
      const header=(rows[0]||[]).map(x=>String(x||"").trim().toLowerCase());
      const idx=(k)=>header.indexOf(k);
      const mapped=rows.slice(1).filter(r=>Array.isArray(r)&&r.some(v=>String(v||"").trim()!=="")).map((r,i)=>({
        id:`req-${i}`,
        excel_row:i+2,
        req_no:r[idx("req_no")]??"",
        project_id:r[idx("project_id")]??"",
        project_name:r[idx("project_name")]??"",
        title:r[idx("title")]??"",
        description:r[idx("description")]??"",
        estimated_amount:Number(r[idx("estimated_amount")]||0),
        currency:r[idx("currency")]||"EUR",
        needed_by:r[idx("needed_by")]||"",
        requester:r[idx("requester")]||"",
        status:r[idx("status")]||"Entwurf",
        reviewer:r[idx("reviewer")]||"",
        review_comment:r[idx("review_comment")]||"",
        approved_at:r[idx("approved_at")]||"",
        created_at:r[idx("created_at")]||"",
      })).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
      setReqRows(mapped);
    }catch(e){
      setReqErr(e?.message||"Bestellanforderungen konnten nicht geladen werden.");
      setReqRows([]);
    }
    setReqLoading(false);
  },[session?.user]);
  const createRequisition=useCallback(async(status="eingereicht")=>{
    if(!session?.user||reqBusy) return;
    setReqBusy(true);
    setReqErr("");
    setReqMsg("");
    try{
      const res=await purchasingService.createPurchaseRequest(reqForm,{
        user:{role:s?.userRole,userPerms:s?.userPerms,demoPerms:s?.demoPerms},
        actorId:s?.currentUser||session?.user?.email||"",
        projects:s?.projects||[],
      },{existingRequests:reqRows||[],headers:REQ_HEADERS,status});
      const reqNo=res?.reqNo||"BANF";
      setReqMsg(`${reqNo} gespeichert (${status}).`);
      setReqForm(prev=>({...prev,title:"",description:"",estimated_amount:0}));
      await loadRequisitions();
    }catch(e){
      setReqErr(e?.message||"Bestellanforderung konnte nicht gespeichert werden.");
    }
    setReqBusy(false);
  },[session?.user,reqBusy,reqForm,reqRows,s?.userRole,s?.userPerms,s?.demoPerms,s?.currentUser,s?.projects,loadRequisitions]);
  const updateReqStatus=useCallback(async(row,nextStatus)=>{
    if(!row?.excel_row) return;
    setReqBusy(true);
    setReqErr("");
    setReqMsg("");
    const reviewComment=window.prompt("Kommentar (optional):")||"";
    try{
      await purchasingService.updatePurchaseRequestStatus({
        req_no:row.req_no,
        project_id:row.project_id,
        excel_row:row.excel_row,
        fromStatus:row.status||"Entwurf",
        toStatus:nextStatus,
        reviewComment,
      },{
        user:{role:s?.userRole,userPerms:s?.userPerms,demoPerms:s?.demoPerms},
        actorId:s?.currentUser||session?.user?.email||"",
      });
      setReqMsg(`${row.req_no} → ${nextStatus}`);
      await loadRequisitions();
    }catch(_e){
      setReqErr("Statusänderung der Bestellanforderung fehlgeschlagen.");
    }
    setReqBusy(false);
  },[s?.userRole,s?.userPerms,s?.demoPerms,s?.currentUser,session?.user?.email,loadRequisitions]);
  const createPurchaseFromReq=useCallback(async(row)=>{
    if(!row||row.status!=="freigegeben"||!roleCanEdit(s)) return;
    const nextNo=(procPurchases||[]).reduce((m,p)=>{
      const n=Number(String(p.purchase_no||"").replace(/[^\d]/g,""))||0;
      return Math.max(m,n);
    },0)+1;
    const purchaseNo=`EK-${String(nextNo).padStart(5,"0")}`;
    const existing=(procPurchases||[]).length;
    const ensureHeader=existing===0;
    if(ensureHeader){
      try{await purchasingExcelRepository.ensurePurchaseOrdersHeader([],PROC_HEADERS);}catch(_e){setReqErr("Einkaufsheader fehlt und konnte nicht angelegt werden.");return;}
    }
    const rowNo=(ensureHeader?2:existing+2);
    try{
      await purchasingExcelRepository.appendPurchaseOrderAtRow(rowNo,[[
        purchaseNo,row.project_id,row.project_name||"",row.supplier||"",row.title||row.description||"",Number(row.estimated_amount)||0,row.currency||"EUR",todayIsoDate(),"","bestellt",row.needed_by||"",s?.currentUser||session?.user?.email||"",`aus ${row.req_no}`
      ]]);
    }catch(_e){setReqErr("Einkauf aus Bestellanforderung konnte nicht erstellt werden.");return;}
    try{assertValidPurchaseRequestTransition(row.status,"umgewandelt in Bestellung");}catch(_e){setReqErr("Ungültiger Statuswechsel für BANF.");return;}
    await updateReqStatus(row,"umgewandelt in Bestellung");
    await loadProcurement();
    setReqMsg(`${row.req_no} wurde in ${purchaseNo} umgewandelt.`);
  },[procPurchases,s,session?.user?.email,updateReqStatus,loadProcurement]);
  const loadSuppliers=useCallback(async()=>{
    if(!session?.user) return;
    setSupplierLoading(true);
    setSupplierErr("");
    try{
      const rows=await purchasingExcelRepository.readSuppliers();
      if(rows.length<=1){setSupplierRows([]);setSupplierLoading(false);return;}
      const h=(rows[0]||[]).map(x=>String(x||"").trim().toLowerCase());
      const idx=(k)=>h.indexOf(k);
      const mapped=rows.slice(1).filter(r=>Array.isArray(r)&&r.some(v=>String(v||"").trim()!=="")).map((r,i)=>({
        id:`sup-${i}`,
        excel_row:i+2,
        supplier_no:r[idx("supplier_no")]??"",
        name:r[idx("name")]??"",
        status:(r[idx("status")]??"aktiv")||"aktiv",
        contact:r[idx("contact")]??"",
        email:r[idx("email")]??"",
        phone:r[idx("phone")]??"",
        payment_terms:r[idx("payment_terms")]??"",
        notes:r[idx("notes")]??"",
        created_at:r[idx("created_at")]??"",
      })).sort((a,b)=>String(a.name).localeCompare(String(b.name),"de"));
      setSupplierRows(mapped);
    }catch(e){
      setSupplierErr(e?.message||"Lieferanten konnten nicht geladen werden.");
      setSupplierRows([]);
    }
    setSupplierLoading(false);
  },[session?.user]);
  const createSupplier=useCallback(async()=>{
    if(!session?.user||supplierBusy) return;
    setSupplierBusy(true);
    setSupplierErr("");
    setSupplierMsg("");
    try{
      const res=await purchasingService.createSupplier(supplierForm,{
        user:{role:s?.userRole,userPerms:s?.userPerms,demoPerms:s?.demoPerms},
        actorId:s?.currentUser||session?.user?.email||"",
      },{existingSuppliers:supplierRows||[],headers:SUPPLIER_HEADERS});
      const supplierNo=res?.supplierNo||"L";
      setSupplierMsg(`${supplierNo} angelegt.`);
      setSupplierForm({name:"",status:"aktiv",contact:"",email:"",phone:"",payment_terms:"30 Tage",notes:""});
      await loadSuppliers();
    }catch(e){
      setSupplierErr(e?.message||"Lieferant konnte nicht gespeichert werden.");
    }
    setSupplierBusy(false);
  },[session?.user,supplierBusy,supplierForm,supplierRows,loadSuppliers,s?.userRole,s?.userPerms,s?.demoPerms,s?.currentUser]);
  const loadInvoices=useCallback(async()=>{
    if(!session?.user) return;
    setInvLoading(true);
    setInvErr("");
    try{
      const rows=await purchasingExcelRepository.readInvoices();
      if(rows.length<=1){setInvRows([]);setInvLoading(false);return;}
      const h=(rows[0]||[]).map(x=>String(x||"").trim().toLowerCase());
      const idx=(k)=>h.indexOf(k);
      const mapped=rows.slice(1).filter(r=>Array.isArray(r)&&r.some(v=>String(v||"").trim()!=="")).map((r,i)=>({
        id:`inv-${i}`,
        invoice_no:r[idx("invoice_no")]??"",
        purchase_no:r[idx("purchase_no")]??"",
        project_id:r[idx("project_id")]??"",
        supplier:r[idx("supplier")]??"",
        invoice_amount:Number(r[idx("invoice_amount")]||0),
        currency:r[idx("currency")]||"EUR",
        invoice_date:r[idx("invoice_date")]||"",
        due_date:r[idx("due_date")]||"",
        payment_status:r[idx("payment_status")]||"offen",
        deviation_amount:Number(r[idx("deviation_amount")]||0),
        match_status:r[idx("match_status")]||"ok",
        notes:r[idx("notes")]??"",
        created_at:r[idx("created_at")]||"",
      })).sort((a,b)=>String(b.invoice_date).localeCompare(String(a.invoice_date)));
      setInvRows(mapped);
    }catch(e){
      setInvErr(e?.message||"Rechnungen konnten nicht geladen werden.");
      setInvRows([]);
    }
    setInvLoading(false);
  },[session?.user]);
  const loadProcAudit=useCallback(async()=>{
    if(!session?.user) return;
    setProcAuditLoading(true);
    setProcAuditErr("");
    const res=await fetch("/api/graph/excel/read",{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({worksheet:PURCHASING_AUDIT_WORKSHEET,range:"A1:H4000"}),
    });
    const data=await res.json();
    if(!res.ok){
      setProcAuditErr(data?.error||"Audit-Protokoll konnte nicht geladen werden.");
      setProcAuditRows([]);
    }else{
      const rows=Array.isArray(data?.values)?data.values:[];
      if(rows.length<=1){setProcAuditRows([]);setProcAuditLoading(false);return;}
      const h=(rows[0]||[]).map(x=>String(x||"").trim().toLowerCase());
      const idx=(k)=>h.indexOf(k);
      const mapped=rows.slice(1).filter(r=>Array.isArray(r)&&r.some(v=>String(v||"").trim()!=="")).map((r,i)=>({
        id:`audit-${i}`,
        at:r[idx("at")]||"",
        action:r[idx("action")]||"",
        purchase_no:r[idx("purchase_no")]||"",
        project_id:r[idx("project_id")]||"",
        field:r[idx("field")]||"",
        old_value:r[idx("old_value")]??"",
        new_value:r[idx("new_value")]??"",
        by:r[idx("by")]||"",
      })).sort((a,b)=>String(b.at).localeCompare(String(a.at)));
      setProcAuditRows(mapped);
    }
    setProcAuditLoading(false);
  },[session?.user]);
  const exportProcurementData=useCallback(async()=>{
    if(exportBusy) return;
    setExportBusy(true);
    try{
      const purchasesRows=(procPurchases||[]).map(p=>[
        p.purchase_no,p.project_id,p.project_name,p.supplier,p.description,p.amount,p.currency,p.purchased_at,p.where_bought,p.status,p.delivery_date,p.confirmed_by,p.notes,
      ]);
      const invoiceRows=(invRows||[]).map(r=>[
        r.invoice_no,r.purchase_no,r.project_id,r.supplier,r.invoice_amount,r.currency,r.invoice_date,r.due_date,r.payment_status,r.deviation_amount,r.match_status,r.notes,r.created_at,
      ]);
      const auditRows=(procAuditRows||[]).map(a=>[
        a.at,a.action,a.purchase_no,a.project_id,a.field,a.old_value,a.new_value,a.by,
      ]);
      const bundle=[
        "=== Einkauf ===",
        buildCsv(PROC_HEADERS,purchasesRows),
        "",
        "=== Rechnungen ===",
        buildCsv(INVOICE_HEADERS,invoiceRows),
        "",
        "=== Audit ===",
        buildCsv(PROC_AUDIT_HEADERS,auditRows),
      ].join("\n");
      downloadCsv(bundle,`einkauf-export-${todayIsoDate()}.csv`);
      setProcMsg("Export erstellt.");
    }catch(_e){
      setProcErr("Export fehlgeschlagen.");
    }finally{
      setExportBusy(false);
    }
  },[exportBusy,procPurchases,invRows,procAuditRows]);
  const createInvoice=useCallback(async()=>{
    if(!session?.user||invBusy) return;
    setInvBusy(true);
    setInvErr("");
    setInvMsg("");
    try{
      const res=await purchasingService.createInvoice(invForm,{
        user:{role:s?.userRole,userPerms:s?.userPerms,demoPerms:s?.demoPerms},
        actorId:s?.currentUser||session?.user?.email||"",
      },{existingInvoices:invRows||[],existingOrders:procPurchases||[],headers:INVOICE_HEADERS});
      setInvMsg(`${res?.invNo||"RE"} gespeichert (${res?.matchStatus||"ok"}).`);
      setInvForm(prev=>({...prev,purchase_no:"",invoice_amount:0,due_date:"",payment_status:"offen",notes:""}));
      await loadInvoices();
    }catch(e){
      setInvErr(e?.message||"Rechnung konnte nicht gespeichert werden.");
    }
    setInvBusy(false);
  },[session?.user,invBusy,invForm,invRows,procPurchases,loadInvoices,s?.userRole,s?.userPerms,s?.demoPerms,s?.currentUser]);
  const updatePurchaseStatus=useCallback(async(row,nextStatus)=>{
    if(!row?.excel_row||!roleCanEdit(s)) return;
    setProcBusy(true);
    setProcErr("");
    setProcMsg("");
    try{
      await purchasingService.updatePurchaseStatus({
        purchase_no:row.purchase_no,
        project_id:row.project_id,
        excel_row:row.excel_row,
        fromStatus:row.status||"",
        toStatus:nextStatus,
        confirmed_by:row.confirmed_by||"",
      },{
        user:{role:s?.userRole,userPerms:s?.userPerms,demoPerms:s?.demoPerms},
        actorId:s?.currentUser||session?.user?.email||"",
      });
      setProcMsg(`Status ${row.purchase_no} → ${nextStatus}`);
      await loadProcurement();
    }catch(e){
      setProcErr(e?.message||"Status konnte nicht aktualisiert werden.");
    }
    setProcBusy(false);
  },[s,session?.user?.email,loadProcurement]);
  const applyReceiptStatus=useCallback(async()=>{
    if(!receiptPurchaseNo){setInvErr("Bitte Einkauf auswählen.");return;}
    const row=(procPurchases||[]).find(p=>p.purchase_no===receiptPurchaseNo);
    if(!row){setInvErr("Einkauf nicht gefunden.");return;}
    await updatePurchaseStatus(row,receiptStatus);
  },[receiptPurchaseNo,receiptStatus,procPurchases,updatePurchaseStatus]);
  useEffect(()=>{
    if(tab==="buy"&&session?.user) loadProcurement();
  },[tab,session?.user,loadProcurement]);
  useEffect(()=>{
    if(tab==="buy"&&session?.user) loadRequisitions();
  },[tab,session?.user,loadRequisitions]);
  useEffect(()=>{
    if(tab==="buy"&&session?.user) loadSuppliers();
  },[tab,session?.user,loadSuppliers]);
  useEffect(()=>{
    if(tab==="buy"&&session?.user) loadInvoices();
  },[tab,session?.user,loadInvoices]);
  useEffect(()=>{
    if(tab==="buy"&&session?.user) loadProcAudit();
  },[tab,session?.user,loadProcAudit]);
  const add=(k,it)=>up(x=>{if(!Array.isArray(x[k]))x[k]=[];x[k].push({id:gid(),...it});});
  const rm=(k,id)=>up(x=>{if(Array.isArray(x[k]))x[k]=x[k].filter(v=>v.id!==id);});
  const upd=(k,id,ch)=>up(x=>{const i=(x[k]||[]).findIndex(v=>v.id===id);if(i>=0)Object.assign(x[k][i],ch);});

  const proj=useMemo(()=>s?compute(s):{months:[],rw:0,be:null},[s]);
  const ar=useMemo(()=>s?autoRisks(s,proj):[],[s,proj]);
  const ai=useMemo(()=>s?genAI(s,proj,ar):[],[s,proj,ar]);
  const allR=useMemo(()=>[...ar,...(s?.risks||[])] ,[ar,s?.risks]);
  const projectPortfolio=useMemo(()=>{
    if(!s) return {budget:0,proc:0,revenue:0,hours:0,active:0,wiRev:0,wiProc:0,wiHours:0,wiEquiv:0};
    const acc=(s.projects||[]).filter(p=>!p.wi||s.wiMode).reduce((a,pr)=>{
      const st=projectStats(pr,s);
      a.budget+=st.budget;
      a.proc+=st.procCost;
      a.revenue+=st.plannedRevenue;
      a.hours+=st.totalHours;
      if(pr.status==="Aktiv") a.active+=1;
      return a;
    },{budget:0,proc:0,revenue:0,hours:0,active:0,wiRev:0,wiProc:0,wiHours:0,wiEquiv:0});
    if(s.wiMode){
      const bb=mergeWiProjectBlend(s.wiProjectBlend);
      const mr=Math.max(0,Number(bb.monthlyRevExtra)||0);
      const mp=Math.max(0,Number(bb.monthlyProcExtra)||0);
      const mh=Math.max(0,Number(bb.monthlyHoursExtra)||0);
      acc.wiRev=wiBlendWeightedMonthlySum(s,mr);
      acc.wiProc=wiBlendWeightedMonthlySum(s,mp);
      acc.wiHours=wiBlendWeightedMonthlySum(s,mh);
      acc.wiEquiv=Math.max(0,Number(bb.equivActiveExtra)||0);
      acc.revenue+=acc.wiRev;
      acc.proc+=acc.wiProc;
      acc.hours+=acc.wiHours;
      acc.active+=acc.wiEquiv;
    }
    return acc;
  },[s]);
  const sortedProjects=useMemo(()=>{
    if(!s?.projects?.length) return [];
    const order={Aktiv:0,Geplant:1,Pausiert:2,Done:3};
    return [...s.projects].sort((a,b)=>{
      const oa=order[a.status]??9, ob=order[b.status]??9;
      if(oa!==ob) return oa-ob;
      return (a.name||"").localeCompare(b.name||"","de",{sensitivity:"base"});
    });
  },[s]);
  const groupedProjects=useMemo(()=>{
    const order=PROJECT_CATEGORIES;
    const map={};
    sortedProjects.forEach(pr=>{const key=pr.category||"Unkategorisiert";(map[key]=map[key]||[]).push(pr);});
    const keys=Object.keys(map).sort((a,b)=>{
      const ia=order.indexOf(a), ib=order.indexOf(b);
      if(ia===-1&&ib===-1) return a.localeCompare(b,"de");
      if(ia===-1) return 1;
      if(ib===-1) return -1;
      return ia-ib;
    });
    return keys.map(k=>({category:k,projects:map[k]}));
  },[sortedProjects]);
  const projOverview=useMemo(()=>s?projectPortfolioInsights(s):null,[s]);
  const hiringSignals=useMemo(()=>s?capacitySignals(s):{immediate:[],soon:[],ok:[]},[s]);
  const portfolioHotspots=useMemo(()=>s?portfolioConflicts(s):{owners:[],vendors:[],stations:[]},[s]);
  const ew=useMemo(()=>s?earlyWarningEngine(s,proj):[],[s,proj]);
  const weeklyCashData=useMemo(()=>weeklyCashSeries(s,proj),[s,proj]);
  const kpiRows=useMemo(()=>derivedKpis(s,proj,projOverview,ar),[s,proj,projOverview,ar]);
  const buyKpis=useMemo(()=>{
    const purchases=procPurchases||[];
    const invoices=invRows||[];
    const totalBooked=purchases.reduce((a,p)=>a+(Number(p.amount)||0),0);
    const totalInvoiced=invoices.reduce((a,r)=>a+(Number(r.invoice_amount)||0),0);
    const overdueDeliveries=purchases.filter(p=>{
      const st=(p.status||"offen").toLowerCase();
      if(["erhalten","abgeholt","storniert"].includes(st)) return false;
      if(!p.delivery_date) return false;
      return String(p.delivery_date)<todayIsoDate();
    }).length;
    const invoiceDeviationCount=invoices.filter(r=>Math.abs(Number(r.deviation_amount)||0)>0.01).length;
    const openInvoices=invoices.filter(r=>(r.payment_status||"offen").toLowerCase()!=="bezahlt").length;
    return {totalBooked,totalInvoiced,overdueDeliveries,invoiceDeviationCount,openInvoices};
  },[procPurchases,invRows]);
  const capPeopleSummary=useMemo(()=>{
    if(!s) return null;
    const team=s.team||[];
    const monthly=Math.round(team.reduce((a,t)=>a+(t.cost||0)*(t.cnt||1),0));
    const fte=team.reduce((a,t)=>a+(t.cnt||1),0);
    const hiresOn=(s.hires||[]).filter(h=>h.on).length;
    return {headcount:team.length,fte,monthly,hiresOn};
  },[s]);

  if(!hardLoadFallback&&(authLoading||(profileLoading&&authMode!=="recovery"&&!isRecoveryFlow))) return <div style={{padding:20}}><LoadingState label="Prüfe Anmeldung und Rechte..." /></div>;
  if(authMode==="recovery"||isRecoveryFlow||!session?.user){
    return <div className="lp-app-shell" style={{display:"grid",placeItems:"center",minHeight:"100vh",padding:"22px"}}>
      <div
        className="lp-card"
        style={{
          width:"100%",
          maxWidth:980,
          padding:0,
          borderRadius:18,
          overflow:"hidden",
          border:`1px solid ${C.b}`,
          boxShadow:"0 26px 70px rgba(0,0,0,.32)",
          display:"grid",
          gridTemplateColumns:"1.1fr 1fr",
          background:"linear-gradient(145deg, rgba(6,24,34,.96), rgba(0,18,24,.96))",
        }}
      >
        <div style={{padding:"30px 26px 24px",borderRight:"1px solid rgba(138,208,232,.22)",display:"flex",flexDirection:"column",justifyContent:"space-between",gap:18,background:"rgba(3,18,26,.72)"}}>
          <div>
            <div style={{display:"inline-flex",padding:"4px 9px",borderRadius:999,fontSize:10,letterSpacing:".08em",textTransform:"uppercase",border:"1px solid rgba(173,223,245,.42)",color:"#D6F2FF",fontWeight:700,marginBottom:14,background:"rgba(10,63,88,.25)"}}>Cellios</div>
            <h1 style={{margin:0,fontSize:29,lineHeight:1.08,letterSpacing:"-.02em",fontWeight:700,color:"#FFFFFF"}}>Launchpad</h1>
            <p style={{margin:"14px 0 0",fontSize:14,color:"#E8F7FF",lineHeight:1.6,maxWidth:430}}>
              Zentrale Arbeitsoberfläche für Planung, Projekte und Teamsteuerung. Klar, schnell und auf euren Alltag ausgerichtet.
            </p>
          </div>
        </div>
        <div style={{padding:"26px 24px 22px",display:"grid",alignContent:"center",background:"rgba(8,24,32,.82)"}}>
        <div style={{display:"flex",justifyContent:"center",marginBottom:12}}>
          <img
            src="/Cellios_Logo_Schrift_weiß.png"
            alt="Cellios"
            style={{height:36,width:"auto",objectFit:"contain"}}
            onError={e=>{e.currentTarget.style.display="none";}}
          />
        </div>
        <div style={{fontSize:11,color:"#BFE6F7",textTransform:"uppercase",letterSpacing:".1em",marginBottom:4,fontWeight:700}}>Secure Login</div>
        <div style={{fontSize:24,fontWeight:680,marginBottom:6,lineHeight:1.15,color:"#FFFFFF"}}>{authMode==="recovery"?"Passwort neu setzen":"Anmelden"}</div>
        <div style={{fontSize:12,color:"#D7EEF8",marginBottom:14,lineHeight:1.45}}>
          {authMode==="forgot"?"Wir senden dir einen sicheren Link zum Zuruecksetzen deines Passworts."
            :authMode==="recovery"?"Vergib jetzt ein neues Passwort fuer deinen Account."
            :"Melde dich mit deinem Account an, um auf das Dashboard und die Admin-Bereiche zuzugreifen."}
        </div>
        <div style={{display:"grid",gap:10}}>
          <input type="email" value={authEmail} onChange={e=>setAuthEmail(e.target.value)} placeholder="E-Mail" autoComplete="email" style={{padding:"10px 12px",fontSize:13,borderRadius:10,border:"1px solid rgba(173,223,245,.45)",background:"rgba(255,255,255,.06)",color:"#FFFFFF"}}/>
          {authMode!=="forgot"&&<input type="password" value={authPassword} onChange={e=>setAuthPassword(e.target.value)} placeholder={authMode==="recovery"?"Neues Passwort":"Passwort"} autoComplete={authMode==="login"?"current-password":"new-password"} style={{padding:"10px 12px",fontSize:13,borderRadius:10,border:"1px solid rgba(173,223,245,.45)",background:"rgba(255,255,255,.06)",color:"#FFFFFF"}}/>}
          {(authMode==="signup"||authMode==="recovery")&&<input type="password" value={authPassword2} onChange={e=>setAuthPassword2(e.target.value)} placeholder="Passwort wiederholen" autoComplete="new-password" style={{padding:"10px 12px",fontSize:13,borderRadius:10,border:"1px solid rgba(173,223,245,.45)",background:"rgba(255,255,255,.06)",color:"#FFFFFF"}}/>}
          <div style={{display:"flex",gap:8,marginTop:2}}>
            <Btn color="primary" onClick={async()=>{
              if(authBusy) return;
              setAuthErr("");setAuthInfo("");
              const email=authEmail.trim();
              if(!email){setAuthErr("Bitte E-Mail ausfuellen.");return;}
              if(authMode!=="forgot"&&!authPassword){setAuthErr("Bitte Passwort ausfuellen.");return;}
              if((authMode==="signup"||authMode==="recovery")&&authPassword!==authPassword2){setAuthErr("Passwoerter stimmen nicht ueberein.");return;}
              setAuthBusy(true);
              try{
                if(authMode==="signup"){
                  const {error}=await supabase.auth.signUp({email,password:authPassword});
                  if(error) throw error;
                  setAuthInfo("Konto angelegt. Bitte E-Mail bestaetigen und danach einloggen.");
                }else if(authMode==="forgot"){
                  const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin});
                  if(error) throw error;
                  setAuthInfo("Reset-Link versendet. Bitte E-Mail pruefen.");
                }else if(authMode==="recovery"){
                  const {error}=await supabase.auth.updateUser({password:authPassword});
                  if(error) throw error;
                  setAuthInfo("Passwort aktualisiert. Du kannst dich jetzt einloggen.");
                  setIsRecoveryFlow(false);
                  setAuthMode("login");
                  setAuthPassword("");
                  setAuthPassword2("");
                }else{
                  const {error}=await supabase.auth.signInWithPassword({email,password:authPassword});
                  if(error) throw error;
                }
              }catch(e){setAuthErr(e?.message||"Anmeldung fehlgeschlagen.");}
              setAuthBusy(false);
            }} style={{flex:1,padding:"8px 12px",fontSize:12,fontWeight:700}}>{authBusy?"Bitte warten...":authMode==="signup"?"Registrieren":authMode==="forgot"?"Reset-Link senden":authMode==="recovery"?"Passwort speichern":"Einloggen"}</Btn>
            <Btn onClick={()=>{
              setAuthMode(m=>m==="login"?"signup":"login");
              setAuthErr("");setAuthInfo("");setAuthPassword("");setAuthPassword2("");
            }} style={{padding:"8px 10px",fontSize:11}}>
              {authMode==="login"?"Neues Konto":"Ich habe schon ein Konto"}
            </Btn>
          </div>
          {authMode==="login"&&<button type="button" onClick={()=>{setAuthMode("forgot");setAuthErr("");setAuthInfo("");setAuthPassword("");setAuthPassword2("");}} style={{border:0,background:"transparent",padding:0,textAlign:"left",fontSize:12,color:"#7FD9FF",cursor:"pointer",fontWeight:600}}>Passwort vergessen?</button>}
          {authMode==="forgot"&&<button type="button" onClick={()=>{setAuthMode("login");setAuthErr("");setAuthInfo("");}} style={{border:0,background:"transparent",padding:0,textAlign:"left",fontSize:12,color:"#7FD9FF",cursor:"pointer",fontWeight:600}}>Zurück zum Login</button>}
          {authMode==="forgot"&&<div style={{fontSize:11,color:authErr?"#FFD9CD":"#DDF4FF",background:authErr?"linear-gradient(180deg, rgba(74,31,20,.92), rgba(49,22,15,.92))":"linear-gradient(180deg, rgba(12,56,74,.78), rgba(8,37,49,.78))",border:authErr?"1px solid rgba(255,138,98,.55)":"1px solid rgba(138,208,232,.38)",padding:"10px 11px",borderRadius:10,display:"grid",gap:5,boxShadow:"inset 0 1px 0 rgba(255,255,255,.04)"}}>
            <div style={{fontSize:11,fontWeight:700,display:"flex",alignItems:"center",gap:6}}>
              <span aria-hidden>{authErr?"⚠":"ℹ"}</span>
              <span>{authErr?"Fehler beim Zurücksetzen":"Hinweis zum Zurücksetzen"}</span>
            </div>
            <div style={{lineHeight:1.45,color:authErr?"#FFE8DF":"#E7F6FF"}}>
              {authErr||"Wenn keine E-Mail ankommt: Spam-Ordner prüfen, 1-2 Minuten warten und die Adresse erneut eingeben."}
            </div>
          </div>}
          {authInfo&&<div style={{fontSize:12,color:"#E8FCFF",background:"linear-gradient(180deg, rgba(12,56,74,.82), rgba(8,37,49,.82))",border:"1px solid rgba(138,208,232,.42)",padding:"9px 11px",borderRadius:10,lineHeight:1.45,fontWeight:500,boxShadow:"inset 0 1px 0 rgba(255,255,255,.04)"}}>{authInfo}</div>}
          {authErr&&authMode!=="forgot"&&<div style={{fontSize:12,color:"#FFF1EB",background:"linear-gradient(180deg, rgba(74,31,20,.92), rgba(49,22,15,.92))",border:"1px solid rgba(255,138,98,.58)",padding:"9px 11px",borderRadius:10,lineHeight:1.45,fontWeight:600,boxShadow:"inset 0 1px 0 rgba(255,255,255,.04)"}}>{authErr}</div>}
        </div>
        </div>
      </div>
    </div>;
  }
  if(!hardLoadFallback&&(loading||!s)) return <div style={{padding:20,color:C.t2}}>Lade...</div>;

  const nb=proj.months[0]?(proj.months[0].total-proj.months[0].totalIn+proj.months[0].fi):0;
  const rs=proj.rw>18?"ok":proj.rw>10?"warn":"danger";
  const catCosts={};s.costs.forEach(c=>{catCosts[c.cat]=(catCosts[c.cat]||0)+c.amt;});
  const totalFC=s.costs.reduce((a,c)=>a+c.amt,0);

  const saveSt=async(name)=>{const sv={id:gid(),name,date:new Date().toLocaleString("de-DE"),data:JSON.stringify(s)};up(x=>{x.saves.push(sv);});};
  const loadSt=(sv)=>{try{const d=JSON.parse(sv.data);setS(d);}catch(e){}};

  return (
    <div className="lp-app-shell">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700&display=swap');
        :root{
          --lp-bg:#0B141A;--lp-card:#12232E;--lp-border:#1F3A4A;
          --lp-text:#F1FBFD;--lp-text2:#A6C0CC;--lp-text3:#7FA2B2;
          --lp-accent:#1A73E8;--lp-green:#05C4E7;--lp-amber:#FFC940;--lp-red:#F25C19;
        }
        .lp-member-row{background:#132733;border-color:#274A5D}
        .lp-stat-chip{background:#152B39;border-color:#23495D;color:#cde5ef}
        .lp-dept-header{background:#163241;border-color:#2a586d;color:#ecf9ff}
        .lp-dept-members{border-left-color:#2d5a6f;background:linear-gradient(180deg,rgba(26,115,232,0.16),rgba(138,208,232,0.04))}
        .lp-app-shell{font-family:'Outfit',sans-serif;color:var(--lp-text);background:radial-gradient(circle at 10% -10%, #123243 0%, var(--lp-bg) 35%),var(--lp-bg);min-height:100vh;padding:10px 14px;font-weight:400}
        .lp-app{max-width:1280px;margin:0 auto;font-size:12px;display:grid;gap:10px}
        .lp-top-shell{position:sticky;top:10px;z-index:40;border:1px solid color-mix(in srgb, var(--lp-border) 84%, #8AD0E8 16%);background:color-mix(in srgb, var(--lp-card) 95%, #002329 5%);border-radius:16px;padding:12px;backdrop-filter:blur(8px);box-shadow:0 10px 24px rgba(0,0,0,.16)}
        .lp-header-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px}
        .lp-tab-shell{border-top:1px solid color-mix(in srgb, var(--lp-border) 70%, transparent);padding-top:8px}
        .lp-main-content{display:grid;gap:12px}
        .lp-tabbar{display:flex;gap:6px;overflow-x:auto;padding:6px;background:color-mix(in srgb, var(--lp-card) 88%, #002329);border:1px solid color-mix(in srgb, var(--lp-border) 88%, #8AD0E8 12%);border-radius:12px}
        .lp-tab{font-size:11px;padding:7px 12px;border-radius:8px;border:1px solid transparent;background:transparent;color:var(--lp-text2);font-weight:600;cursor:pointer;white-space:nowrap;letter-spacing:.01em;line-height:1.2}
        .lp-tab.active{background:color-mix(in srgb, var(--lp-card) 76%, #05C4E7 24%);color:#E8FAFF;border-color:color-mix(in srgb, #8AD0E8 44%, var(--lp-border));box-shadow:0 0 0 1px rgba(138,208,232,.22) inset, 0 4px 10px rgba(5,196,231,.14)}
        .lp-tab:focus-visible,.lp-btn:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{
          outline:2px solid var(--lp-accent);
          outline-offset:2px;
        }
        .lp-card{background:var(--lp-card);border:1px solid var(--lp-border);border-radius:12px;padding:10px 12px;margin-bottom:8px;box-shadow:0 1px 3px rgba(0,0,0,0.04);transition:box-shadow .2s ease,transform .2s ease}
        .lp-card:hover{box-shadow:0 6px 18px rgba(0,0,0,0.08);transform:translateY(-1px)}
        .lp-card.wi{border-color:var(--lp-accent);background:color-mix(in srgb, var(--lp-accent) 4%, var(--lp-card))}
        .lp-badge{font-size:10px;padding:2px 8px;border-radius:999px;font-weight:600;white-space:nowrap;display:inline-flex;align-items:center}
        .lp-badge.green{background:#EAF8EF;color:var(--lp-green)} .lp-badge.amber{background:#FFF4E6;color:var(--lp-amber)}
        .lp-badge.red{background:#FEECEC;color:var(--lp-red)} .lp-badge.teal{background:#E6F8F1;color:#0F766E}
        .lp-badge.purple{background:#F1EFFF;color:#5B21B6} .lp-badge.blue{background:#E8F0FF;color:var(--lp-accent)}
        .lp-badge.coral{background:#FDF0EA;color:#9A3412}
        .lp-btn{font-size:10px;padding:5px 10px;border-radius:8px;border:1px solid var(--lp-border);background:transparent;color:var(--lp-text2);cursor:pointer;font-weight:500;white-space:nowrap}
        .lp-btn.primary{background:var(--lp-accent);border-color:var(--lp-accent);color:#fff}
        .lp-btn.danger{background:#FEECEC;border-color:#FBCACA;color:var(--lp-red)}
        .lp-btn.wi{background:#E8F0FF;color:var(--lp-accent);border-color:#CFE0FF}
        .lp-btn.sm{font-size:9px;padding:3px 7px}
        .lp-modal-overlay{position:fixed;inset:0;background:rgba(0,0,0,.35);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;z-index:999}
        .lp-modal{background:var(--lp-card);border-radius:14px;padding:16px;max-width:520px;width:92%;max-height:85vh;overflow-y:auto;border:1px solid var(--lp-border);animation:lpSlideUp .22s ease-out}
        @keyframes lpSlideUp{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}
        .lp-range{-webkit-appearance:none;appearance:none;height:4px;border-radius:999px;background:var(--lp-border);outline:none}
        .lp-range::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:16px;height:16px;border-radius:50%;background:var(--lp-accent);border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.2);cursor:pointer}
        .lp-range::-moz-range-thumb{width:16px;height:16px;border-radius:50%;background:var(--lp-accent);border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.2);cursor:pointer}
        .lp-soon{border:1px dashed var(--lp-border);border-radius:12px;background:var(--lp-card);padding:40px 20px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px}
        .lp-grid-4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
        .lp-proj-lanes{display:grid;gap:4px;margin:6px 0 8px}
        .lp-lane{display:grid;grid-template-columns:140px 1fr;gap:10px;align-items:center;padding:6px 4px;border-bottom:1px solid color-mix(in srgb, var(--lp-border) 72%, transparent)}
        .lp-lane:last-child{border-bottom:0}
        .lp-lane-label{font-size:10px;color:var(--lp-text2);font-weight:700;letter-spacing:.01em}
        .lp-lane-track{position:relative;height:24px;border-radius:8px;background:linear-gradient(180deg,color-mix(in srgb, var(--lp-card) 90%, var(--lp-border)),color-mix(in srgb, var(--lp-card) 98%, var(--lp-bg)));border:1px solid color-mix(in srgb, var(--lp-border) 88%, #fff)}
        .lp-task-chip{position:absolute;top:3px;height:18px;border-radius:6px;padding:0 7px;font-size:9px;font-weight:700;display:flex;align-items:center;overflow:hidden;white-space:nowrap;box-shadow:inset 0 0 0 1px rgba(255,255,255,.2)}
        .lp-task-chip.plan{background:#FFF4E6;color:var(--lp-amber)}
        .lp-task-chip.progress{background:#E8F0FF;color:var(--lp-accent)}
        .lp-task-chip.done{background:#EAF8EF;color:var(--lp-green)}
        .lp-section{border:1px solid color-mix(in srgb, var(--lp-border) 88%, #fff);background:linear-gradient(180deg,color-mix(in srgb, var(--lp-card) 98%, var(--lp-bg)),color-mix(in srgb, var(--lp-card) 93%, var(--lp-bg)));border-radius:12px;padding:10px;margin-bottom:8px;box-shadow:0 1px 2px rgba(0,0,0,.03)}
        .lp-ms-rail{position:relative;height:28px;border:1px solid color-mix(in srgb, var(--lp-border) 80%, #fff);background:color-mix(in srgb, var(--lp-card) 90%, var(--lp-bg));border-radius:8px;margin:4px 0 8px}
        .lp-ms-item{position:absolute;top:4px;transform:translateX(-50%);font-size:9px;font-weight:600;padding:2px 6px;border-radius:999px;background:#E8F0FF;color:var(--lp-accent);border:1px solid #CFE0FF;white-space:nowrap;max-width:150px;overflow:hidden;text-overflow:ellipsis}
        .lp-tab-view{display:grid;gap:12px}
        .lp-surface{border:1px solid color-mix(in srgb, var(--lp-border) 88%, #fff);background:color-mix(in srgb, var(--lp-card) 95%, var(--lp-bg));border-radius:12px;padding:12px;box-shadow:0 2px 8px rgba(0,0,0,.1)}
        .lp-kpi-grid{display:grid;gap:8px;width:100%}
        .lp-kpi-grid--dash{grid-template-columns:repeat(4,minmax(0,1fr))}
        .lp-kpi-grid--tab{grid-template-columns:repeat(3,minmax(0,1fr))}
        @media (max-width:900px){
          .lp-grid-4{grid-template-columns:repeat(2,minmax(0,1fr))}
          .lp-edit-grid{grid-template-columns:1fr}
          .lp-kpi-grid--dash,.lp-kpi-grid--tab{grid-template-columns:repeat(2,minmax(0,1fr))}
        }
        @media (max-width:680px){
          .lp-grid-4{grid-template-columns:1fr}
          .lp-tabbar{padding:5px;gap:5px}
          .lp-tab{padding:6px 10px}
          .lp-top-shell{padding:10px}
        }
        .lp-kpi-cat{font-size:10px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--lp-text3);margin:12px 0 6px}
        .lp-kpi-cat:first-child{margin-top:0}
        .lp-kpi-tile{display:flex;flex-direction:column;align-items:stretch;gap:7px;width:100%;margin:0;padding:10px 11px 11px;text-align:left;font:inherit;cursor:pointer;border:1px solid color-mix(in srgb, var(--lp-border) 88%, #fff);border-radius:10px;background:color-mix(in srgb, var(--lp-card) 99%, var(--lp-bg));box-shadow:0 1px 2px rgba(0,0,0,.04);transition:box-shadow .18s ease,border-color .18s ease,transform .18s ease;min-height:118px}
        .lp-kpi-tile:hover{border-color:color-mix(in srgb, var(--lp-accent) 32%, var(--lp-border));box-shadow:0 6px 18px rgba(0,0,0,.08);transform:translateY(-1px)}
        .lp-kpi-tile:focus-visible{outline:2px solid var(--lp-accent);outline-offset:2px}
        .lp-kpi-top{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}
        .lp-kpi-name{font-size:10px;font-weight:600;letter-spacing:.01em;color:var(--lp-text2);line-height:1.3;flex:1;min-width:0}
        .lp-kpi-spark{flex-shrink:0;opacity:.92}
        .lp-kpi-value{font-size:16px;font-weight:600;line-height:1.2;letter-spacing:-0.02em}
        .lp-kpi-meter{display:flex;align-items:center;gap:8px;margin-top:2px}
        .lp-kpi-barcell{flex:1;min-width:0}
        .lp-kpi-barph{height:6px;border-radius:4px;background:color-mix(in srgb, var(--lp-border) 40%, transparent)}
        .lp-kpi-trend{font-size:9px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--lp-text3);min-width:2.75em;text-align:right;flex-shrink:0}
        .lp-kpi-src{margin:0;padding-top:2px;font-size:9px;line-height:1.45;color:var(--lp-text3);border-top:1px solid color-mix(in srgb, var(--lp-border) 65%, transparent);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
        .lp-cashflow{display:grid;gap:10px}
        .lp-cash-subtab-wrap{margin-bottom:2px}
        .lp-cf-soon{padding:14px 16px}
        .lp-crm-intro{font-size:10px;color:var(--lp-text3);margin:-4px 0 10px;line-height:1.45;max-width:720px}
        .lp-crm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(252px,1fr));gap:8px}
        .lp-crm-card{padding:11px 13px;border-radius:10px;border:1px solid color-mix(in srgb, var(--lp-border) 86%, #fff);background:color-mix(in srgb, var(--lp-card) 98%, var(--lp-bg));cursor:pointer;transition:box-shadow .15s ease,border-color .15s ease;min-height:76px}
        .lp-crm-card:hover{border-color:color-mix(in srgb, var(--lp-accent) 26%, var(--lp-border));box-shadow:0 4px 14px rgba(0,0,0,.07)}
        .lp-cap-toolbar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0 10px}
        .lp-cf-hero{padding:12px 12px 10px}
        .lp-cf-hero-head{display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:10px}
        .lp-cf-hero-title{font-size:14px;font-weight:600;letter-spacing:-0.02em;color:var(--lp-text)}
        .lp-cf-hero-sub{font-size:10px;color:var(--lp-text3);margin-top:3px;line-height:1.35;max-width:520px}
        .lp-cf-statbar{display:flex;flex-wrap:wrap;gap:8px}
        .lp-cf-stat{min-width:118px;padding:8px 11px;border-radius:9px;border:1px solid color-mix(in srgb, var(--lp-border) 88%, #fff);background:linear-gradient(180deg,color-mix(in srgb, var(--lp-card) 100%, var(--lp-bg)),color-mix(in srgb, var(--lp-card) 94%, var(--lp-bg)));box-shadow:0 1px 0 rgba(0,0,0,.03)}
        .lp-cf-stat span{display:block;font-size:9px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--lp-text3);margin-bottom:2px}
        .lp-cf-stat strong{display:block;font-size:13px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--lp-text)}
        .lp-cf-chartbox{border-radius:10px;border:1px solid color-mix(in srgb, var(--lp-border) 82%, #fff);background:color-mix(in srgb, var(--lp-card) 97%, var(--lp-bg));padding:8px 6px 4px;margin-bottom:8px}
        .lp-cf-legend-html{display:flex;flex-wrap:wrap;gap:14px 18px;font-size:9px;color:var(--lp-text3);padding:2px 2px 0}
        .lp-cf-legend-html span{display:inline-flex;align-items:center;gap:5px}
        .lp-cf-dot{width:8px;height:8px;border-radius:2px;flex-shrink:0}
        .lp-cf-panel{padding:11px 12px}
        .lp-cf-help{font-size:10px;color:var(--lp-text3);line-height:1.45;margin:-2px 0 10px;max-width:640px}
        .lp-cf-cat-list{display:flex;flex-direction:column;gap:6px}
        .lp-cf-cat-row{border:1px solid color-mix(in srgb, var(--lp-border) 86%, #fff);border-radius:10px;background:color-mix(in srgb, var(--lp-card) 98%, var(--lp-bg));overflow:hidden;transition:background .15s ease,border-color .15s ease,box-shadow .15s ease}
        .lp-cf-cat-row:hover{border-color:color-mix(in srgb, var(--lp-accent) 22%, var(--lp-border));box-shadow:0 2px 10px rgba(0,0,0,.05)}
        .lp-cf-cat-head{display:flex;align-items:center;gap:8px;padding:9px 11px;cursor:pointer;user-select:none}
        .lp-cf-cat-head .lp-cf-chev{width:14px;text-align:center;font-size:10px;color:var(--lp-text3);font-weight:700}
        .lp-cf-cat-name{flex:1;font-size:11px;font-weight:600;color:var(--lp-text)}
        .lp-cf-cat-head .lp-cf-barwrap{flex:1;min-width:80px;max-width:220px}
        .lp-cf-cat-amt{min-width:72px;text-align:right;font-size:11px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--lp-text)}
        .lp-cf-cat-pct{min-width:36px;text-align:right;font-size:9px;font-weight:600;color:var(--lp-text3);font-variant-numeric:tabular-nums}
        .lp-cf-cat-body{padding:4px 11px 11px 36px;border-top:1px solid color-mix(in srgb, var(--lp-border) 72%, transparent);background:color-mix(in srgb, var(--lp-bg) 40%, var(--lp-card))}
        .lp-cf-cat-line{display:flex;align-items:center;gap:8px;margin-bottom:8px;font-size:11px}
        .lp-cf-cat-line:last-child{margin-bottom:0}
        .lp-cf-cat-line label{min-width:100px;color:var(--lp-text2);flex-shrink:0}
        .lp-cf-cat-total{display:flex;justify-content:space-between;align-items:center;margin-top:12px;padding:10px 12px;border-radius:9px;border:1px dashed color-mix(in srgb, var(--lp-border) 78%, #fff);background:color-mix(in srgb, var(--lp-accent) 5%, var(--lp-card));font-size:11px}
        .lp-cf-cat-total strong{font-variant-numeric:tabular-nums}
        .lp-cf-table-wrap{margin:0 -4px;border-radius:10px;border:1px solid color-mix(in srgb, var(--lp-border) 85%, #fff);overflow:auto;max-height:min(62vh,640px);background:color-mix(in srgb, var(--lp-card) 99%, var(--lp-bg));box-shadow:inset 0 1px 0 rgba(255,255,255,.5)}
        .lp-cf-table{width:100%;border-collapse:separate;border-spacing:0;font-size:10px;min-width:720px}
        .lp-cf-table thead th{position:sticky;top:0;z-index:2;padding:9px 8px;text-align:right;font-weight:700;font-size:9px;letter-spacing:.03em;text-transform:uppercase;color:var(--lp-text2);background:linear-gradient(180deg,color-mix(in srgb, var(--lp-card) 100%, var(--lp-bg)),color-mix(in srgb, var(--lp-card) 94%, var(--lp-bg)));border-bottom:1px solid color-mix(in srgb, var(--lp-border) 80%, #fff);white-space:nowrap;box-shadow:0 1px 0 color-mix(in srgb, var(--lp-border) 65%, transparent)}
        .lp-cf-table thead th:first-child{position:sticky;left:0;text-align:left;z-index:4;padding-left:12px;min-width:108px}
        .lp-cf-table tbody td{padding:7px 8px;text-align:right;font-variant-numeric:tabular-nums;border-bottom:1px solid color-mix(in srgb, var(--lp-border) 55%, transparent);vertical-align:middle}
        .lp-cf-table tbody td:first-child{text-align:left;font-weight:600;position:sticky;left:0;z-index:1;padding-left:12px;background:color-mix(in srgb, var(--lp-card) 98.5%, var(--lp-bg));border-right:1px solid color-mix(in srgb, var(--lp-border) 65%, transparent);box-shadow:2px 0 6px rgba(0,0,0,.04)}
        .lp-cf-table tbody tr:nth-child(even) td{background:color-mix(in srgb, var(--lp-bg) 35%, transparent)}
        .lp-cf-table tbody tr:nth-child(even) td:first-child{background:color-mix(in srgb, var(--lp-card) 96%, var(--lp-bg))}
        .lp-cf-table tbody tr:hover td{background:color-mix(in srgb, var(--lp-accent) 6%, var(--lp-card)) !important}
        .lp-cf-table tbody tr:hover td:first-child{background:color-mix(in srgb, var(--lp-accent) 8%, var(--lp-card)) !important}
        .lp-cf-table tbody tr.lp-cf-row-warn td{background:color-mix(in srgb, var(--lp-red) 7%, var(--lp-card)) !important}
        .lp-cf-table tbody tr.lp-cf-row-warn td:first-child{background:color-mix(in srgb, var(--lp-red) 9%, var(--lp-card)) !important}
        .lp-cf-table tbody tr.lp-cf-row-warn:hover td{background:color-mix(in srgb, var(--lp-red) 12%, var(--lp-card)) !important}
        .lp-cf-table tbody tr.lp-cf-row-warn:hover td:first-child{background:color-mix(in srgb, var(--lp-red) 14%, var(--lp-card)) !important}
        .lp-cf-table-note{font-size:9px;color:var(--lp-text3);margin-top:8px;line-height:1.4}
        .lp-cf-modal-note{font-size:11px;color:var(--lp-text2);line-height:1.45;margin-bottom:12px}
        .lp-cf-modal-table-wrap{border-radius:10px;border:1px solid color-mix(in srgb, var(--lp-border) 85%, #fff);overflow:auto;background:color-mix(in srgb, var(--lp-card) 99%, var(--lp-bg))}
        .lp-cf-modal-table{width:100%;border-collapse:collapse;font-size:10px;min-width:560px}
        .lp-cf-modal-table thead th{padding:8px 10px;text-align:right;font-weight:700;font-size:9px;text-transform:uppercase;letter-spacing:.03em;color:var(--lp-text2);border-bottom:1px solid color-mix(in srgb, var(--lp-border) 78%, #fff);background:color-mix(in srgb, var(--lp-card) 96%, var(--lp-bg))}
        .lp-cf-modal-table thead th:first-child{text-align:left;padding-left:12px}
        .lp-cf-modal-table tbody td{padding:8px 10px;border-bottom:1px solid color-mix(in srgb, var(--lp-border) 55%, transparent);vertical-align:top}
        .lp-cf-modal-table tbody tr:nth-child(even){background:color-mix(in srgb, var(--lp-bg) 30%, transparent)}
        .lp-cf-modal-table tbody tr:hover{background:color-mix(in srgb, var(--lp-accent) 7%, var(--lp-card))}
        .lp-modal-stack{display:grid;gap:12px}
        .lp-modal-block{border:1px solid color-mix(in srgb, var(--lp-border) 88%, #fff);background:linear-gradient(180deg,color-mix(in srgb, var(--lp-card) 99%, var(--lp-bg)),color-mix(in srgb, var(--lp-card) 94%, var(--lp-bg)));border-radius:12px;padding:10px 10px 9px;box-shadow:0 1px 2px rgba(0,0,0,.03)}
        .lp-modal-title{font-size:11px;font-weight:700;letter-spacing:.03em;text-transform:uppercase;color:var(--lp-text2);margin:0 0 9px;padding:0 0 7px;border-bottom:1px solid color-mix(in srgb, var(--lp-border) 78%, transparent)}
        .lp-task-row{padding:8px;border:1px solid color-mix(in srgb, var(--lp-border) 84%, #fff);border-radius:9px;background:color-mix(in srgb, var(--lp-card) 98%, var(--lp-bg));margin-bottom:7px;font-size:10px}
        .lp-task-row:last-child{margin-bottom:0}
        .lp-edit-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
        .lp-subtle-help{font-size:9px;color:var(--lp-text3)}
        .lp-task-section{padding:7px;border:1px solid color-mix(in srgb, var(--lp-border) 92%, #fff);border-left:3px solid color-mix(in srgb, var(--lp-accent) 42%, var(--lp-border));border-radius:8px;background:linear-gradient(180deg,color-mix(in srgb, var(--lp-card) 100%, var(--lp-bg)),color-mix(in srgb, var(--lp-card) 95%, var(--lp-bg)));margin-bottom:6px;box-shadow:0 1px 0 rgba(0,0,0,.02)}
        .lp-task-section:last-child{margin-bottom:0}
        .lp-task-section-title{font-size:10px;font-weight:800;letter-spacing:.04em;color:var(--lp-text);text-transform:uppercase;margin:0 0 6px;padding:0 0 4px;border-bottom:1px dashed color-mix(in srgb, var(--lp-border) 85%, transparent)}
        .lp-member-row{display:grid;grid-template-columns:1.2fr 1.3fr auto;gap:8px;align-items:center;padding:8px;border:1px solid color-mix(in srgb, var(--lp-border) 88%, #fff);border-radius:10px;background:color-mix(in srgb, var(--lp-card) 96%, var(--lp-bg));margin-bottom:6px}
        .lp-member-main{display:flex;flex-direction:column;gap:2px}
        .lp-member-name{font-size:12px;font-weight:600}
        .lp-member-meta{font-size:10px;color:var(--lp-text2);display:flex;gap:6px;flex-wrap:wrap}
        .lp-member-stats{display:flex;gap:8px;align-items:center;justify-content:flex-end;font-size:10px;color:var(--lp-text2)}
        .lp-hours-card{padding:8px;border:1px solid color-mix(in srgb, var(--lp-border) 90%, #fff);border-radius:10px;background:color-mix(in srgb, var(--lp-card) 92%, var(--lp-bg));margin-bottom:8px}
        .lp-stat-chip{display:inline-flex;align-items:center;justify-content:center;padding:3px 7px;border:1px solid color-mix(in srgb, var(--lp-border) 84%, #fff);border-radius:999px;background:color-mix(in srgb, var(--lp-card) 98%, var(--lp-bg));font-size:10px;color:var(--lp-text2);font-weight:600}
        .lp-hire-meta{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
        .lp-dept-header{display:flex;align-items:center;gap:6px;padding:8px 10px;border:1px solid color-mix(in srgb, var(--lp-border) 86%, #fff);border-radius:10px;background:color-mix(in srgb, var(--lp-card) 94%, var(--lp-bg));cursor:pointer;font-size:11px;font-weight:700;color:var(--lp-text)}
        .lp-dept-header:focus-visible{outline:2px solid var(--lp-accent);outline-offset:2px}
        .lp-dept-members{margin:6px 0 0 12px;padding:6px 0 2px 10px;border-left:2px solid color-mix(in srgb, var(--lp-border) 82%, #fff);background:linear-gradient(180deg,rgba(148,163,184,0.10),rgba(148,163,184,0.03))}
        .lp-cap-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:8px}
        .lp-cap-card{padding:8px;border:1px solid color-mix(in srgb, var(--lp-border) 86%, #fff);border-radius:10px;background:color-mix(in srgb, var(--lp-card) 96%, var(--lp-bg));margin-bottom:6px}
        .lp-heat-strip{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:2px;margin-top:4px}
        .lp-tab-view.lp-proj{display:grid;gap:12px}
        .lp-proj-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:4px;padding-bottom:8px;border-bottom:1px solid color-mix(in srgb, var(--lp-border) 72%, transparent)}
        .lp-proj-title{display:flex;gap:5px;align-items:center;flex-wrap:wrap}
        .lp-proj-title-name{font-weight:650;font-size:15px;letter-spacing:-0.02em;line-height:1.2;color:var(--lp-text)}
        .lp-proj-actions{display:flex;gap:4px;align-items:center;flex-wrap:wrap}
        .lp-proj-toggle{display:inline-flex;align-items:center;gap:4px;padding:3px 7px;border-radius:7px;border:1px solid color-mix(in srgb, var(--lp-border) 82%, #fff);background:color-mix(in srgb, var(--lp-card) 97%, var(--lp-bg));font-size:9px;font-weight:600;color:var(--lp-text2)}
        .lp-proj-meta{font-size:10px;color:var(--lp-text2);margin:0 0 10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:7px 10px;border-radius:9px;border:1px solid color-mix(in srgb, var(--lp-border) 78%, #fff);background:color-mix(in srgb, var(--lp-bg) 38%, var(--lp-card))}
        .lp-proj-sectitle{font-size:9px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:var(--lp-text3)}
        .lp-proj-section-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-bottom:10px;padding-bottom:8px;border-bottom:2px solid color-mix(in srgb, var(--lp-accent) 26%, var(--lp-border))}
        .lp-proj-section-head-main{display:flex;flex-direction:column;gap:3px;min-width:0}
        .lp-proj-section-lead{font-size:11px;font-weight:650;color:var(--lp-text);line-height:1.25;letter-spacing:-0.01em}
        .lp-proj-section-help{font-size:9px;color:var(--lp-text3);line-height:1.35;text-align:right;max-width:280px}
        .lp-proj-group{margin:4px 0 14px}
        .lp-proj-group-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border:1px solid color-mix(in srgb, var(--lp-border) 80%, #fff);border-radius:10px;background:linear-gradient(180deg,color-mix(in srgb, var(--lp-card) 100%, var(--lp-bg)),color-mix(in srgb, var(--lp-card) 93%, var(--lp-bg)));margin-bottom:8px;box-shadow:0 1px 2px rgba(0,0,0,.04)}
        .lp-proj-group-title{font-size:9px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--lp-text3)}
        .lp-proj-group-count{font-size:10px;color:var(--lp-text2);font-weight:650}
        .lp-proj-view-stack{display:grid;gap:12px;margin-top:2px}
        .lp-proj-view-card{border:1px solid color-mix(in srgb, var(--lp-border) 84%, #fff);border-radius:11px;background:linear-gradient(165deg,color-mix(in srgb, var(--lp-card) 100%, var(--lp-bg)),color-mix(in srgb, var(--lp-card) 94%, var(--lp-bg)));box-shadow:0 1px 3px rgba(0,0,0,.04);overflow:hidden}
        .lp-proj-view-card-h{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;padding:9px 11px 8px;border-bottom:1px solid color-mix(in srgb, var(--lp-border) 70%, transparent);background:color-mix(in srgb, var(--lp-card) 88%, var(--lp-bg))}
        .lp-proj-view-card-t{font-size:12px;font-weight:700;letter-spacing:-0.015em;color:var(--lp-text);line-height:1.2}
        .lp-proj-view-card-s{font-size:9px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--lp-text3)}
        .lp-proj-view-card-b{padding:10px 12px 12px}
        .lp-proj-view-row{display:flex;justify-content:space-between;align-items:baseline;gap:10px;padding:7px 0;border-bottom:1px solid color-mix(in srgb, var(--lp-border) 55%, transparent);font-size:11px;line-height:1.35}
        .lp-proj-view-row:last-child{border-bottom:0;padding-bottom:0}
        .lp-proj-view-row__pri{font-weight:600;color:var(--lp-text)}
        .lp-proj-view-row__meta{font-size:10px;color:var(--lp-text3);text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:58%}
        .lp-proj-micro{font-size:9px;color:var(--lp-text3);line-height:1.4;margin-top:6px}
        .lp-proj-panel-hint{font-size:10px;font-weight:650;color:var(--lp-text2);margin:0 0 8px;letter-spacing:-0.01em}
        .lp-proj-card-foot{margin-top:12px;padding-top:10px;border-top:1px solid color-mix(in srgb, var(--lp-border) 65%, transparent);display:grid;gap:7px}
        .lp-proj-card-foot-line{font-size:10px;line-height:1.45;color:var(--lp-text2)}
        .lp-proj-card-foot-line--muted{font-size:9px;color:var(--lp-text3)}
        .lp-proj-edit-top{border:1px solid color-mix(in srgb, var(--lp-border) 82%, #fff);border-radius:12px;overflow:hidden;background:linear-gradient(180deg,color-mix(in srgb, var(--lp-card) 100%, var(--lp-bg)),color-mix(in srgb, var(--lp-card) 94%, var(--lp-bg)));box-shadow:0 1px 3px rgba(0,0,0,.04)}
        .lp-proj-edit-top-bar{display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:10px;padding:10px 12px;border-bottom:1px solid color-mix(in srgb, var(--lp-border) 72%, transparent)}
        .lp-proj-edit-kicker{font-size:9px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--lp-text3);margin-bottom:3px}
        .lp-proj-edit-lead{font-size:12px;font-weight:700;color:var(--lp-text);letter-spacing:-0.02em;line-height:1.25}
        .lp-proj-edit-sub{font-size:10px;color:var(--lp-text2);line-height:1.35;margin-top:4px;max-width:520px}
        .lp-proj-edit-tabs{padding:8px 10px;background:color-mix(in srgb, var(--lp-bg) 45%, var(--lp-card))}
        .lp-modal-stack.lp-proj-modal-stack{display:grid;gap:14px}
        .lp-modal .lp-modal-block.lp-proj-edit-section{border-left:3px solid color-mix(in srgb, var(--lp-accent) 32%, var(--lp-border));padding-left:12px;border-radius:0 12px 12px 0}
        .lp-modal .lp-modal-block.lp-proj-edit-section .lp-modal-title{font-size:10px;letter-spacing:.1em;color:var(--lp-text3)}
        .lp-week-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;margin-top:6px}
        .lp-day-cell{border:1px solid color-mix(in srgb, var(--lp-border) 85%, #fff);border-radius:8px;padding:6px 4px;text-align:center;cursor:pointer;background:color-mix(in srgb, var(--lp-card) 96%, var(--lp-bg))}
        .lp-day-cell .d{font-size:9px;color:var(--lp-text3)}
        .lp-day-cell .v{font-size:10px;font-weight:700;margin-top:2px}
        .lp-cal-grid{display:grid;grid-template-columns:60px repeat(7,minmax(0,1fr));gap:3px;margin-top:6px}
        .lp-cal-cell{border:1px solid color-mix(in srgb, var(--lp-border) 84%, #fff);border-radius:7px;padding:5px 4px;font-size:9px;text-align:center;cursor:pointer;background:color-mix(in srgb, var(--lp-card) 96%, var(--lp-bg))}
      `}</style>
    <div className="lp-app">
      <div className="lp-top-shell">
      {/* Header */}
      <div className="lp-header-row">
        <div style={{display:"flex",alignItems:"center",gap:10,minWidth:0}}>
          <img
            src="/Cellios_Logo_Schrift_weiß.png"
            alt="Cellios"
            style={{height:34,width:"auto",objectFit:"contain"}}
            onError={e=>{
              if(e.currentTarget.src.includes("Schrift_weiß")){
                e.currentTarget.src="/Cellios_Logo_schwarz_Schrift_Logo_Horizontal (1).png";
                return;
              }
              e.currentTarget.style.display="none";
            }}
          />
          <div style={{display:"grid",lineHeight:1.1}}>
            <span style={{fontSize:16,fontWeight:600,letterSpacing:".02em"}}>Cellios Launchpad</span>
            <span style={{fontSize:10,color:C.t3,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{s.name}</span>
          </div>
        </div>
        <div style={{display:"flex",gap:4,alignItems:"center"}}>
          <span style={{fontSize:10,color:C.t3,maxWidth:220,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{session?.user?.email||"angemeldet"}</span>
          <Badge color={s.userRole===ROLE_LEITUNG?"blue":"teal"}>{s.userRole||ROLE_MITARBEITEND}</Badge>
          {roleCanWi(s)&&<Btn color={s.wiMode?"wi":undefined} onClick={()=>up(x=>{x.wiMode=!x.wiMode;})}>{s.wiMode?"✦ Was-wäre-wenn AN":"Was-wäre-wenn"}</Btn>}
          <Btn small onClick={()=>{const n=window.prompt("Speicherstand-Name:");if(n)saveSt(n);}}>Speichern</Btn>
          <Btn small onClick={async()=>{await supabase.auth.signOut();}}>Logout</Btn>
        </div>
      </div>
      {s.wiMode&&<div style={{background:"rgba(55,138,221,0.08)",borderRadius:8,padding:"6px 10px",fontSize:10,color:C.bl8,marginBottom:8}}>Was-wäre-wenn Modus aktiv — Planungs-Elemente (blau markiert) werden in Berechnungen einbezogen. Deaktiviere den Modus um nur bestätigte Daten zu sehen.</div>}

      {/* Tabs */}
      <div className="lp-tab-shell">
      <div className="lp-tabbar">
        {TABS.filter(t=>roleTabVisible(s,t.id)).map(t=> <button key={t.id} type="button" onClick={()=>setTab(t.id)} className={`lp-tab${tab===t.id?" active":""}`}>{t.l}</button>)}
      </div>
      </div>
      </div>
      <div className="lp-main-content">
      {(tab==="survey"||tab==="onedrive")&&<ModulePage title={tab==="survey"?"Umfragen":"OneDrive"} subtitle="Integration in Vorbereitung.">
        <EmptyState
          title={`${tab==="survey"?"Umfragen":"OneDrive"} Integration folgt`}
          description="Dieser Bereich wird als nächstes ausgebaut. Bald findest du hier eine voll integrierte, produktionsreife Ansicht im gleichen Dashboard-Stil."
        />
      </ModulePage>}

      {tab==="buy"&&<PurchasingPage
        SH={SH} Btn={Btn} Card={Card} Num={Num} IR={IR} Sel={Sel} Badge={Badge}
        C={C} s={s} roleCanEdit={roleCanEdit} ROLE_LEITUNG={ROLE_LEITUNG} fE={fE} todayIsoDate={todayIsoDate}
        BUY_TABS={BUY_TABS} BUY_STATUS_OPTIONS={BUY_STATUS_OPTIONS} REQ_STATUS_OPTIONS={REQ_STATUS_OPTIONS} PURCHASE_PAYMENT_STATUS_OPTIONS={PURCHASE_PAYMENT_STATUS_OPTIONS}
        buySubTab={buySubTab} setBuySubTab={setBuySubTab} loadProcurement={loadProcurement} exportProcurementData={exportProcurementData} exportBusy={exportBusy}
        procErr={procErr} procMsg={procMsg} reqErr={reqErr} reqMsg={reqMsg} supplierErr={supplierErr} supplierMsg={supplierMsg} invErr={invErr} invMsg={invMsg} procAuditErr={procAuditErr}
        procLoading={procLoading} reqLoading={reqLoading} supplierLoading={supplierLoading} invLoading={invLoading} procAuditLoading={procAuditLoading}
        procPurchases={procPurchases} procAuditRows={procAuditRows}
        procForm={procForm} setProcForm={setProcForm} procBusy={procBusy} createPurchase={createPurchase} procSearch={procSearch} setProcSearch={setProcSearch} procStatusFilter={procStatusFilter} setProcStatusFilter={setProcStatusFilter} updatePurchaseStatus={updatePurchaseStatus}
        reqForm={reqForm} setReqForm={setReqForm} reqBusy={reqBusy} createRequisition={createRequisition} reqSearch={reqSearch} setReqSearch={setReqSearch} reqStatusFilter={reqStatusFilter} setReqStatusFilter={setReqStatusFilter} reqRows={reqRows} updateReqStatus={updateReqStatus} createPurchaseFromReq={createPurchaseFromReq}
        supplierForm={supplierForm} setSupplierForm={setSupplierForm} supplierBusy={supplierBusy} createSupplier={createSupplier} supplierSearch={supplierSearch} setSupplierSearch={setSupplierSearch} supplierRows={supplierRows} setSupplierRows={setSupplierRows}
        receiptPurchaseNo={receiptPurchaseNo} setReceiptPurchaseNo={setReceiptPurchaseNo} receiptStatus={receiptStatus} setReceiptStatus={setReceiptStatus} applyReceiptStatus={applyReceiptStatus}
        invForm={invForm} setInvForm={setInvForm} invBusy={invBusy} createInvoice={createInvoice} invRows={invRows}
      />}


      {/* ══ DASHBOARD ══ */}
      {tab==="dash"&&<DashboardPage
        s={s}
        fE={fE}
        nb={nb}
        proj={proj}
        rs={rs}
        ar={ar}
        ew={ew}
        ai={ai}
        buyKpis={buyKpis}
        procPurchases={procPurchases}
        invRows={invRows}
        projOverview={projOverview}
        weeklyCashData={weeklyCashData}
        kpiRows={kpiRows}
        Num={Num}
        CashChart={CashChart}
        KpiTile={KpiTile}
        setModal={setModal}
      />}

      {/* ══ KPIs ══ */}
      {tab==="kpi"&&<ModulePage title="KPIs" subtitle="Zentrale Kennzahlen aus Cashflow, Portfolio und Risiko-Engine.">
        <div className="lp-grid-4">
          <MetricCard title="Kennzahlen gesamt" value={kpiRows.length} trend="alle Kategorien" />
          <MetricCard title="Finanz-KPIs" value={kpiRows.filter(k=>k.cat==="Finanzen").length} status={kpiRows.some(k=>k.cat==="Finanzen"&&Number(k.v)<0)?"Warnung":"OK"} />
          <MetricCard title="Risiko-KPIs" value={kpiRows.filter(k=>k.cat==="Risiken").length} status={kpiRows.some(k=>k.cat==="Risiken"&&Number(k.v)>0)?"Warnung":"OK"} />
          <MetricCard title="Portfolio-KPIs" value={kpiRows.filter(k=>k.cat==="Portfolio").length} trend="projektorientiert" />
        </div>
        <div className="lp-surface">
          <SectionHeader title="KPI-Detailansicht" description="Berechnet aus Cashflow-Modell, Portfolio und Risiko-Engine (keine manuellen Importe)." />
          {kpiRows.length===0&&<EmptyState title="Keine KPIs verfügbar" description="Sobald Daten vorliegen, erscheinen hier die relevanten Kennzahlen." />}
          {[...new Set(kpiRows.map(k=>k.cat))].map(cat=> <div key={cat}>
            <div className="lp-kpi-cat">{cat}</div>
            <div className="lp-kpi-grid lp-kpi-grid--tab">
              {kpiRows.filter(k=>k.cat===cat).map(k=> <KpiTile key={k.id} k={k} showSource onClick={()=>setModal({type:"kpi",id:k.id})}/>)}
            </div>
          </div>)}
        </div>
      </ModulePage>}

      {/* ══ CASHFLOW ══ */}
      {tab==="cash"&&<ModulePage title="Cashflow & Finanzen" subtitle="Liquidität, Kostenstruktur und Monatsplanung im Planungshorizont."><div className="lp-tab-view lp-cashflow">
        <div className="lp-grid-4">
          <MetricCard title="Aktuelle Liquidität" value={fE(s.cash)} status={s.cash<50000?"Warnung":"OK"} />
          <MetricCard title="Runway (Plan)" value={`${proj.rw>=s.pm?`${s.pm}+`:proj.rw} Mo.`} status={proj.rw<6?"Kritisch":proj.rw<12?"Warnung":"OK"} />
          <MetricCard title="Monatlicher Burn" value={fE(nb)} status={nb>s.cash/6?"Warnung":"OK"} />
          <MetricCard title="Pipeline (gewichtet)" value={fE(Math.round(s.deals.reduce((a,d)=>a+d.val*(d.prob/100),0)))} trend={`${s.deals.length} Deals`} />
        </div>
        <div className="lp-cash-subtab-wrap">
          <div className="lp-tabbar">{CASH_TABS.map(t=> <button key={t.id} type="button" className={`lp-tab${cashSubTab===t.id?" active":""}`} onClick={()=>setCashSubTab(t.id)}>{t.l}</button>)}</div>
        </div>

        {cashSubTab==="plan"&&<>
        <div className="lp-surface lp-cf-hero">
          <div className="lp-cf-hero-head">
            <div>
              <div className="lp-cf-hero-title">Cashflow-Verlauf</div>
              <div className="lp-cf-hero-sub">Wochenbasierte Simulation: wiederkehrende Posten gleichmäßig pro Woche, Einmalzahlungen in der geplanten Woche. Mit der Maus über die Grafik fahren für Details.</div>
            </div>
            <div className="lp-cf-statbar">
              <div className="lp-cf-stat"><span>Liquidität</span><strong>{fE(s.cash)}</strong></div>
              <div className="lp-cf-stat"><span>Runway (Plan)</span><strong>{proj.rw>=s.pm?`${s.pm}+`:proj.rw} Mo.</strong></div>
              <div className="lp-cf-stat"><span>Pipeline (gew.)</span><strong>{fE(Math.round(s.deals.reduce((a,d)=>a+d.val*(d.prob/100),0)))}</strong></div>
            </div>
          </div>
          <div className="lp-cf-chartbox">
            <CashChart data={weeklyCashData} height={248}/>
          </div>
          <div className="lp-cf-legend-html">
            <span><span className="lp-cf-dot" style={{background:"rgba(220,38,38,0.38)"}}/> Kosten</span>
            <span><span className="lp-cf-dot" style={{background:"rgba(22,163,74,0.32)"}}/> Einnahmen</span>
            <span><span className="lp-cf-dot" style={{background:"var(--lp-accent)",opacity:.88}}/> Cash</span>
            <span>Erreicht der Plan Cash ≤ 0, erscheint eine rote Markierung in der Grafik.</span>
          </div>
        </div>

        <div className="lp-surface lp-cf-panel">
          <SH>Fixkosten nach Kategorie</SH>
          <p className="lp-cf-help">Gruppierte Fixkosten pro Monat. Bereich aufklappen, um Positionen anzupassen oder neue Posten in einer Kategorie hinzuzufügen.</p>
          <div className="lp-cf-cat-list">
            {Object.entries(catCosts).map(([cat,total])=> <div key={cat} className="lp-cf-cat-row">
              <div className="lp-cf-cat-head" role="button" tabIndex={0} onClick={()=>setCatOpen(catOpen===cat?null:cat)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();setCatOpen(catOpen===cat?null:cat);}}}>
                <span className="lp-cf-chev">{catOpen===cat?"▾":"▸"}</span>
                <span className="lp-cf-cat-name">{cat}</span>
                <span className="lp-cf-barwrap"><Bar value={(total/Math.max(1,totalFC))*100} max={100} h={6} track="soft"/></span>
                <span className="lp-cf-cat-amt">{fE(total)}</span>
                <span className="lp-cf-cat-pct">{Math.round(total/Math.max(1,totalFC)*100)}%</span>
              </div>
              {catOpen===cat&&<div className="lp-cf-cat-body">
                {s.costs.filter(c=>c.cat===cat).map(c=> <div key={c.id} className="lp-cf-cat-line">
                  <label>{c.n}</label>
                  <input className="lp-range" type="range" min={0} max={15000} step={100} value={c.amt} onChange={e=>upd("costs",c.id,{amt:+e.target.value})} style={{flex:1}}/>
                  <span style={{minWidth:56,textAlign:"right",fontWeight:600,fontVariantNumeric:"tabular-nums"}}>{fE(c.amt)}</span>
                  <Btn small color="danger" onClick={()=>rm("costs",c.id)}>×</Btn>
                </div>)}
                <Btn small color="primary" onClick={()=>add("costs",{n:"Neu",amt:0,cat})}>+ Posten</Btn>
              </div>}
            </div>)}
          </div>
          <div className="lp-cf-cat-total">
            <span>Summe Fixkosten / Monat</span>
            <strong>{fE(totalFC)}</strong>
          </div>
        </div>

        <div className="lp-surface lp-cf-panel">
          <SectionHeader title="Monatsplanung" description={`Alle Werte aus dem Planungshorizont (${s.pm} Monate).`} />
          <p className="lp-cf-help">Alle Werte aus dem Planungshorizont ({s.pm} Monate). Zeile anklicken für die Wochenaufschlüsselung — dieselbe Logik wie in der Grafik oben.</p>
          <div className="lp-cf-table-wrap">
            <table className="lp-cf-table">
              <thead><tr>{["Monat","MRR","Deals","Proj.","Fund.","Σ Ein","Team","Fix","Einkauf","Σ Aus","Netto","Cash"].map(h=> <th key={h}>{h}</th>)}</tr></thead>
              <tbody>{proj.months.map((m,i)=> <tr key={i} className={m.cash<0?"lp-cf-row-warn":""} onClick={()=>setModal({type:"cash-week",month:i})} style={{cursor:"pointer"}}>
                <td>{m.label}</td>
                <td style={{color:C.g8}}>{fE(m.mrr)}</td>
                <td style={{color:C.tl8}}>{m.dr>0?fE(m.dr):"—"}</td>
                <td style={{color:C.p8}}>{m.pr>0?fE(m.pr):"—"}</td>
                <td style={{color:C.bl8}}>{m.fi>0?fE(m.fi):"—"}</td>
                <td style={{fontWeight:600}}>{fE(m.totalIn)}</td>
                <td style={{color:C.r8}}>{fE(m.tc)}</td>
                <td style={{color:C.r8}}>{fE(m.fc)}</td>
                <td style={{color:C.co8}}>{m.pc>0?fE(m.pc):"—"}</td>
                <td style={{fontWeight:600,color:C.r8}}>{fE(m.total)}</td>
                <td style={{fontWeight:600,color:m.net>=0?C.g8:C.r8}}>{fE(m.net)}</td>
                <td style={{fontWeight:600,color:m.cash<50000?C.r8:C.t,display:"flex",justifyContent:"flex-end",gap:6,alignItems:"center"}}>{fE(m.cash)} <StatusBadge status={m.cash<0?"Kritisch":m.cash<50000?"Warnung":"OK"} /></td>
              </tr>)}</tbody>
            </table>
          </div>
          <p className="lp-cf-table-note">Hinweis: Team umfasst Personalkosten inkl. geplanter Hires ab Startmonat. Einkauf = projektbezogene Beschaffung im jeweiligen Monat.</p>
        </div>
        </>}

        {cashSubTab==="exp"&&<CashflowSoon which="exp"/>}
        {cashSubTab==="inc"&&<CashflowSoon which="inc"/>}
        {cashSubTab==="ledger"&&<CashflowSoon which="ledger"/>}
      </div></ModulePage>}

      {/* ══ SALES / CRM ══ */}
      {tab==="sales"&&<ModulePage title="Sales & CRM" subtitle="Pipeline, Kontakte und Unternehmen mit konsistenter Vertriebsübersicht."><div className="lp-tab-view lp-crm">
        <div className="lp-grid-4">
          <MetricCard title="Deals gesamt" value={(s.deals||[]).length} trend="aktive Pipeline" />
          <MetricCard title="Pipeline (gew.)" value={fE(s.deals.reduce((a,d)=>a+d.val*(d.prob/100),0))} />
          <MetricCard title="Kontakte" value={(s.contacts||[]).length} status={(s.contacts||[]).length===0?"Warnung":"OK"} />
          <MetricCard title="Unternehmen" value={(s.companies||[]).length} status={(s.companies||[]).length===0?"Warnung":"OK"} />
        </div>
        <div className="lp-cash-subtab-wrap">
          <div className="lp-tabbar">{SALES_TABS.map(t=> <button key={t.id} type="button" className={`lp-tab${salesSubTab===t.id?" active":""}`} onClick={()=>setSalesSubTab(t.id)}>{t.l}</button>)}</div>
        </div>

        {salesSubTab==="pipeline"&&<>
        <SH right={<div style={{display:"flex",gap:3,flexWrap:"wrap"}}>{s.wiMode&&<Btn color="wi" onClick={()=>add("deals",{name:"Plan-Deal",co:"",companyId:"",contactId:"",prob:30,val:10000,close:3,cycle:3,stage:"Lead",owner:memberKey(s.team[0])||"",channel:"Outbound",contact:"",nextStep:"",comp:"",risk:"",expMrr:0,pay:[],proc:[],work:[],notes:"",noteLog:[],wi:true})}>+ Plan-Deal</Btn>}<Btn color="primary" onClick={()=>add("deals",{name:"Neuer Deal",co:"",companyId:"",contactId:"",prob:30,val:10000,close:3,cycle:3,stage:"Lead",owner:memberKey(s.team[0])||"",channel:"Outbound",contact:"",nextStep:"",comp:"",risk:"",expMrr:0,pay:[],proc:[],work:[],notes:"",noteLog:[],wi:false})}>+ Deal</Btn></div>}>CRM & Vertrieb — Pipeline</SH>
        <SectionHeader title="CRM & Vertrieb — Pipeline" description="Opportunities mit gewichteter Pipeline. Verknüpfen Sie Deals im Detail mit Unternehmen und Kontakten aus dem CRM." />
        {s.deals.map(d=>{const coL=crmDealCompanyLabel(d,s);const ctL=crmDealContactLabel(d,s);return <Card key={d.id} wi={d.wi}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:4,flexWrap:"wrap",gap:3}}>
            <div style={{display:"flex",alignItems:"center",gap:4,flexWrap:"wrap"}}>{d.wi&&<Badge color="blue">Plan</Badge>}<span style={{fontWeight:500}}>{d.name}</span>{coL&&<span style={{fontSize:10,color:C.t3}}>@ {coL}</span>}{d.owner&&<Badge color="teal">{d.owner}</Badge>}{d.channel&&<Badge color="purple">{d.channel}</Badge>}</div>
            <div style={{display:"flex",gap:3}}><Badge color={d.prob>=70?"green":d.prob>=40?"amber":"red"}>{d.prob}%</Badge><Badge color="purple">{fE(d.val)}</Badge><Badge color="teal">{d.stage}</Badge><Btn small onClick={()=>setModal({type:"deal",id:d.id})}>Details</Btn><Btn small color="danger" onClick={()=>rm("deals",d.id)}>×</Btn></div>
          </div>
          <SR label="Wert" value={d.val} min={1e3} max={5e5} step={1e3} onChange={v=>upd("deals",d.id,{val:v})} format={fmt} suffix=" €" wi={d.wi}/>
          <SR label="Wahrscheinlichkeit" value={d.prob} min={5} max={95} step={5} onChange={v=>upd("deals",d.id,{prob:v})} suffix="%" wi={d.wi}/>
          <SR label="Closing" value={d.close} min={0} max={s.pm-1} step={1} onChange={v=>upd("deals",d.id,{close:v})} format={v=>mL(v,s.sy,s.sm)} wi={d.wi}/>
          {(d.nextStep||ctL||d.risk)&&<div style={{fontSize:10,color:C.t2,marginTop:2}}>Kontakt: {ctL||"—"} · Next: {d.nextStep||"—"} · Risiko: {d.risk||"—"}</div>}
        </Card>;})}
        </>}

        {salesSubTab==="contacts"&&<>
        <SH right={<Btn color="primary" onClick={()=>add("contacts",{firstName:"Neu",lastName:"",email:"",phone:"",role:"",companyId:((s.companies||[])[0]||{}).id||"",notes:""})}>+ Kontakt</Btn>}>Kontakte</SH>
        <p className="lp-crm-intro">Personen mit Rolle und Zuordnung zu einem Unternehmen. Auswahl im Deal-Detail über „Primärkontakt“.</p>
        <div className="lp-crm-grid">
          {(s.contacts||[]).map(c=>{const co=crmCompanyById(s,c.companyId);return <div key={c.id} className="lp-crm-card" onClick={()=>setModal({type:"crm-contact",id:c.id})}>
            <div style={{fontWeight:600,fontSize:12,marginBottom:3}}>{crmContactDisplay(c)}</div>
            <div style={{fontSize:10,color:C.t3}}>{c.role||"—"}{co&&<> · <span style={{color:C.t2}}>{co.name}</span></>}</div>
            {c.email&&<div style={{fontSize:10,color:C.t2,marginTop:4}}>{c.email}</div>}
          </div>;})}
        </div>
        {(s.contacts||[]).length===0&&<EmptyState title="Noch keine Kontakte vorhanden" description="Legen Sie den ersten Kontakt an, um Deals sauber zuzuordnen." />}
        </>}

        {salesSubTab==="companies"&&<>
        <SH right={<Btn color="primary" onClick={()=>add("companies",{name:"Neues Unternehmen",industry:"",city:"",country:"DE",website:"",notes:""})}>+ Unternehmen</Btn>}>Unternehmen</SH>
        <p className="lp-crm-intro">Firmenstammdaten für Account-basiertes Selling. Deals verlinken Sie über „Unternehmen“ im Deal-Detail; die Pipeline bleibt die finanzielle Wahrheit.</p>
        <div className="lp-crm-grid">
          {(s.companies||[]).map(co=>{
            const nDeals=(s.deals||[]).filter(d=>d.companyId===co.id).length;
            const nCt=(s.contacts||[]).filter(c=>c.companyId===co.id).length;
            return <div key={co.id} className="lp-crm-card" onClick={()=>setModal({type:"crm-company",id:co.id})}>
              <div style={{fontWeight:600,fontSize:12,marginBottom:3}}>{co.name}</div>
              <div style={{fontSize:10,color:C.t3}}>{co.industry||"Branche offen"}{co.city&&<> · {co.city}</>}</div>
              <div style={{fontSize:9,color:C.t3,marginTop:6,display:"flex",gap:8}}><span>{nDeals} Deal{nDeals===1?"":"s"}</span><span>{nCt} Kontakt{nCt===1?"":"e"}</span></div>
            </div>;
          })}
        </div>
        {(s.companies||[]).length===0&&<EmptyState title="Noch keine Unternehmen vorhanden" description="Erfassen Sie ein Unternehmen für strukturierte CRM-Zuordnung." />}
        </>}

        {salesSubTab==="activities"&&<CrmSoon/>}
      </div></ModulePage>}

      {/* ══ CAPACITY ══ */}
      {tab==="cap"&&<ModulePage title="Mitarbeitende & Kapazität" subtitle="Teamstruktur, Hiring und Auslastung über den Planungshorizont."><div className="lp-tab-view lp-cap">
        <div className="lp-cash-subtab-wrap">
          <div className="lp-tabbar">{CAP_TABS.map(t=> <button key={t.id} type="button" className={`lp-tab${capTab===t.id?" active":""}`} onClick={()=>setCapTab(t.id)}>{t.l}</button>)}</div>
        </div>
        {capTab==="people"&&<>
          <SectionHeader title="Team & Hiring" description="Stammdaten pro Person, gruppiert nach Abteilung. Kosten und Wochenstunden fließen in Cashflow und Kapazität." actions={<Btn color="primary" onClick={()=>add("team",{name:"Neu",role:"Rolle",email:"",cost:5000,cnt:1,hw:40,dept:"Sonstiges",workdays:[1,1,1,1,1,0,0]})}>+ Person</Btn>} />
          {capPeopleSummary&&<div style={{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:8,marginBottom:10}}>
            <MetricCard title="Personen" value={String(capPeopleSummary.headcount)} trend="im Team erfasst"/>
            <MetricCard title="FTE (Σ)" value={String(capPeopleSummary.fte)} trend="Summe Anzahl"/>
            <MetricCard title="Personalkosten" value={fE(capPeopleSummary.monthly)} trend="pro Monat (Plan)"/>
            <MetricCard title="Aktive Hires" value={String(capPeopleSummary.hiresOn)} status={capPeopleSummary.hiresOn>0?"Aktiv":"OK"} />
          </div>}
          {(()=>{const deptGroups=(s.team||[]).reduce((acc,t)=>{const k=t.dept||"Sonstiges";(acc[k]=acc[k]||[]).push(t);return acc;},{});
            const deptSorted=Object.entries(deptGroups).sort(([a],[b])=>a.localeCompare(b,"de"));
            const deptKeys=deptSorted.map(([k])=>k);
            return <div className="lp-surface">
            <div className="lp-cap-toolbar">
              <span style={{fontSize:10,color:C.t3,marginRight:4}}>Abteilungen:</span>
              <Btn small onClick={()=>setDeptOpen(Object.fromEntries(deptKeys.map(k=>[k,true])))}>Alle aufklappen</Btn>
              <Btn small onClick={()=>setDeptOpen(Object.fromEntries(deptKeys.map(k=>[k,false])))}>Alle zuklappen</Btn>
            </div>
            {deptSorted.length===0&&<EmptyState title="Noch keine Teammitglieder" description="Lege die erste Person an, um Kapazität und Kosten zu planen." />}
            {deptSorted.map(([dept,members])=>{const open=deptOpen[dept]??true;return <div key={dept} style={{marginBottom:8}}>
              <div className="lp-dept-header" onClick={()=>setDeptOpen(p=>({...p,[dept]:!open}))} role="button" tabIndex={0} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();setDeptOpen(p=>({...p,[dept]:!open}));}}}>
                <span style={{color:C.t3,width:12,textAlign:"center"}}>{open?"▾":"▸"}</span>
                <span style={{flex:1}}>{dept}</span>
                <span className="lp-stat-chip">{members.length}</span>
              </div>
              {open&&<div className="lp-dept-members">
                {members.map(t=> <div key={t.id} className="lp-member-row" onClick={()=>setModal({type:"person",id:t.id})} style={{cursor:"pointer"}}>
                  <div className="lp-member-main">
                    <span className="lp-member-name">{memberKey(t)}</span>
                    <div className="lp-member-meta">
                      <Badge color="teal">{t.role}</Badge>
                      <Badge color="blue">{t.dept||"—"}</Badge>
                      {t.email&&<span style={{fontSize:9,color:C.t3,maxWidth:160,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}} title={t.email}>{t.email}</span>}
                    </div>
                  </div>
                  <div className="lp-member-stats">
                    <span className="lp-stat-chip">{t.cnt||1}x</span>
                    <span className="lp-stat-chip">{Math.round(effectiveWeeklyHours(t))}h/Woche</span>
                    <span className="lp-stat-chip">{fE(t.cost)}</span>
                  </div>
                  <Btn small color="danger" onClick={e=>{e.stopPropagation();rm("team",t.id);}}>×</Btn>
                </div>)}
              </div>}
            </div>;})}
          </div>;})()}
          <SectionHeader title="Geplante Hires" description="Zukünftige Rollen mit Startmonat. Nur eingeschaltete Stellen erhöhen die Personalkosten im Modell." actions={<div style={{display:"flex",gap:3,flexWrap:"wrap"}}>{s.wiMode&&<Btn color="wi" onClick={()=>add("hires",{role:"Plan-Hire",cost:5000,mo:3,on:true,hw:40,dept:"Tech",rampUp:2,wi:true})}>+ Plan</Btn>}<Btn color="primary" onClick={()=>add("hires",{role:"Neue Stelle",cost:5000,mo:3,on:false,hw:40,dept:"Tech",rampUp:1})}>+ Hire</Btn></div>} />
          {(s.hires||[]).length===0&&<EmptyState title="Keine geplanten Hires" description="Erfasse optional neue Stellen über „+ Hire“." />}
          {(s.hires||[]).map(h=> <Card key={h.id} wi={h.wi}><div style={{display:"flex",alignItems:"center",gap:6,fontSize:11}}><Tog on={!!h.on} set={v=>upd("hires",h.id,{on:v})}/>{h.wi&&<Badge color="blue">Plan</Badge>}<span style={{flex:1,fontWeight:500}}>{h.role}</span><div className="lp-hire-meta"><span className="lp-stat-chip">{fE(h.cost)}</span><span className="lp-stat-chip">ab {mL(h.mo||0,s.sy,s.sm)}</span><span className="lp-stat-chip">{h.rampUp||0} Mo. Einarbeitung</span></div><Btn small onClick={()=>setModal({type:"hire",id:h.id})}>✎</Btn><Btn small color="danger" onClick={()=>rm("hires",h.id)}>×</Btn></div></Card>)}
        </>}
        {capTab==="capacity"&&<div className="lp-surface">
          <SH>Kapazität &amp; Auslastung</SH>
          <p className="lp-crm-intro" style={{marginTop:-4}}>Rollenlast aus Deals und Projekten über drei Monate; Heatmap zeigt die Verteilung über den Planungshorizont. Der Kalender unten nutzt Arbeitswochen aus dem Reiter „Arbeitszeiten“.</p>
          {(() => {const cal=capacityCalendarMonth(s,capMonth);const selected=cal.rows?.[capWeek]?.[capDay]||{total:0,members:[]};return <>
          <div className="lp-cap-grid">
            <Num label="Ø Auslastung (3 Mo.)" value={`${Math.round((s.team||[]).reduce((a,t)=>a+memberCapacityDetails(s,t).util,0)/Math.max(1,(s.team||[]).length))}%`} />
            <Num label="Rollen >85%" value={`${(s.team||[]).filter(t=>memberCapacityDetails(s,t).util>=85).length}`} status={(s.team||[]).some(t=>memberCapacityDetails(s,t).util>=85)?"warn":"ok"} />
            <Num label="Rollen >100%" value={`${(s.team||[]).filter(t=>memberCapacityDetails(s,t).util>=100).length}`} status={(s.team||[]).some(t=>memberCapacityDetails(s,t).util>=100)?"danger":"ok"} />
          </div>
          {s.team.map(t=>{const d=memberCapacityDetails(s,t);return <div key={t.id} className="lp-cap-card">
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:6}}>
              <div style={{fontSize:11,fontWeight:600}}>{memberKey(t)} <span style={{color:C.t3,fontWeight:500}}>({t.role})</span></div>
              <Badge color={d.util>=100?"red":d.util>=85?"amber":"green"}>{d.util}%</Badge>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:6,marginTop:6}}>
              <Num label="Arbeitsstunden" value={`${fmt(d.workH)}h`} />
              <Num label="Überstunden" value={`${fmt(d.overtimeH)}h`} status={d.overtimeH>0?"warn":"ok"} />
              <Num label="Frei (3 Mo.)" value={`${fmt(d.free)}h`} status={d.free<40?"warn":"ok"} />
              <Num label="Aktion" value={d.action} />
            </div>
            <div style={{marginTop:6}}><Bar value={d.util} max={100} h={6} track="soft" color={d.util>=100?C.r8:d.util>=85?C.a8:C.g8}/></div>
            <div className="lp-heat-strip">
              {d.monthUtil.map((u,i)=><div key={i} title={`${mS(i,s.sm)}: ${u}%`} style={{height:10,borderRadius:2,background:u>=100?"rgba(220,38,38,.6)":u>=85?"rgba(217,119,6,.55)":"rgba(22,163,74,.42)"}} />)}
            </div>
          </div>;})}
          <div className="lp-cap-card">
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:6}}>
              <div style={{fontSize:11,fontWeight:600}}>Kalender Arbeitsstunden (Monatsbasis)</div>
              <div style={{display:"flex",gap:4,flexWrap:"wrap"}}>{Array.from({length:12},(_,i)=><Btn key={i} small color={capMonth===i?"primary":undefined} onClick={()=>{setCapMonth(i);setCapWeek(0);setCapDay(0);}}>{mS(i,s.sm)}</Btn>)}</div>
            </div>
            <div style={{fontSize:10,color:C.t2,marginTop:4}}>Monat: {cal.monthLabel} · Klick auf Woche/Tag für Detailansicht.</div>
            <div className="lp-cal-grid">
              <div />
              {cal.labels.map((d,i)=><div key={i} style={{fontSize:9,color:C.t3,textAlign:"center"}}>{d}</div>)}
              {cal.rows.map((week,wi)=><Fragment key={wi}>
                <div className="lp-cal-cell" onClick={()=>setCapWeek(wi)} style={{fontWeight:600,background:capWeek===wi?C.bl50:undefined,color:capWeek===wi?C.bl8:undefined}}>W{wi+1}</div>
                {week.map((cell,di)=>{const sel=capWeek===wi&&capDay===di;return <div key={`c-${wi}-${di}`} className="lp-cal-cell" onClick={()=>{setCapWeek(wi);setCapDay(di);}} style={{background:sel?C.bl50:undefined,color:sel?C.bl8:undefined}}>
                  <div style={{fontWeight:700}}>{cell.total}h</div>
                  <div style={{color:C.t3}}>{cell.members.length} MA</div>
                </div>;})}
              </Fragment>)}
            </div>
            <div style={{marginTop:8}}>
              <div style={{fontSize:10,fontWeight:600,marginBottom:4}}>Detail: Woche {capWeek+1} · {cal.labels[capDay]} · {selected.total}h</div>
              {selected.members.length===0&&<div style={{fontSize:10,color:C.t3}}>Keine geplanten Arbeitsstunden.</div>}
              {selected.members.map((m,idx)=><div key={idx} style={{display:"flex",justifyContent:"space-between",padding:"3px 0",borderBottom:`0.5px solid ${C.b}`,fontSize:10}}><span>{m.name} <span style={{color:C.t3}}>({m.role})</span></span><span style={{fontWeight:600}}>{m.hours}h</span></div>)}
            </div>
          </div>
          </>})()}
        </div>}
        {capTab==="hours"&&<div className="lp-surface">
          <SH>Arbeitszeiten</SH>
          <p className="lp-crm-intro" style={{marginTop:-4}}>Pro Person: Basis-Stunden und welche Wochentage gearbeitet wird (Volltag / Halbtag / Frei). Daraus ergeben sich effektive Wochenstunden und die Kalenderansicht unter „Kapazität“.</p>
          {s.team.map(t=>{const cap=(effectiveWeeklyHours(t)*4.33*(s.pm||12)*(t.cnt||1));const wd=t.workdays||[1,1,1,1,1,0,0];const dayLabels=["Mo","Di","Mi","Do","Fr","Sa","So"];return <div key={t.id} className="lp-hours-card"><div style={{display:"flex",justifyContent:"space-between",fontSize:10,marginBottom:5,alignItems:"center",flexWrap:"wrap",gap:4}}><span style={{fontWeight:600}}>{memberKey(t)} <span style={{color:C.t3,fontWeight:500}}>({t.role})</span></span><span style={{color:C.t2}}>Effektiv: {Math.round(effectiveWeeklyHours(t))}h/Woche · Kapazität: {fmt(cap)}h / Horizont</span></div><SR label="Basis h/Woche" value={t.hw||40} min={10} max={50} step={1} onChange={v=>upd("team",t.id,{hw:v})}/>
            <div className="lp-week-grid">
              {dayLabels.map((d,di)=>{const val=Math.max(0,Math.min(1,Number(wd[di])||0));const txt=val>=1?"Volltag":val>=0.5?"Halbtag":"Frei";const bg=val>=1?C.bl50:val>=0.5?"#FFF4E6":"transparent";const col=val>=1?C.bl8:val>=0.5?C.a8:C.t2;return <button key={d} className="lp-day-cell" onClick={()=>{const n=[...wd];const cur=Math.max(0,Math.min(1,Number(n[di])||0));const nxt=cur>=1?0.5:cur>=0.5?0:1;n[di]=nxt;upd("team",t.id,{workdays:n});}} style={{background:bg,color:col}}>
                <div className="d">{d}</div><div className="v">{txt}</div>
              </button>;})}
            </div>
            <div style={{fontSize:10,color:C.t2,marginTop:6}}>Klick pro Tag wechselt: Volltag → Halbtag → Frei.</div>
          </div>;})}
        </div>}
      </div></ModulePage>}

      {/* ══ PROJECTS ══ */}
      {tab==="proj"&&<ModulePage title="Projekte" subtitle="Projektstatus, Meilensteine, Kapazität und Risiken in einer integrierten Sicht."><div className="lp-tab-view lp-proj">
        <div className="lp-grid-4">
          <MetricCard title="Aktive Projekte" value={projectPortfolio.active.toString()} trend={`${(s.projects||[]).length} erfasst`} />
          <MetricCard title="Gesamtbudget" value={fE(projectPortfolio.budget)} status={projectPortfolio.proc>projectPortfolio.budget&&projectPortfolio.budget>0?"Warnung":"OK"} />
          <MetricCard title="Geplante Erlöse" value={fE(projectPortfolio.revenue)} trend={`Potenzial ${fE(projectPortfolio.revenue-projectPortfolio.proc)}`} />
          <MetricCard title="Engineering Stunden" value={`${fmt(projectPortfolio.hours)} h`} trend="über alle Projekte" />
        </div>
        <Card>
          <SectionHeader
            title="Projektsteuerung für komplexe Anlagen (HW + SW + Linie)"
            description="Alle Eingaben wirken systemweit: Einkauf in Cashflow, Stunden in Kapazität, Termin- und Abhängigkeitskonflikte in Risiken."
            actions={<div style={{display:"flex",gap:4,flexWrap:"wrap"}}><Btn small onClick={()=>setTab("cash")}>Zum Cashflow</Btn><Btn small onClick={()=>setTab("cap")}>Zur Kapazität</Btn><Btn small onClick={()=>setTab("risk")}>Zu Risiken</Btn></div>}
          />
          <div style={{display:"flex",gap:4,flexWrap:"wrap"}}>
            <StatusBadge status="Einkauf → Cashflow" />
            <StatusBadge status="Stunden → Kapazität" />
            <StatusBadge status="Abhängigkeiten → Risiko" />
            <StatusBadge status="Meilensteine → Finanzierung" />
          </div>
        </Card>
        {roleCanWi(s)&&s.wiMode&&<Card wi>
          <div style={{display:"flex",justifyContent:"space-between",gap:10,alignItems:"flex-start",flexWrap:"wrap",marginBottom:6}}>
            <div>
              <div style={{fontSize:12,fontWeight:700,color:C.t,marginBottom:4}}>Plan-Zusatz · durchschnittliche Auftragslage</div>
              <p className="lp-crm-intro" style={{marginBottom:0,maxWidth:720}}>Schätzen Sie hier <strong>zusätzliche</strong> Projekt-Erlöse, Einkauf und Engineering-Stunden als <strong>Basis pro Monat</strong> (im gewählten Zeitraum). Über <strong>Plan-Quartale</strong> (je 3 Monate ab „Von“) steuern Sie den Auftragsverlauf in Prozent — z. B. linear oder Hockey-Stick — oder tragen Sie eigene Szenarien ein. Wirkt auf Cashflow, Kapazität und Risiko-Checks — nur solange „Was-wäre-wenn“ aktiv ist.</p>
            </div>
            <Badge color="blue">Planannahmen</Badge>
          </div>
          {(()=>{const wb=mergeWiProjectBlend(s.wiProjectBlend);const toDisp=wb.toMo==null||!Number.isFinite(Number(wb.toMo))?s.pm-1:Number(wb.toMo);const span=wiBlendSpan(wb,s);const nQ=wiBlendQuarterCount(span.from,span.to);const effQ=wiBlendEffectiveQuarterPct(wb,s);return <div className="lp-modal-block" style={{marginBottom:0}}>
            <div className="lp-edit-grid">
              <SR label="Von Planmonat" value={wb.fromMo} min={0} max={s.pm-1} step={1} onChange={v=>up(x=>{
                x.wiProjectBlend={...mergeWiProjectBlend(x.wiProjectBlend),fromMo:v};
                const b=mergeWiProjectBlend(x.wiProjectBlend);
                if(b.wiRampPreset==="custom"){
                  const sp=wiBlendSpan(b,x);
                  const n=wiBlendQuarterCount(sp.from,sp.to);
                  let q=[...(b.quarterlyPct||[])];
                  while(q.length<n) q.push(q[q.length-1]??100);
                  if(q.length>n) q=q.slice(0,n);
                  x.wiProjectBlend={...b,quarterlyPct:q};
                }
              })} format={v=>mL(v,s.sy,s.sm)}/>
              <SR label="Bis Planmonat" value={Math.max(wb.fromMo??0,Math.min(s.pm-1,toDisp))} min={0} max={s.pm-1} step={1} onChange={v=>up(x=>{
                x.wiProjectBlend={...mergeWiProjectBlend(x.wiProjectBlend),toMo:v};
                const b=mergeWiProjectBlend(x.wiProjectBlend);
                if(b.wiRampPreset==="custom"){
                  const sp=wiBlendSpan(b,x);
                  const n=wiBlendQuarterCount(sp.from,sp.to);
                  let q=[...(b.quarterlyPct||[])];
                  while(q.length<n) q.push(q[q.length-1]??100);
                  if(q.length>n) q=q.slice(0,n);
                  x.wiProjectBlend={...b,quarterlyPct:q};
                }
              })} format={v=>mL(v,s.sy,s.sm)}/>
            </div>
            <div style={{display:"flex",flexWrap:"wrap",gap:6,alignItems:"center",marginBottom:8}}>
              <span style={{fontSize:10,color:C.t2,fontWeight:600}}>Auftragsverlauf</span>
              {[{id:"flat",l:"Konstant 100%"},{id:"linear",l:"Linear"},{id:"hockey",l:"Hockey-Stick"},{id:"custom",l:"Eigene %"}].map(p=>
                               <Btn key={p.id} type="button" small color={wb.wiRampPreset===p.id?"primary":undefined} onClick={()=>up(x=>{
                  const b=mergeWiProjectBlend(x.wiProjectBlend);
                  if(p.id==="custom"){
                    const seed=wiBlendEffectiveQuarterPct(b,x);
                    x.wiProjectBlend={...b,wiRampPreset:"custom",quarterlyPct:[...seed]};
                  }else{
                    x.wiProjectBlend={...b,wiRampPreset:p.id,quarterlyPct:[]};
                  }
                })}>{p.l}</Btn>)}
            </div>
            {wb.wiRampPreset!=="custom"&&(wb.monthlyRevExtra>0||wb.monthlyProcExtra>0||wb.monthlyHoursExtra>0)&&<div className="lp-subtle-help" style={{marginBottom:8}}>{nQ} Plan-Quartal(e) im Zeitraum · Kurve: {effQ.map((pct,qi)=>`Q${qi+1} ${pct}%`).join(" · ")} (relativ zur Basis-Monatsrate)</div>}
            {wb.wiRampPreset==="custom"&&<div style={{marginBottom:10}}>
              <div className="lp-subtle-help" style={{marginBottom:6}}>Prozent je Quartal (100 % = Ihre Basis-Monatswerte). Q1 = erste drei Monate ab „Von“.</div>
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(148px,1fr))",gap:8}}>
                {Array.from({length:nQ},(_,qi)=>{
                  const mo0=span.from+qi*3;
                  const mo1=Math.min(span.to,span.from+qi*3+2);
                  const qArr=wb.quarterlyPct||[];
                  const val=qArr[qi]??effQ[qi]??100;
                  return <div key={qi}>
                    <div style={{fontSize:9,color:C.t3,marginBottom:3}}>Q{qi+1} · {mL(mo0,s.sy,s.sm)}–{mL(mo1,s.sy,s.sm)}</div>
                    <input type="number" min={0} max={400} value={val} onChange={e=>{
                      const nv=Math.max(0,Math.min(400,+e.target.value||0));
                      up(x=>{
                        const b=mergeWiProjectBlend(x.wiProjectBlend);
                        const sp=wiBlendSpan(b,x);
                        const n=wiBlendQuarterCount(sp.from,sp.to);
                        const arr=Array.from({length:n},(_,j)=>(b.quarterlyPct||[])[j]??wiBlendEffectiveQuarterPct({...b,wiRampPreset:"flat"},x)[j]??100);
                        arr[qi]=nv;
                        x.wiProjectBlend={...b,wiRampPreset:"custom",quarterlyPct:arr};
                      });
                    }} style={{width:"100%",padding:"4px 6px",fontSize:11,borderRadius:6,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
                  </div>;})}
              </div>
            </div>}
            <div className="lp-edit-grid">
              <SR label="Zusatz-Erlöse / Monat" value={wb.monthlyRevExtra||0} min={0} max={2e6} step={500} onChange={v=>up(x=>{x.wiProjectBlend={...mergeWiProjectBlend(x.wiProjectBlend),monthlyRevExtra:Math.max(0,v)};})} format={fmt} suffix=" €"/>
              <SR label="Zusatz-Einkauf / Monat" value={wb.monthlyProcExtra||0} min={0} max={2e6} step={500} onChange={v=>up(x=>{x.wiProjectBlend={...mergeWiProjectBlend(x.wiProjectBlend),monthlyProcExtra:Math.max(0,v)};})} format={fmt} suffix=" €"/>
            </div>
            <div className="lp-edit-grid">
              <SR label="Zusatz Eng.-Std. / Monat" value={wb.monthlyHoursExtra||0} min={0} max={4000} step={10} onChange={v=>up(x=>{x.wiProjectBlend={...mergeWiProjectBlend(x.wiProjectBlend),monthlyHoursExtra:Math.max(0,v)};})} suffix=" h"/>
              <IR label="Schätz. zusätzl. aktive Aufträge" value={wb.equivActiveExtra||0} type="number" onChange={v=>up(x=>{x.wiProjectBlend={...mergeWiProjectBlend(x.wiProjectBlend),equivActiveExtra:Math.max(0,Math.round(Number(v)||0))};})} ph="nur KPI, z. B. 2"/>
            </div>
            <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:5,fontSize:11}}>
              <label style={{minWidth:100,color:C.t2,flexShrink:0}}>Kapazität: Stunden auf</label>
              <select value={wb.capacityOwner||""} onChange={e=>up(x=>{x.wiProjectBlend={...mergeWiProjectBlend(x.wiProjectBlend),capacityOwner:e.target.value};})} style={{flex:1,padding:"3px 6px",fontSize:11,borderRadius:5,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}>
                <option value="">Standard (erste Person)</option>
                {(s.team||[]).map(tm=> <option key={tm.id} value={memberKey(tm)}>{memberKey(tm)} ({tm.role})</option>)}
              </select>
            </div>
            <div className="lp-subtle-help">Leer = erste Person im Team. Stunden wirken in Kapazität / Hiring-Signalen wie eine zusätzliche Last.</div>
          </div>;})()}
        </Card>}
        {(hiringSignals.immediate.length>0||hiringSignals.soon.length>0)&&<Card>
          <SH>Kapazitäts- und Hiring-Frühwarnung (nächste 3 Monate)</SH>
          {hiringSignals.immediate.map(sig=><div key={`i-${sig.role}`} style={{fontSize:11,color:C.r8,marginBottom:4}}>
            <strong>{sig.role}</strong>: {sig.util}% Auslastung ({Math.round(sig.planned)}h / {Math.round(sig.cap)}h). Jetzt Hiring einplanen ({Math.max(1,sig.extraFte)} FTE empfohlen).
          </div>)}
          {hiringSignals.soon.map(sig=><div key={`s-${sig.role}`} style={{fontSize:11,color:C.a8,marginBottom:4}}>
            <strong>{sig.role}</strong>: {sig.util}% Auslastung ({Math.round(sig.planned)}h / {Math.round(sig.cap)}h). Recruiting in 4–8 Wochen starten.
          </div>)}
          <div style={{display:"flex",gap:4,flexWrap:"wrap"}}>
            <Btn small color="primary" onClick={()=>setTab("cap")}>Kapazitätsplan öffnen</Btn>
            <Btn small onClick={()=>setTab("set")}>Hiring-Parameter prüfen</Btn>
          </div>
        </Card>}
        {Object.values(projComplexity||{}).includes("expert")&&<Card>
          <SH>Expert Portfolio-Hotspots (Multiprojekt)</SH>
          <div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:8,fontSize:10}}>
            <div><div style={{fontWeight:600,marginBottom:3}}>Schlüsselpersonen</div>{portfolioHotspots.owners.length?portfolioHotspots.owners.map((x,i)=><div key={i} style={{padding:"2px 0",color:C.t2}}>{x}</div>):<div style={{color:C.t3}}>Keine Konflikte</div>}</div>
            <div><div style={{fontWeight:600,marginBottom:3}}>Lieferantenlast</div>{portfolioHotspots.vendors.length?portfolioHotspots.vendors.map((x,i)=><div key={i} style={{padding:"2px 0",color:C.t2}}>{x}</div>):<div style={{color:C.t3}}>Keine Konflikte</div>}</div>
            <div><div style={{fontWeight:600,marginBottom:3}}>Stationskonflikte</div>{portfolioHotspots.stations.length?portfolioHotspots.stations.map((x,i)=><div key={i} style={{padding:"2px 0",color:C.t2}}>{x}</div>):<div style={{color:C.t3}}>Keine Konflikte</div>}</div>
          </div>
        </Card>}
        <SH right={<div style={{display:"flex",gap:3,flexWrap:"wrap"}}>{roleCanEdit(s)&&<>{s.wiMode&&<Btn color="wi" onClick={()=>add("projects",{name:"Plan-Projekt",category:"Kunde",status:"Geplant",start:0,end:6,budget:0,wi:true,contingencyPct:12,targetMargin:22,revBestFactor:120,revWorstFactor:75,hardwareNre:0,softwareNre:0,opexMonthly:0,tasks:[],milestones:[],revenue:[]})}>+ Plan</Btn>}<Btn color="primary" onClick={()=>add("projects",{name:"Neues Projekt",category:"Kunde",status:"Geplant",start:0,end:6,budget:0,wi:false,contingencyPct:12,targetMargin:22,revBestFactor:120,revWorstFactor:75,hardwareNre:0,softwareNre:0,opexMonthly:0,tasks:[],milestones:[],revenue:[]})}>+ Projekt</Btn></>} {!roleCanEdit(s)&&<Badge color="amber">{s.userRole===ROLE_DEMO?"Demo (nur Lesen)":"Read-only Rolle"}</Badge>}</div>}>Projektmanagement</SH>
        {sortedProjects.length===0&&<EmptyState title="Noch keine Projekte erfasst" description="Legen Sie ein Vorhaben mit „+ Projekt“ an — Budget, Aufgaben und Einkauf wirken dann auf Cashflow, Kapazität und Risiken." />}
        {groupedProjects.map(group=><div key={group.category} className="lp-proj-group">
          <div className="lp-proj-group-head">
            <span className="lp-proj-group-title">{group.category}</span>
            <span className="lp-proj-group-count">{group.projects.length} Projekt{group.projects.length===1?"":"e"}</span>
          </div>
          {group.projects.map(pr=>{const st=projectStats(pr,s);const cx=projComplexity[pr.id]||"simple";const cr=projComplexityRank(cx);const isSimple=cx==="simple";const isAdvancedOrMore=cr>=2;const isExpert=cr>=3;const canEdit=roleCanEdit(s);const pv={compact:false,fin:isAdvancedOrMore,plan:true,readSetup:isAdvancedOrMore,readFinance:isAdvancedOrMore,readTasks:true,readGates:isAdvancedOrMore,readRev:isAdvancedOrMore,readExpert:isExpert,...(projView[pr.id]||{})};return <Card key={pr.id} wi={pr.wi}>
          <div className="lp-proj-head">
            <div className="lp-proj-title">{pr.wi&&<Badge color="blue">Plan</Badge>}{pr.demo&&<Badge color="purple">Demo</Badge>}{pr.category&&<Badge color="coral">{pr.category}</Badge>}<span className="lp-proj-title-name">{pr.name}</span><Badge color={pr.status==="Aktiv"?"green":pr.status==="Done"?"teal":"amber"}>{pr.status}</Badge></div>
            <div className="lp-proj-actions">
              <button type="button" className={`lp-proj-toggle`} onClick={()=>setProjView(v=>({...v,[pr.id]:{...(v[pr.id]||{}),compact:!pv.compact}}))}>{pv.compact?"▸":"▾"} Minimal</button>
              {!isSimple&&<button type="button" className={`lp-proj-toggle`} onClick={()=>setProjView(v=>({...v,[pr.id]:{...(v[pr.id]||{}),fin:!pv.fin}}))}>{pv.fin?"▾":"▸"} Finanzen</button>}
              <button type="button" className={`lp-proj-toggle`} onClick={()=>setProjView(v=>({...v,[pr.id]:{...(v[pr.id]||{}),plan:!pv.plan}}))}>{pv.plan?"▾":"▸"} Ablaufplan</button>
              <select value={cx} onChange={e=>setProjComplexity(v=>({...v,[pr.id]:e.target.value}))} style={{padding:"2px 6px",fontSize:9,borderRadius:6,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}>
                <option value="simple">Einfach</option>
                <option value="advanced">Erweitert</option>
                <option value="expert">Experte</option>
              </select>
              {cx==="expert"&&<Badge color="purple">Expert-Module</Badge>}
              {canEdit?<Btn small onClick={()=>setModal({type:"proj",id:pr.id})}>Bearbeiten</Btn>:<Btn small onClick={()=>setProjTabs(p=>({...p,[pr.id]:"read"}))}>Details</Btn>}
              {canEdit&&<Btn small color="danger" onClick={()=>rm("projects",pr.id)}>×</Btn>}
            </div>
          </div>
          <div className="lp-proj-meta">
            <span>{mL(pr.start,s.sy,s.sm)} — {mL(pr.end,s.sy,s.sm)}</span>
            <Badge color={st.riskLevel==="high"?"red":st.riskLevel==="med"?"amber":"green"}>{st.riskLevel==="high"?"Critical Path Risk":st.riskLevel==="med"?"Attention":"On Track"}</Badge>
            <Badge color="blue">Fortschritt {st.progress}%</Badge>
          </div>
          {!pv.compact&&<div style={{marginBottom:8}}><Bar value={Math.min(100,Math.max(0,st.progress))} max={100} h={5} track="soft" color={st.progress>=100?C.g8:st.progress>=50?C.bl8:C.a8}/></div>}
          {!pv.compact&&!isSimple&&pv.fin&&<div className="lp-section">
            <div className="lp-proj-section-head">
              <div className="lp-proj-section-head-main">
                <div className="lp-proj-sectitle">Finanzen</div>
                <div className="lp-proj-section-lead">Budget, Einkauf, Erlöse &amp; Szenarien</div>
              </div>
              <div style={{display:"flex",gap:6,alignItems:"flex-start",flexShrink:0}}>
                <div className="lp-proj-section-help">Live aus Aufgaben, Einkauf und Erlösen aggregiert.</div>
                <Btn small onClick={()=>setProjView(v=>({...v,[pr.id]:{...(v[pr.id]||{}),fin:!pv.fin}}))}>▴</Btn>
              </div>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:6,marginBottom:8}}>
              <Num label="Budget" value={fE(st.budget)} sub={`Einkauf ${fE(st.procCost)}`} status={st.budgetRisk?"danger":"ok"}/>
              <Num label="Engineering" value={`${fmt(st.totalHours)} h`} sub={`${(pr.tasks||[]).length} Tasks`}/>
              <Num label="Abhängigkeiten" value={(pr.tasks||[]).reduce((a,t)=>a+((t.deps||[]).length||0),0).toString()} sub={st.dependencyIssues.length?`${st.dependencyIssues.length} Konflikte`:"konsistent"} status={st.dependencyIssues.length?"danger":"ok"}/>
              <Num label="Erlöse" value={fE(st.plannedRevenue)} sub={`Deckung ${fE(st.plannedRevenue-st.procCost)}`} status={st.plannedRevenue<st.procCost?"warn":"ok"}/>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:6}}>
              <Num label="Reserve" value={fE(st.contingency)} sub={`${pr.contingencyPct??12}% auf Einkauf`}/>
              <Num label="NRE (HW/SW)" value={fE((pr.hardwareNre||0)+(pr.softwareNre||0))} sub={`${fE(pr.hardwareNre||0)} / ${fE(pr.softwareNre||0)}`}/>
              <Num label="Szenario Worst/Base/Best" value={fE(st.revBase)} sub={`${fE(st.revWorst)} / ${fE(st.revBest)}`}/>
              <Num label="Opex pro Monat" value={fE(st.monthlyOpex)} sub={`Zielmarge ${pr.targetMargin??22}%`}/>
            </div>
          </div>}
          {!pv.compact&&isExpert&&<div className="lp-section">
            <div className="lp-proj-section-head">
              <div className="lp-proj-section-head-main">
                <div className="lp-proj-sectitle">Expertenmodul</div>
                <div className="lp-proj-section-lead">Risiko-Kennzahlen &amp; PM-Methodik</div>
              </div>
              <Badge color="purple">Nur Experte</Badge>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:6}}>
              <Num label="Kritische Dep-Kette" value={`${st.dependencyIssues.length}`} sub={st.dependencyIssues[0]||"keine"} status={st.dependencyIssues.length?"danger":"ok"}/>
              <Num label="Kapazitätsdruck" value={`${st.capacityWarnings.length}`} sub={st.capacityWarnings.join(", ")||"ausgeglichen"} status={st.capacityWarnings.length?"warn":"ok"}/>
              <Num label="Kosten zu Erlös" value={st.plannedRevenue>0?`${Math.round((st.procCost/st.plannedRevenue)*100)}%`:"—"} sub={`Proc ${fE(st.procCost)} / Rev ${fE(st.plannedRevenue)}`}/>
              <Num label="Gate-Reife" value={`${(pr.milestones||[]).length?Math.round((pr.milestones||[]).reduce((a,m)=>a+gateProgress(m,pr.tasks,pr.milestones),0)/Math.max(1,(pr.milestones||[]).length)):100}%`} sub={`${(pr.milestones||[]).length} Gates`} />
            </div>
            {(()=>{const kit=mergePmKit(pr);return <div className="lp-surface" style={{marginTop:10}}>
              <div className="lp-proj-sectitle" style={{marginBottom:4}}>PM-Methodik</div>
              <div className="lp-proj-panel-hint" style={{marginBottom:6}}>Gate-ready · gekoppelt an Tasks &amp; Gates</div>
              <p className="lp-proj-micro" style={{margin:"0 0 10px"}}>Vollständige Pflege im Projekt-Modal unter „Experte“. Termine: .ics-Datei erzeugen (Outlook: Doppelklick oder Import) — Teilnehmer aus Mitarbeitenden-E-Mails. Ohne Backend kein automatischer Versand; Microsoft Graph wäre der nächste Schritt.</p>
              <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8,fontSize:10}}>
                <div><strong>Ziel / Nutzen:</strong> {kit.charter.goal||"—"}</div>
                <div><strong>Sponsor:</strong> {kit.charter.sponsor||"—"}</div>
                <div><strong>Deliverables:</strong> {kit.deliverables.length} · <strong>RACI:</strong> {kit.raci.length} · <strong>Issues:</strong> {kit.issues.length} · <strong>Changes:</strong> {kit.changeRequests.length}</div>
                <div><strong>Steering-Termine:</strong> {kit.meetings.length}</div>
              </div>
              {kit.meetings.length>0&&<div style={{marginTop:10}}>
                <div className="lp-proj-sectitle" style={{marginBottom:6}}>Nächste Termine</div>
                {kit.meetings.slice(0,5).map(m=><div key={m.id} style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap",marginBottom:6}}>
                  <span className="lp-proj-view-row__pri" style={{fontSize:11}}>{m.title||"Termin"}</span>
                  <span className="lp-proj-view-row__meta">{m.startLocal||"—"}</span>
                  <Btn small onClick={()=>{const start=m.startLocal?new Date(m.startLocal):new Date();const end=new Date(start.getTime()+Math.max(15,m.durationMin||60)*60000);const att=teamAttendees(s,m.attendeeTeamIds||[]);downloadIcsFile({title:`${pr.name} · ${m.title||"Steering"}`,description:[m.desc,m.agendaLink?`Link: ${m.agendaLink}`:"",att.length?`Teilnehmer: ${att.map(a=>a.email).join(", ")}`:""].filter(Boolean).join("\n"),location:m.location||"",start,end,attendees:att});}}>Outlook (.ics)</Btn>
                </div>)}
              </div>}
            </div>;})()}
          </div>}
          {!pv.compact&&pv.plan&&<div className="lp-section">
            <div className="lp-proj-section-head">
              <div className="lp-proj-section-head-main">
                <div className="lp-proj-sectitle">Ablaufplan</div>
                <div className="lp-proj-section-lead">Gantt nach Stream · Timeline · Aufgabenplan</div>
              </div>
              <div style={{display:"flex",gap:6,alignItems:"flex-start",flexShrink:0}}>
                <div className="lp-proj-section-help">Phasen, Streams und Gates im Zeitverlauf.</div>
                <Btn small onClick={()=>setProjView(v=>({...v,[pr.id]:{...(v[pr.id]||{}),plan:!pv.plan}}))}>▴</Btn>
              </div>
            </div>
            <div className="lp-cash-subtab-wrap">
              <div className="lp-tabbar" role="tablist" aria-label={`Ansicht ${pr.name}`}>
                {[{id:"read",l:"Ansicht"},{id:"timeline",l:"Timeline"},{id:"tasks",l:"Aufgabenplan"}].map(sub=>
                  <button key={sub.id} type="button" role="tab" aria-selected={(projTabs[pr.id]||"read")===sub.id} className={`lp-tab${(projTabs[pr.id]||"read")===sub.id?" active":""}`} onClick={()=>setProjTabs(p=>({...p,[pr.id]:sub.id}))}>{sub.l}</button>)}
              </div>
            </div>
            {(projTabs[pr.id]||"read")==="read"&&<div className="lp-proj-view-stack">
              <div className="lp-proj-view-card">
                <div className="lp-proj-view-card-h">
                  <span className="lp-proj-view-card-t">Projektübersicht</span>
                  <span className="lp-proj-view-card-s">KPIs</span>
                </div>
                <div className="lp-proj-view-card-b">
                <div style={{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:6}}>
                  <Num label="Tasks" value={String((pr.tasks||[]).length)} sub={`davon ${taskPlanSort(pr.tasks||[]).filter(t=>t.status==="Done").length} done`}/>
                  <Num label="Gates" value={String((pr.milestones||[]).length)} sub={`${Math.round((pr.milestones||[]).reduce((a,m)=>a+gateProgress(m,pr.tasks,pr.milestones),0)/Math.max(1,(pr.milestones||[]).length||1))||0}% Reife`}/>
                  <Num label="Einkauf" value={fE((pr.tasks||[]).reduce((a,t)=>a+((t.proc||[]).reduce((b,p)=>b+(p.cost||0),0)),0))}/>
                  <Num label="Einnahmen" value={fE((pr.revenue||[]).reduce((a,r)=>a+(r.amt||0),0))}/>
                </div>
                </div>
              </div>
              <div className="lp-proj-view-card">
                <div className="lp-proj-view-card-h">
                  <span className="lp-proj-view-card-t">Nächste Aufgaben</span>
                  <span className="lp-proj-view-card-s">Top 5</span>
                </div>
                <div className="lp-proj-view-card-b">
                {taskPlanSort(pr.tasks||[]).slice(0,5).map((t,ti)=><div key={ti} className="lp-proj-view-row">
                  <span className="lp-proj-view-row__pri">{t.name}</span><span className="lp-proj-view-row__meta">{t.owner||"—"} · {mL(t.s||0,s.sy,s.sm)}–{mL(t.e||0,s.sy,s.sm)}</span>
                </div>)}
                {(pr.tasks||[]).length===0&&<div className="lp-proj-micro" style={{marginTop:0}}>Noch keine Aufgaben angelegt.</div>}
                </div>
              </div>
              {!isSimple&&<div className="lp-proj-view-card">
                <div className="lp-proj-view-card-h">
                  <span className="lp-proj-view-card-t">Gates &amp; Einnahmen</span>
                  <span className="lp-proj-view-card-s">Ausschnitt</span>
                </div>
                <div className="lp-proj-view-card-b">
                {(pr.milestones||[]).slice(0,4).map((m0,mi)=>{const m=gateObj(m0,pr.start);return <div key={mi} className="lp-proj-view-row">
                  <span className="lp-proj-view-row__pri">{m.name}</span><span className="lp-proj-view-row__meta">{mL(m.mo,s.sy,s.sm)} W{m.week} · {gateProgress(m,pr.tasks,pr.milestones)}%</span>
                </div>;})}
                {(pr.revenue||[]).slice(0,3).map((r,ri)=><div key={`r-${ri}`} className="lp-proj-view-row">
                  <span className="lp-proj-view-row__pri">{r.l}</span><span className="lp-proj-view-row__meta" style={{color:C.g8}}>{fE(r.amt)} · {mL(r.mo,s.sy,s.sm)}</span>
                </div>)}
                </div>
              </div>}
              {isExpert&&<div className="lp-proj-view-card">
                <div className="lp-proj-view-card-h">
                  <span className="lp-proj-view-card-t">Expert-Hinweise</span>
                  <span className="lp-proj-view-card-s">Analyse</span>
                </div>
                <div className="lp-proj-view-card-b">
                <div className="lp-proj-panel-hint" style={{marginBottom:0}}>Abhängigkeiten: {st.dependencyIssues.length||0} · Kapazitäts-Hotspots: {st.capacityWarnings.length||0}</div>
                <div className="lp-proj-micro">Detailpflege inkl. PM-Methodik im Bearbeiten-Modal.</div>
                </div>
              </div>}
            </div>}
            {(projTabs[pr.id]||"read")==="timeline"&&<>
            <div className="lp-proj-lanes">
            {getProjectStreams(pr).map(stream=>{
              const rows=(pr.tasks||[]).filter(t=>(t.stream||"Integration")===stream);
              return <div className="lp-lane" key={stream}>
                <div className="lp-lane-label">{stream}</div>
                <div className="lp-lane-track">
                  {rows.map((t,ti)=>{const total=Math.max(1,(pr.end||0)-(pr.start||0));const l=((t.s-pr.start)/total*100);const w=Math.max(4,((t.e-t.s)/total*100));const cls=t.status==="Done"?"done":t.status==="In Arbeit"?"progress":"plan";return <div key={ti} className={`lp-task-chip ${cls}`} style={{left:Math.max(0,l)+"%",width:Math.min(100,w)+"%"}} title={`${t.name} (${t.owner})`}>{t.name}</div>;})}
                </div>
              </div>;
            })}
            </div>
            {(pr.tasks||[]).length===0&&<div className="lp-proj-micro" style={{marginBottom:10}}>Noch keine Aufgaben — Streams erscheinen nach Anlage im Projekt-Modal.</div>}
            {!isSimple&&pr.milestones?.length>0&&<div style={{marginTop:4}}>
              <div className="lp-proj-panel-hint">Gate-Timeline</div>
              <div className="lp-ms-rail">
                {pr.milestones.map((m0,mi)=>{const m=gateObj(m0,pr.start);const total=Math.max(1,(pr.end||0)-(pr.start||0));const l=((m.mo-pr.start)/total*100);return <div key={`m-pill-${mi}`} className="lp-ms-item" style={{left:Math.max(2,Math.min(98,l))+"%"}} title={`${m.name} (${mL(m.mo,s.sy,s.sm)} W${m.week}) · ${gateProgress(m,pr.tasks,pr.milestones)}%`}>{m.name} · {mL(m.mo,s.sy,s.sm)} W{m.week} · {gateProgress(m,pr.tasks,pr.milestones)}%</div>;})}
              </div>
            </div>}
            </>}
            {(projTabs[pr.id]||"read")==="tasks"&&<div style={{overflowX:"auto"}}>
              <div className="lp-proj-section-head" style={{marginBottom:10}}>
                <div className="lp-proj-section-head-main">
                  <div className="lp-proj-sectitle">Aufgabenplan</div>
                  <div className="lp-proj-section-lead">Gantt nach Verantwortlichen · Tabelle</div>
                </div>
              </div>
              <div className="lp-proj-panel-hint" style={{marginBottom:8}}>Pro Zeile: zugewiesene Person und Balken über den Planungszeitraum.</div>
              <div style={{minWidth:720,marginBottom:8}}>
                <div style={{display:"grid",gridTemplateColumns:"160px 1fr",gap:6,marginBottom:4}}>
                  <div />
                  <div style={{display:"grid",gridTemplateColumns:"repeat(12,minmax(0,1fr))",gap:2}}>
                    {Array.from({length:12},(_,mi)=><div key={mi} style={{fontSize:8,textAlign:"center",color:C.t3}}>{mS(mi,s.sm)}</div>)}
                  </div>
                </div>
                {Object.entries(taskPlanSort(pr.tasks||[]).reduce((acc,t)=>{const k=t.owner||"Unassigned";(acc[k]=acc[k]||[]).push(t);return acc;},{})).map(([owner,tasks])=><div key={owner} style={{display:"grid",gridTemplateColumns:"160px 1fr",gap:6,alignItems:"center",marginBottom:4}}>
                  <div style={{fontSize:10,fontWeight:600,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{owner}</div>
                  <div style={{position:"relative",height:22,background:C.bg2,border:`1px solid ${C.b}`,borderRadius:7}}>
                    {tasks.map((t,ti)=>{const s0=Math.max(0,Math.min(11,t.s||0));const e0=Math.max(s0+1,Math.min(12,t.e||s0+1));const left=(s0/12)*100;const width=((e0-s0)/12)*100;const bg=t.status==="Done"?C.g50:t.status==="In Arbeit"?C.bl50:C.a50;const col=t.status==="Done"?C.g8:t.status==="In Arbeit"?C.bl8:C.a8;return <div key={ti} title={`${t.name} · ${mL(s0,s.sy,s.sm)}-${mL(e0,s.sy,s.sm)} · ${t.h||0}h`} style={{position:"absolute",left:`${left}%`,width:`${Math.max(4,width)}%`,top:3,bottom:3,background:bg,border:`1px solid ${col}`,color:col,borderRadius:5,padding:"0 4px",fontSize:9,fontWeight:600,overflow:"hidden",whiteSpace:"nowrap",textOverflow:"ellipsis",display:"flex",alignItems:"center"}}>{t.name}</div>;})}
                  </div>
                </div>)}
              </div>
              <table style={{width:"100%",fontSize:10,borderCollapse:"collapse",minWidth:640}}>
                <thead><tr style={{borderBottom:`0.5px solid ${C.b}`}}>{["Aufgabe","Wer","Stunden","Zeitraum","Abh./Prio","Gate","Status"].map(h=><th key={h} style={{padding:"3px 4px",textAlign:h==="Aufgabe"?"left":"right",color:C.t3,fontWeight:600}}>{h}</th>)}</tr></thead>
                <tbody>{(()=>{const pts=taskPlanSort(pr.tasks||[]);return pts.length===0?<tr><td colSpan={7} style={{padding:10,color:C.t3}}>Keine Aufgaben.</td></tr>:pts.map((t,ti)=><tr key={ti} style={{borderBottom:`0.5px solid ${C.b}`}}><td style={{padding:"3px 4px",textAlign:"left",fontWeight:500}}>{t.name}</td><td style={{padding:"3px 4px",textAlign:"right"}}>{t.owner||"—"}</td><td style={{padding:"3px 4px",textAlign:"right"}}>{fmt(t.h||0)}h</td><td style={{padding:"3px 4px",textAlign:"right"}}>{mL(t.s||0,s.sy,s.sm)} W{clampW(t.sWeek)} — {mL(t.e||0,s.sy,s.sm)} W{clampW(t.eWeek)}</td><td style={{padding:"3px 4px",textAlign:"right"}}>{(t.deps||[]).length>0?`${(t.deps||[]).length} dep`:`Prio P${Number.isFinite(t.priority)?t.priority:3}`}</td><td style={{padding:"3px 4px",textAlign:"right"}}>{(t.gateMode||"required")==="optional"?"Optional":"Notwendig"}</td><td style={{padding:"3px 4px",textAlign:"right"}}>{t.status||"Geplant"}</td></tr>);})()}</tbody>
              </table>
            </div>}
          </div>}
          <div className="lp-proj-card-foot">
          {st.dependencyIssues.length>0&&<div className="lp-proj-card-foot-line" style={{color:C.r8}}>Abhängigkeitskonflikte: {st.dependencyIssues.slice(0,2).join(" · ")}{st.dependencyIssues.length>2?" …":""}</div>}
          {st.capacityWarnings.length>0&&<div className="lp-proj-card-foot-line" style={{color:C.a8}}>Kapazitätswarnung: {st.capacityWarnings.join(", ")}</div>}
          {!isSimple&&pr.milestones?.length>0&&<div className="lp-proj-card-foot-line"><span style={{fontSize:9,fontWeight:800,letterSpacing:".06em",textTransform:"uppercase",color:C.t3}}>Gates </span>{pr.milestones.map(m0=>{const m=gateObj(m0,pr.start);return `${m.name} (${mL(m.mo,s.sy,s.sm)} W${m.week} · ${gateProgress(m,pr.tasks,pr.milestones)}%)`;}).join(" → ")}</div>}
          {!isSimple&&pr.revenue?.length>0&&<div className="lp-proj-card-foot-line" style={{color:C.g8}}><span style={{fontSize:9,fontWeight:800,letterSpacing:".06em",textTransform:"uppercase",color:C.t3}}>Einnahmen </span>{pr.revenue.map(r=>`${r.l}: ${fE(r.amt)} (${mL(r.mo,s.sy,s.sm)})`).join(" → ")}</div>}
          <div className="lp-proj-card-foot-line lp-proj-card-foot-line--muted">Einkauf {fE(pr.tasks?.reduce((a,t)=>a+(t.proc?.reduce((b,p)=>b+p.cost,0)||0),0)||0)} · Stunden {pr.tasks?.reduce((a,t)=>a+t.h,0)||0}h</div>
          </div>
        </Card>;})}
        </div>)}
      </div></ModulePage>}

      {/* ══ FUNDING ══ */}
      {tab==="fund"&&<ModulePage title="Finanzierung" subtitle="Funding-Runden, Wahrscheinlichkeiten und Dilution transparent planen."><div className="lp-tab-view">
        <div className="lp-grid-4">
          {(()=>{const total=s.rounds.reduce((a,r)=>a+(r.amt||0),0);const expected=s.rounds.reduce((a,r)=>a+((r.amt||0)*((r.prob||0)/100)),0);const avgDil=s.rounds.length?Math.round(s.rounds.reduce((a,r)=>a+(r.dil||0),0)/s.rounds.length):0;const done=s.rounds.filter(r=>r.status==="Done").length;return <>
            <MetricCard title="Geplantes Volumen" value={fE(total)} trend={`${s.rounds.length} Runden`} />
            <MetricCard title="Expected Funding" value={fE(expected)} trend="wahrscheinlichkeitsgewichtet" />
            <MetricCard title="Ø Dilution" value={`${avgDil}%`} status={avgDil>18?"Warnung":"OK"} />
            <MetricCard title="Abgeschlossen" value={`${done}`} status={done>0?"OK":"Warnung"} />
          </>;})()}
        </div>
        <Card>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:10,flexWrap:"wrap"}}>
            <div>
              <div style={{fontSize:13,fontWeight:600,marginBottom:3}}>Finanzierung & Dilution-Planung</div>
              <div style={{fontSize:11,color:C.t2}}>Plane Runden, Wahrscheinlichkeiten und Verwässerung mit klarer Sicht auf Bewertung und Gründeranteile.</div>
            </div>
            <Btn color="primary" onClick={()=>add("rounds",{name:"Neue Runde",amt:5e5,mo:8,prob:40,dil:15,status:"Plan",lead:"",metrics:""})}>+ Runde</Btn>
          </div>
        </Card>
        <div className="lp-surface">
          <SectionHeader title="Runden-Plan" description="Details zu Betrag, Timing, Wahrscheinlichkeit und Verwässerung je Runde." />
          {s.rounds.map(r=>{const pm=r.dil>0?Math.round(r.amt/r.dil*100):0;return <div key={r.id} style={{border:`1px solid ${C.b}`,borderRadius:10,padding:8,marginBottom:8,background:C.bg2}}>
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:6,flexWrap:"wrap",gap:4,alignItems:"center"}}>
              <div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap"}}>
                <span style={{fontWeight:600,fontSize:12}}>{r.name}</span>
                <Badge color={r.status==="Done"?"green":r.status==="Prep"?"amber":"purple"}>{r.status}</Badge>
                {r.mo>=0&&<span style={{fontSize:10,color:C.t3}}>{mL(r.mo,s.sy,s.sm)}</span>}
              </div>
              <div style={{display:"flex",gap:3}}><Btn small onClick={()=>setModal({type:"fund",id:r.id})}>Details</Btn><Btn small color="danger" onClick={()=>rm("rounds",r.id)}>×</Btn></div>
            </div>
            {r.mo>=0&&<div style={{display:"grid",gridTemplateColumns:"1.2fr 1.2fr 1fr 1fr",gap:8}}>
              <SR label="Betrag" value={r.amt} min={5e4} max={1e7} step={5e4} onChange={v=>upd("rounds",r.id,{amt:v})} format={fmt} suffix=" €"/>
              <SR label="Prob." value={r.prob} min={5} max={100} step={5} onChange={v=>upd("rounds",r.id,{prob:v})} suffix="%"/>
              <SR label="Monat" value={r.mo} min={0} max={s.pm-1} step={1} onChange={v=>upd("rounds",r.id,{mo:v})} format={v=>mL(v,s.sy,s.sm)}/>
              <SR label="Dilution" value={r.dil} min={3} max={35} step={1} onChange={v=>upd("rounds",r.id,{dil:v})} suffix="%"/>
            </div>}
            <div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:6,marginTop:6}}>
              <Num label="Post-Money" value={fE(pm)} />
              <Num label="Pre-Money" value={fE(pm-r.amt)} />
              <Num label="Dilution" value={r.dil+"%"} status={r.dil>20?"warn":"ok"} />
            </div>
          </div>;})}
        </div>
        <div className="lp-surface">
          <SH>Gründer-Anteil</SH>
          {(()=>{let rem=100;return <div>{s.rounds.map(r=>{rem-=r.dil;return <div key={r.id} style={{display:"grid",gridTemplateColumns:"1.2fr .6fr .6fr",gap:8,alignItems:"center",padding:"4px 0",borderBottom:`0.5px solid ${C.b}`,fontSize:11}}><span>{r.name}</span><span style={{color:C.r8,textAlign:"right"}}>-{r.dil}%</span><span style={{fontWeight:600,textAlign:"right"}}>{Math.max(0,rem).toFixed(1)}%</span></div>;})}<div style={{display:"grid",gridTemplateColumns:"1.2fr .6fr .6fr",gap:8,paddingTop:6,fontSize:12,fontWeight:700}}><span>Verbleibend</span><span></span><span style={{textAlign:"right"}}>{Math.max(0,rem).toFixed(1)}%</span></div></div>;})()}
        </div>
      </div></ModulePage>}

      {/* ══ RISKS ══ */}
      {tab==="risk"&&<ModulePage title="Risiken" subtitle="Operative und finanzielle Risiken priorisieren und Maßnahmen steuern."><div className="lp-tab-view">
        <div className="lp-grid-4">
          {(()=>{const all=[...ar,...(s.risks||[])];const high=all.filter(r=>(r.sev||0)*(r.lik||0)>=12).length;const med=all.filter(r=>{const sc=(r.sev||0)*(r.lik||0);return sc>=6&&sc<12;}).length;const autoCnt=ar.length;const manCnt=(s.risks||[]).length;return <>
            <MetricCard title="Gesamtrisiken" value={`${all.length}`} trend={`${autoCnt} Auto · ${manCnt} Manuell`} />
            <MetricCard title="Kritisch" value={`${high}`} status={high>0?"Kritisch":"OK"} />
            <MetricCard title="Mittel" value={`${med}`} status={med>0?"Warnung":"OK"} />
            <MetricCard title="Top-Exposure" value={`${all.reduce((a,r)=>Math.max(a,(r.sev||0)*(r.lik||0)),0)}`} trend="maximaler Score" />
          </>;})()}
        </div>
        <Card>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:10,flexWrap:"wrap"}}>
            <div>
              <div style={{fontSize:13,fontWeight:600,marginBottom:3}}>Risikomanagement & Maßnahmen</div>
              <div style={{fontSize:11,color:C.t2}}>Bewerte operative und finanzielle Risiken anhand Impact/Likelihood und priorisiere konkrete Gegenmaßnahmen.</div>
            </div>
            <Btn color="primary" onClick={()=>add("risks",{n:"Neu",sev:2,lik:2,cat:"Sonstiges",src:"",fix:""})}>+ Risiko</Btn>
          </div>
        </Card>
        <div className="lp-surface"><SH>Risiko-Matrix</SH>
        <RiskMatrix risks={allR}/>
        </div>
        <div className="lp-surface">
          <SH>Auto-erkannt</SH>
          {ew.length>0&&<div style={{border:`1px solid ${C.b}`,borderRadius:10,padding:8,marginBottom:8,background:C.bg2}}>
            <div style={{fontSize:10,fontWeight:600,marginBottom:4}}>Frühwarnsignale</div>
            {ew.slice(0,8).map(w=><div key={`ew-${w.id}`} style={{display:"flex",justifyContent:"space-between",gap:8,padding:"3px 0",borderBottom:`0.5px solid ${C.b}`,fontSize:10}}>
              <span style={{display:"flex",gap:5,alignItems:"center"}}><Badge color={w.sev==="high"?"red":w.sev==="med"?"amber":"blue"}>{w.area}</Badge><span>{w.title}</span></span>
              <span style={{color:C.t2,textAlign:"right"}}>{w.detail}</span>
            </div>)}
          </div>}
          {ar.length===0&&<EmptyState title="Keine automatisch erkannten Risiken" description="Sobald Frühwarnungen erkannt werden, erscheinen sie in dieser Liste." />}
          {ar.map((r,i)=> <div key={i} style={{border:`1px solid ${C.b}`,borderRadius:10,padding:8,marginBottom:6,background:C.bg2}}>
            <div style={{display:"flex",gap:4,marginBottom:3,alignItems:"center",flexWrap:"wrap"}}>
              <Badge color={r.sev*r.lik>=15?"red":"amber"}>S{r.sev} × L{r.lik} = {r.sev*r.lik}</Badge>
              <Badge color="blue">Auto</Badge>
              <span style={{fontWeight:600,fontSize:11}}>{r.n}</span>
            </div>
            <div style={{fontSize:10,color:C.t2}}>{r.src} → {r.fix}</div>
          </div>)}
        </div>
        <div className="lp-surface">
          <SH>Manuell</SH>
          {(s.risks||[]).length===0&&<EmptyState title="Noch keine manuellen Risiken erfasst" description="Legen Sie ein Risiko an, um Maßnahmen und Prioritäten zu steuern." />}
          {s.risks.map(r=> <div key={r.id} style={{border:`1px solid ${C.b}`,borderRadius:10,padding:8,marginBottom:6,background:C.bg2}}>
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:4,gap:6,flexWrap:"wrap",alignItems:"center"}}>
              <div style={{display:"flex",gap:4,alignItems:"center",flexWrap:"wrap"}}>
                <Badge color={r.sev*r.lik>=12?"red":r.sev*r.lik>=6?"amber":"green"}>{r.sev*r.lik}</Badge>
                <span style={{fontWeight:600,fontSize:11}}>{r.n}</span>
                <span style={{fontSize:10,color:C.t3}}>{r.cat||"—"}</span>
              </div>
              <div style={{display:"flex",gap:3}}><Btn small onClick={()=>setModal({type:"risk",id:r.id})}>✎</Btn><Btn small color="danger" onClick={()=>rm("risks",r.id)}>×</Btn></div>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
              <SR label="Severity" value={r.sev} min={1} max={5} step={1} onChange={v=>upd("risks",r.id,{sev:v})}/>
              <SR label="Likelihood" value={r.lik} min={1} max={5} step={1} onChange={v=>upd("risks",r.id,{lik:v})}/>
            </div>
            <div style={{fontSize:10,color:C.t2,marginTop:4}}>{r.src||"—"} → {r.fix||"—"}</div>
          </div>)}
        </div>
      </div></ModulePage>}

      {/* ══ AI COPILOT ══ */}
      {tab==="ai"&&<ModulePage title="AI Copilot" subtitle="Analyse und priorisierte Empfehlungen für die nächsten Schritte."><div className="lp-tab-view">
        <SectionHeader title="AI Copilot — Analyse & Empfehlungen" description="Priorisierte Hinweise aus aktuellen KPI-, Risiko- und Planungsdaten." />
        <div className="lp-grid-4">
          <MetricCard title="Empfehlungen gesamt" value={ai.length} />
          <MetricCard title="Dringend" value={ai.filter(t=>t.p==="high").length} status={ai.some(t=>t.p==="high")?"Kritisch":"OK"} />
          <MetricCard title="Wichtig" value={ai.filter(t=>t.p==="med").length} status={ai.some(t=>t.p==="med")?"Warnung":"OK"} />
          <MetricCard title="Positiv / Info" value={ai.filter(t=>t.p==="ok"||t.p==="info").length} trend="stabile Signale" />
        </div>
        {ai.length===0&&<EmptyState title="Keine Empfehlungen verfügbar" description="Sobald neue Analysen vorliegen, erscheinen priorisierte Hinweise hier." />}
        {ai.map((tip,i)=> <Card key={i} accent={tip.p==="high"?C.r8:tip.p==="med"?C.a8:tip.p==="ok"?C.g8:C.bl8}><div style={{display:"flex",gap:3,marginBottom:2}}><Badge color={tip.p==="high"?"red":tip.p==="med"?"amber":tip.p==="ok"?"green":"blue"}>{tip.p==="high"?"Dringend":tip.p==="med"?"Wichtig":tip.p==="ok"?"Positiv":"Info"}</Badge><span style={{fontWeight:500,fontSize:11}}>{tip.t}</span></div><div style={{fontSize:11,color:C.t2,lineHeight:1.6}}>{tip.x}</div></Card>)}
      </div></ModulePage>}

      {/* ══ SETTINGS ══ */}
      {tab==="set"&&<SettingsPage
        s={s}
        session={session}
        C={C}
        IR={IR}
        SR={SR}
        SH={SH}
        Btn={Btn}
        BadgeLegacy={Badge}
        Tog={Tog}
        ROLE_MITARBEITEND={ROLE_MITARBEITEND}
        ROLE_LEITUNG={ROLE_LEITUNG}
        TABS={TABS}
        mS={mS}
        up={up}
        fmt={fmt}
        INIT={INIT}
        setS={setS}
        mergedDemoPerms={mergedDemoPerms}
        DEFAULT_DEMO_PERMS={DEFAULT_DEMO_PERMS}
        loadAdminUsers={loadAdminUsers}
        adminErr={adminErr}
        adminLoading={adminLoading}
        adminUsers={adminUsers}
        adminBusyUser={adminBusyUser}
        changeAdminRole={changeAdminRole}
        appRoleFromDb={appRoleFromDb}
        normalizedPerms={normalizedPerms}
        adminPermUserId={adminPermUserId}
        setAdminPermUserId={setAdminPermUserId}
        adminPermDraft={adminPermDraft}
        setAdminPermDraft={setAdminPermDraft}
        saveAdminPerms={saveAdminPerms}
        inviteEmail={inviteEmail}
        setInviteEmail={setInviteEmail}
        inviteName={inviteName}
        setInviteName={setInviteName}
        inviteRole={inviteRole}
        setInviteRole={setInviteRole}
        sendInvite={sendInvite}
        inviteBusy={inviteBusy}
        inviteMsg={inviteMsg}
        loadDirectory={loadDirectory}
        directoryErr={directoryErr}
        directoryLoading={directoryLoading}
        directoryRows={directoryRows}
        dirForm={dirForm}
        setDirForm={setDirForm}
        DEPARTMENT_OPTIONS={DEPARTMENT_OPTIONS}
        saveDirectoryRow={saveDirectoryRow}
        dirBusy={dirBusy}
        deleteDirectoryRow={deleteDirectoryRow}
        addDirectoryPersonToTeam={addDirectoryPersonToTeam}
        memberKey={memberKey}
        loadSt={loadSt}
      />}

      {/* ══ MODALS ══ */}
      {modal?.type==="kpi"&&(()=>{const k=kpiRows.find(x=>x.id===modal.id);if(!k) return null;return <Modal title={k.n} onClose={()=>setModal(null)} maxWidth={520}>
        {k.history?.length>=2&&<div style={{marginBottom:10}}><Spark data={k.history} w={200} h={50}/></div>}
        <div style={{fontSize:11,color:C.t2,marginBottom:10,lineHeight:1.45}}>{k.src}</div>
        <div style={{fontSize:13,marginBottom:6}}><span style={{color:C.t3}}>Wert: </span><strong style={{color:k.id==="avgnet"?(k.v>=0?C.g8:C.r8):C.t}}>{kpiPrimaryDisplay(k)}</strong></div>
        {k.kind!=="text"&&k.kind!=="pair"&&!(k.skipBar&&k.tgt===0)&&<div style={{fontSize:11,color:C.t3,marginBottom:8}}>Referenz / Ziel: {k.tgt}{k.u?` ${k.u}`:""}</div>}
        {k.detail&&<div style={{fontSize:10,color:C.t2,marginTop:4,lineHeight:1.5,borderTop:`0.5px solid ${C.b}`,paddingTop:8}}>{k.detail}</div>}
      </Modal>;})()}

      {modal?.type==="deal"&&(()=>{const d=s.deals.find(x=>x.id===modal.id);if(!d) return null;return <Modal title={d.name} onClose={()=>setModal(null)} maxWidth={860}>
        <IR label="Name" value={d.name} onChange={v=>upd("deals",d.id,{name:v})}/>
        <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:5,fontSize:11}}>
          <label style={{minWidth:100,color:C.t2,flexShrink:0}}>Unternehmen</label>
          <select value={d.companyId||""} onChange={e=>{
            const v=e.target.value;
            const co=crmCompanyById(s,v);
            const ct=crmContactById(s,d.contactId);
            const ch={companyId:v, co:co?.name||""};
            if(v&&ct&&ct.companyId&&ct.companyId!==v){ch.contactId="";ch.contact="";}
            upd("deals",d.id,ch);
          }} style={{flex:1,padding:"3px 6px",fontSize:11,borderRadius:5,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}>
            <option value="">— keins —</option>
            {(s.companies||[]).map(c=> <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:5,fontSize:11}}>
          <label style={{minWidth:100,color:C.t2,flexShrink:0}}>Primärkontakt</label>
          <select value={d.contactId||""} onChange={e=>{
            const v=e.target.value;
            const ct=crmContactById(s,v);
            upd("deals",d.id,{contactId:v, contact:ct?crmContactDisplay(ct):(d.contact||"")});
          }} style={{flex:1,padding:"3px 6px",fontSize:11,borderRadius:5,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}>
            <option value="">— keins —</option>
            {(s.contacts||[]).filter(c=>!d.companyId||c.companyId===d.companyId).map(c=> <option key={c.id} value={c.id}>{crmContactDisplay(c)}{c.role?` · ${c.role}`:""}</option>)}
          </select>
        </div>
        <IR label="Kontakt (Freitext)" value={d.contact||""} onChange={v=>upd("deals",d.id,{contact:v})} ph="optional, überschreibt Anzeige"/>
        <Sel label="Stage" value={d.stage} onChange={v=>upd("deals",d.id,{stage:v})} options={["Lead","Qualifizierung","Evaluation","Verhandlung","Abschluss","Verloren"]}/><IR label="Sales-Cycle" value={d.cycle} type="number" onChange={v=>upd("deals",d.id,{cycle:v})}/>
        <Sel label="Owner" value={d.owner||""} onChange={v=>upd("deals",d.id,{owner:v})} options={[...new Set([...(s.team||[]).map(t=>memberKey(t)),d.owner||""])]}/>
        <Sel label="Kanal" value={d.channel||"Outbound"} onChange={v=>upd("deals",d.id,{channel:v})} options={["Outbound","Inbound","Partner","Referral","Event","Bestand"]}/>
        <IR label="Nächster Schritt" value={d.nextStep||""} onChange={v=>upd("deals",d.id,{nextStep:v})}/>
        <IR label="Wettbewerb" value={d.comp||""} onChange={v=>upd("deals",d.id,{comp:v})}/>
        <IR label="Deal-Risiko" value={d.risk||""} onChange={v=>upd("deals",d.id,{risk:v})}/>
        <IR label="Expected MRR" value={d.expMrr||0} type="number" onChange={v=>upd("deals",d.id,{expMrr:v})}/>
        <IR label="Notizen" value={d.notes||""} onChange={v=>upd("deals",d.id,{notes:v})}/>
        <div style={{display:"flex",gap:4,marginBottom:6}}><Btn small onClick={()=>{const txt=window.prompt("Neue Notiz");if(!txt)return;upd("deals",d.id,{noteLog:[...(d.noteLog||[]),{id:gid(),at:new Date().toLocaleString("de-DE"),txt}]});}}>+ Notiz</Btn></div>
        {(d.noteLog||[]).length>0&&<div style={{marginBottom:8}}>
          <div style={{fontSize:11,fontWeight:600,marginBottom:4}}>Notizverlauf</div>
          {(d.noteLog||[]).slice().reverse().map((n,ni)=><div key={n.id||ni} style={{display:"flex",justifyContent:"space-between",gap:6,padding:"3px 0",borderBottom:`0.5px solid ${C.b}`,fontSize:10}}>
            <span style={{color:C.t2,flex:1}}>{n.txt}</span><span style={{color:C.t3}}>{n.at}</span>
          </div>)}
        </div>}
        <div style={{fontSize:11,fontWeight:500,margin:"8px 0 4px"}}>Zahlungseingänge</div>
        {(d.pay||[]).map((p,pi)=> <div key={pi} style={{display:"flex",gap:3,marginBottom:3,fontSize:10,alignItems:"center"}}>
          <input value={p.l} onChange={e=>{const ps=[...d.pay];ps[pi]={...ps[pi],l:e.target.value};upd("deals",d.id,{pay:ps});}} style={{flex:1,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
          <input type="number" value={p.amt} onChange={e=>{const ps=[...d.pay];ps[pi]={...ps[pi],amt:+e.target.value};upd("deals",d.id,{pay:ps});}} style={{width:60,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
          <span style={{fontSize:9,color:C.t3}}>Mo:</span><input type="number" value={p.mo} min={0} onChange={e=>{const ps=[...d.pay];ps[pi]={...ps[pi],mo:+e.target.value};upd("deals",d.id,{pay:ps});}} style={{width:30,padding:"2px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
          <span style={{fontSize:9,color:C.t3}}>W:</span><input type="number" value={p.week??1} min={1} max={4} onChange={e=>{const ps=[...d.pay];ps[pi]={...ps[pi],week:+e.target.value};upd("deals",d.id,{pay:ps});}} style={{width:26,padding:"2px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
          <Btn small color="danger" onClick={()=>{const ps=[...d.pay];ps.splice(pi,1);upd("deals",d.id,{pay:ps});}}>×</Btn>
        </div>)}<Btn small onClick={()=>upd("deals",d.id,{pay:[...(d.pay||[]),{l:"Zahlung",amt:0,mo:d.close,week:1}]})}>+ Zahlung</Btn>
        <div style={{fontSize:11,fontWeight:500,margin:"8px 0 4px"}}>Einkauf</div>
        {(d.proc||[]).map((p,pi)=> <div key={pi} style={{display:"flex",gap:3,marginBottom:3,fontSize:10,alignItems:"center"}}>
          <input value={p.item} onChange={e=>{const ps=[...d.proc];ps[pi]={...ps[pi],item:e.target.value};upd("deals",d.id,{proc:ps});}} style={{flex:1,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
          <input type="number" value={p.cost} onChange={e=>{const ps=[...d.proc];ps[pi]={...ps[pi],cost:+e.target.value};upd("deals",d.id,{proc:ps});}} style={{width:60,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
          <span style={{fontSize:9,color:C.t3}}>Mo:</span><input type="number" value={p.mo} min={0} onChange={e=>{const ps=[...d.proc];ps[pi]={...ps[pi],mo:+e.target.value};upd("deals",d.id,{proc:ps});}} style={{width:30,padding:"2px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
          <Btn small color="danger" onClick={()=>{const ps=[...d.proc];ps.splice(pi,1);upd("deals",d.id,{proc:ps});}}>×</Btn>
        </div>)}<Btn small onClick={()=>upd("deals",d.id,{proc:[...(d.proc||[]),{item:"",cost:0,mo:d.close}]})}>+ Einkauf</Btn>
        <div style={{fontSize:11,fontWeight:500,margin:"8px 0 4px"}}>Arbeitsstunden</div>
        {(d.work||[]).map((w,wi)=> <div key={wi} style={{display:"flex",gap:3,marginBottom:3,fontSize:10,alignItems:"center",flexWrap:"wrap"}}>
          <select value={w.who} onChange={e=>{const ws=[...d.work];ws[wi]={...ws[wi],who:e.target.value};upd("deals",d.id,{work:ws});}} style={{minWidth:70,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}>{s.team.map(t=> <option key={t.id} value={memberKey(t)}>{memberKey(t)} ({t.role})</option>)}</select>
          <input type="number" value={w.h} onChange={e=>{const ws=[...d.work];ws[wi]={...ws[wi],h:+e.target.value};upd("deals",d.id,{work:ws});}} style={{width:40,padding:"2px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}} placeholder="h"/>
          <span style={{fontSize:9,color:C.t3}}>M</span>
          <input type="number" value={w.s} min={0} onChange={e=>{const ws=[...d.work];ws[wi]={...ws[wi],s:+e.target.value};upd("deals",d.id,{work:ws});}} style={{width:25,padding:"2px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
          <span style={{fontSize:9,color:C.t3}}>—</span>
          <input type="number" value={w.e} min={0} onChange={e=>{const ws=[...d.work];ws[wi]={...ws[wi],e:+e.target.value};upd("deals",d.id,{work:ws});}} style={{width:25,padding:"2px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
          <Btn small color="danger" onClick={()=>{const ws=[...d.work];ws.splice(wi,1);upd("deals",d.id,{work:ws});}}>×</Btn>
        </div>)}<Btn small onClick={()=>upd("deals",d.id,{work:[...(d.work||[]),{who:memberKey(s.team[0])||"",h:0,s:0,e:3}]})}>+ Stunden</Btn>
      </Modal>;})()}

      {modal?.type==="crm-company"&&(()=>{const c=(s.companies||[]).find(x=>x.id===modal.id);if(!c)return null;return <Modal title={c.name||"Unternehmen"} onClose={()=>setModal(null)} maxWidth={520}>
        <IR label="Name" value={c.name} onChange={v=>upd("companies",c.id,{name:v})}/>
        <IR label="Branche" value={c.industry||""} onChange={v=>upd("companies",c.id,{industry:v})}/>
        <IR label="Stadt" value={c.city||""} onChange={v=>upd("companies",c.id,{city:v})}/>
        <IR label="Land" value={c.country||""} onChange={v=>upd("companies",c.id,{country:v})}/>
        <IR label="Website" value={c.website||""} onChange={v=>upd("companies",c.id,{website:v})}/>
        <IR label="Notizen" value={c.notes||""} onChange={v=>upd("companies",c.id,{notes:v})}/>
        <div style={{marginTop:10}}><Btn small color="danger" onClick={()=>{if(window.confirm("Dieses Unternehmen löschen?")){rm("companies",c.id);setModal(null);}}}>Unternehmen löschen</Btn></div>
      </Modal>;})()}

      {modal?.type==="crm-contact"&&(()=>{const c=(s.contacts||[]).find(x=>x.id===modal.id);if(!c)return null;return <Modal title={crmContactDisplay(c)||"Kontakt"} onClose={()=>setModal(null)} maxWidth={520}>
        <IR label="Vorname" value={c.firstName||""} onChange={v=>upd("contacts",c.id,{firstName:v})}/>
        <IR label="Nachname" value={c.lastName||""} onChange={v=>upd("contacts",c.id,{lastName:v})}/>
        <IR label="E-Mail" value={c.email||""} onChange={v=>upd("contacts",c.id,{email:v})}/>
        <IR label="Telefon" value={c.phone||""} onChange={v=>upd("contacts",c.id,{phone:v})}/>
        <IR label="Rolle" value={c.role||""} onChange={v=>upd("contacts",c.id,{role:v})}/>
        <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:5,fontSize:11}}>
          <label style={{minWidth:100,color:C.t2,flexShrink:0}}>Unternehmen</label>
          <select value={c.companyId||""} onChange={e=>upd("contacts",c.id,{companyId:e.target.value})} style={{flex:1,padding:"3px 6px",fontSize:11,borderRadius:5,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}>
            <option value="">— keins —</option>
            {(s.companies||[]).map(co=> <option key={co.id} value={co.id}>{co.name}</option>)}
          </select>
        </div>
        <IR label="Notizen" value={c.notes||""} onChange={v=>upd("contacts",c.id,{notes:v})}/>
        <div style={{marginTop:10}}><Btn small color="danger" onClick={()=>{if(window.confirm("Diesen Kontakt löschen?")){rm("contacts",c.id);setModal(null);}}}>Kontakt löschen</Btn></div>
      </Modal>;})()}

      {modal?.type==="proj"&&(()=>{const pr=s.projects.find(x=>x.id===modal.id);if(!pr) return null;return <Modal title={pr.name} onClose={()=>setModal(null)} maxWidth={1240}>
        {(() => {
          const streamOptions=getProjectStreams(pr);
          const st=projectStats(pr,s);
          const cx=projComplexity[pr.id]||"simple";
          const cr=projComplexityRank(cx);
          const isSimple=cx==="simple";
          const patchPmKit=(fn)=>up(x=>{const i=x.projects.findIndex(p=>p.id===pr.id);if(i<0)return;const cur={...defaultPmKit(),...x.projects[i].pmKit};fn(cur);x.projects[i].pmKit=cur;});
          const kit=mergePmKit(pr);
          const pmRo=!roleCanEdit(s);
          const editTab=projEditTab[pr.id]||"setup";
          return <>
        <div className="lp-modal-stack lp-proj-modal-stack">
          <div className="lp-proj-edit-top">
            <div className="lp-proj-edit-top-bar">
              <div style={{minWidth:0}}>
                <div className="lp-proj-edit-kicker">{pmRo?"Ansicht":"Bearbeitungsmodus"}</div>
                <div className="lp-proj-edit-lead">{[pr.category,pr.status].filter(Boolean).join(" · ")||"Projekt"}</div>
                <div className="lp-proj-edit-sub">{pmRo?"Alle Felder sind schreibgeschützt.":"Bereiche über die Tabs getrennt pflegen — Änderungen wirken auf Cashflow, Kapazität und Risiken."}</div>
              </div>
              <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:8,flexShrink:0}}>
                {pmRo&&<Badge color="amber">Nur Lesen</Badge>}
                <div style={{display:"flex",alignItems:"center",gap:6}}>
                  <span className="lp-proj-micro" style={{margin:0}}>Komplexität</span>
                  <select value={cx} disabled={pmRo} onChange={e=>setProjComplexity(v=>({...v,[pr.id]:e.target.value}))} style={{padding:"3px 8px",fontSize:10,borderRadius:7,border:`1px solid ${C.b}`,background:C.bg,color:C.t,fontWeight:600}}>
                    <option value="simple">Einfach</option>
                    <option value="advanced">Erweitert</option>
                    <option value="expert">Experte</option>
                  </select>
                </div>
              </div>
            </div>
            <div className="lp-proj-edit-tabs">
              <div className="lp-tabbar" role="tablist" aria-label={`Bearbeiten ${pr.name}`}>
                {[{id:"setup",l:"Steuerung"},{id:"tasks",l:"Delivery"},!isSimple&&{id:"gates",l:"Gates"},!isSimple&&{id:"revenue",l:"Commercial"},cx==="expert"&&{id:"expert",l:"Experte"}].filter(Boolean).map(t=>
                  <button key={t.id} type="button" role="tab" aria-selected={editTab===t.id} className={`lp-tab${editTab===t.id?" active":""}`} onClick={()=>setProjEditTab(v=>({...v,[pr.id]:t.id}))}>{t.l}</button>
                )}
              </div>
            </div>
          </div>
          {editTab==="setup"&&<div className="lp-modal-block lp-proj-edit-section">
            <div className="lp-modal-title">Projekt-Setup</div>
            <div className="lp-edit-grid">
              <div><IR label="Name" value={pr.name} onChange={v=>upd("projects",pr.id,{name:v})}/></div>
              <div><Sel label="Status" value={pr.status} onChange={v=>upd("projects",pr.id,{status:v})} options={["Geplant","Aktiv","Pausiert","Done"]}/></div>
            </div>
            <Sel label="Kategorie" value={pr.category||"Kunde"} onChange={v=>upd("projects",pr.id,{category:v})} options={PROJECT_CATEGORIES}/>
            <IR label="Budget" value={pr.budget||0} type="number" onChange={v=>upd("projects",pr.id,{budget:v})}/>
            <SR label="Start" value={pr.start} min={0} max={s.pm-1} step={1} onChange={v=>upd("projects",pr.id,{start:v})} format={v=>mL(v,s.sy,s.sm)}/>
            <SR label="Ende" value={pr.end} min={0} max={s.pm-1} step={1} onChange={v=>upd("projects",pr.id,{end:v})} format={v=>mL(v,s.sy,s.sm)}/>
            <IR label="Eigene Streams" value={(pr.customStreams||[]).join(", ")} onChange={v=>upd("projects",pr.id,{customStreams:v.split(",").map(x=>x.trim()).filter(Boolean)})} ph="z.B. Systemintegration, QS, Commissioning"/>
            <div className="lp-subtle-help" style={{marginTop:4}}>Hinweis: Einkaufsposten wirken auf Cashflow, Stunden auf Kapazität und Abhängigkeiten auf Risiko/Termin.</div>
          </div>}

          {!isSimple&&editTab==="setup"&&<div className="lp-modal-block lp-proj-edit-section">
            <div className="lp-modal-title">Finanz- und Szenarioplanung</div>
            <div className="lp-edit-grid">
              <div><IR label="Reserve %" value={pr.contingencyPct??12} type="number" onChange={v=>upd("projects",pr.id,{contingencyPct:v})}/></div>
              <div><IR label="Zielmarge %" value={pr.targetMargin??22} type="number" onChange={v=>upd("projects",pr.id,{targetMargin:v})}/></div>
            {cr>=2&&<><div><IR label="HW NRE" value={pr.hardwareNre||0} type="number" onChange={v=>upd("projects",pr.id,{hardwareNre:v})}/></div>
              <div><IR label="SW NRE" value={pr.softwareNre||0} type="number" onChange={v=>upd("projects",pr.id,{softwareNre:v})}/></div>
              <div><IR label="Opex / Monat" value={pr.opexMonthly||0} type="number" onChange={v=>upd("projects",pr.id,{opexMonthly:v})}/></div>
              <div><IR label="Revenue Best %" value={pr.revBestFactor??120} type="number" onChange={v=>upd("projects",pr.id,{revBestFactor:v})}/></div></>}
            </div>
            {cr>=2&&<IR label="Revenue Worst %" value={pr.revWorstFactor??75} type="number" onChange={v=>upd("projects",pr.id,{revWorstFactor:v})}/>}
          </div>}

          {editTab==="tasks"&&<div className="lp-modal-block lp-proj-edit-section">
            <div className="lp-modal-title">Aufgabenplanung</div>
        {(pr.tasks||[]).map((t0,ti)=>{const t=taskObj(t0,memberKey(s.team[0])||"");const hardGate=firstOpenGateMonth(pr);const blockedByGate=!!hardGate&&((t.s??0)>hardGate.mo||((t.s??0)===hardGate.mo&&clampW(t.sWeek)>clampW(hardGate.week)));return <div key={ti} className="lp-task-row">
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6,paddingBottom:4,borderBottom:`1px solid ${C.b}`}}>
            <div style={{fontSize:9,color:C.t3,fontWeight:700}}>Aufgabe {ti+1}</div>
            <div style={{display:"flex",gap:4,alignItems:"center"}}>
              <Badge color={(t.gateMode||"required")==="optional"?"blue":"purple"}>{(t.gateMode||"required")==="optional"?"Optional":"Notwendig"}</Badge>
              {(t.deps||[]).length>0&&<Badge color="amber">{(t.deps||[]).length} Dep</Badge>}
            </div>
          </div>
          <div className="lp-task-section">
          <div className="lp-task-section-title">Basis</div>
          <div style={{display:"flex",gap:3,marginBottom:2,alignItems:"center"}}>
            <input value={t.name} onChange={e=>{const ts=[...pr.tasks];ts[ti]={...ts[ti],name:e.target.value};upd("projects",pr.id,{tasks:ts});}} style={{flex:1,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t,fontWeight:500}}/>
            <select value={t.owner} onChange={e=>{const ts=[...pr.tasks];ts[ti]={...ts[ti],owner:e.target.value};upd("projects",pr.id,{tasks:ts});}} style={{minWidth:60,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}>{[...new Set([...(s.team||[]).map(tm=>memberKey(tm)),t.owner||""])].filter(Boolean).map(name=> <option key={name} value={name}>{name}</option>)}</select>
            <select value={t.stream||"Integration"} onChange={e=>{const ts=[...pr.tasks];ts[ti]={...ts[ti],stream:e.target.value};upd("projects",pr.id,{tasks:ts});}} style={{minWidth:80,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}>
              {streamOptions.map(st=> <option key={st} value={st}>{st}</option>)}
            </select>
            <select value={t.kind||"System"} onChange={e=>{const ts=[...pr.tasks];ts[ti]={...ts[ti],kind:e.target.value};upd("projects",pr.id,{tasks:ts});}} style={{minWidth:74,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}>
              {["System","Hardware","Software","Test","Deployment"].map(k=> <option key={k} value={k}>{k}</option>)}
            </select>
            <input type="number" value={t.h} placeholder="h" onChange={e=>{const ts=[...pr.tasks];ts[ti]={...ts[ti],h:+e.target.value};upd("projects",pr.id,{tasks:ts});}} style={{width:35,padding:"2px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
            <span style={{color:C.t3}}>M</span>
            <input type="number" value={t.s} min={0} onChange={e=>{const ts=[...pr.tasks];ts[ti]={...ts[ti],s:+e.target.value};upd("projects",pr.id,{tasks:ts});}} style={{width:25,padding:"2px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
            <span style={{color:C.t3}}>W</span>
            <input type="number" value={clampW(t.sWeek)} min={1} max={4} onChange={e=>{const ts=[...pr.tasks];ts[ti]={...ts[ti],sWeek:clampW(e.target.value)};upd("projects",pr.id,{tasks:ts});}} style={{width:22,padding:"2px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
            <span style={{color:C.t3}}>—</span>
            <input type="number" value={t.e} min={0} onChange={e=>{const ts=[...pr.tasks];ts[ti]={...ts[ti],e:+e.target.value};upd("projects",pr.id,{tasks:ts});}} style={{width:25,padding:"2px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
            <span style={{color:C.t3}}>W</span>
            <input type="number" value={clampW(t.eWeek)} min={1} max={4} onChange={e=>{const ts=[...pr.tasks];ts[ti]={...ts[ti],eWeek:clampW(e.target.value)};upd("projects",pr.id,{tasks:ts});}} style={{width:22,padding:"2px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
            <select value={t.status} disabled={blockedByGate} onChange={e=>{const ts=[...pr.tasks];ts[ti]={...ts[ti],status:e.target.value};upd("projects",pr.id,{tasks:ts});}} style={{minWidth:82,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:blockedByGate?C.bg2:C.bg,color:C.t}}>
              {["Geplant","In Arbeit","Done"].map(st=> <option key={st} value={st}>{st}</option>)}
            </select>
            <select value={t.gateMode||"required"} onChange={e=>{const ts=[...pr.tasks];ts[ti]={...ts[ti],gateMode:e.target.value};upd("projects",pr.id,{tasks:ts});}} style={{minWidth:72,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}>
              <option value="required">Notwendig</option>
              <option value="optional">Optional</option>
            </select>
            <span style={{color:C.t3}}>P</span>
            <input type="number" value={Number.isFinite(t.priority)?t.priority:3} min={1} max={5} onChange={e=>{const ts=[...pr.tasks];ts[ti]={...ts[ti],priority:Math.min(5,Math.max(1,+e.target.value||1))};upd("projects",pr.id,{tasks:ts});}} style={{width:22,padding:"2px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
            {blockedByGate&&<Badge color="red">Gate Lock bis M{hardGate.mo}/W{hardGate.week}</Badge>}
            <Btn small color="danger" onClick={()=>{const ts=[...pr.tasks];ts.splice(ti,1);upd("projects",pr.id,{tasks:ts});}}>×</Btn>
          </div>
          </div>
          <div className="lp-task-section">
          <div className="lp-task-section-title">Ausführung & Qualität</div>
          <div style={{display:"flex",gap:4,alignItems:"center",marginBottom:2}}>
            <span style={{fontSize:9,color:C.t3,minWidth:70}}>Station:</span>
            <input value={t.station||""} onChange={e=>{const ts=[...pr.tasks];ts[ti]={...ts[ti],station:e.target.value};upd("projects",pr.id,{tasks:ts});}} placeholder="z.B. Zelle 2 / Station B" style={{flex:1,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
          </div>
          <div style={{display:"flex",gap:4,alignItems:"center",marginBottom:2}}>
            <span style={{fontSize:9,color:C.t3,minWidth:70}}>QA Gate:</span>
            <input value={t.qa||""} onChange={e=>{const ts=[...pr.tasks];ts[ti]={...ts[ti],qa:e.target.value};upd("projects",pr.id,{tasks:ts});}} placeholder="FAT / SAT / HIL / Review" style={{flex:1,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
            <label style={{display:"flex",alignItems:"center",gap:4,fontSize:9,color:C.t2}}>
              <input type="checkbox" checked={!!t.critical} onChange={e=>{const ts=[...pr.tasks];ts[ti]={...ts[ti],critical:e.target.checked};upd("projects",pr.id,{tasks:ts});}}/>
              Kritisch
            </label>
            <input type="number" value={t.buffer||0} min={0} onChange={e=>{const ts=[...pr.tasks];ts[ti]={...ts[ti],buffer:+e.target.value};upd("projects",pr.id,{tasks:ts});}} placeholder="Puffer" style={{width:52,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
          </div>
          </div>
          <div className="lp-task-section">
          <div className="lp-task-section-title">Abhängigkeiten & Lieferant</div>
          <div style={{display:"flex",gap:4,alignItems:"center",marginBottom:2}}>
            <span style={{fontSize:9,color:C.t3,minWidth:70}}>Abhängig von:</span>
            <select value="" onChange={e=>{const depId=e.target.value;if(!depId)return;const ts=[...pr.tasks];const deps=[...(ts[ti].deps||[])];if(!deps.includes(depId)&&depId!==t.id)deps.push(depId);ts[ti]={...ts[ti],deps};upd("projects",pr.id,{tasks:ts});}} style={{flex:1,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}>
              <option value="">Task auswählen …</option>
              {(pr.tasks||[]).filter(x=>x.id!==t.id).map(opt=><option key={opt.id} value={opt.id}>{opt.name}</option>)}
            </select>
            <span style={{fontSize:9,color:C.t3}}>Lieferant:</span>
            <select value={t.vendor||"intern"} onChange={e=>{const ts=[...pr.tasks];ts[ti]={...ts[ti],vendor:e.target.value};upd("projects",pr.id,{tasks:ts});}} style={{width:90,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}>
              <option value="intern">intern</option>
              <option value="extern">extern</option>
            </select>
          </div>
          {(t.deps||[]).length>0&&<div style={{display:"flex",gap:4,flexWrap:"wrap",marginBottom:2,paddingLeft:74}}>
            {(t.deps||[]).map(depId=>{const dep=(pr.tasks||[]).find(x=>x.id===depId);if(!dep) return null;return <span key={depId} style={{display:"inline-flex",alignItems:"center",gap:4,fontSize:9,padding:"2px 6px",border:`1px solid ${C.b}`,borderRadius:8,background:C.bg2}}>
              {dep.name}
              <button onClick={()=>{const ts=[...pr.tasks];ts[ti]={...ts[ti],deps:(ts[ti].deps||[]).filter(d=>d!==depId)};upd("projects",pr.id,{tasks:ts});}} style={{border:0,background:"transparent",cursor:"pointer",color:C.r8,fontSize:11,lineHeight:1}}>×</button>
            </span>;})}
          </div>}
          {((t.deps||[]).length===0)&&<div style={{fontSize:9,color:C.t3,paddingLeft:74,marginBottom:2}}>Keine Abhängigkeit → Priorität P{Number.isFinite(t.priority)?t.priority:3} steuert Reihenfolge.</div>}
          </div>
          <div className="lp-task-section">
          <div className="lp-task-section-title">Einkauf</div>
          <div style={{display:"flex",alignItems:"center",gap:4,paddingLeft:4,marginBottom:2}}>
            <div style={{fontSize:9,color:C.t3}}>Einkauf:</div>
            <Badge color="blue">Gate-Sync ↔ Aufgabe</Badge>
            <span style={{fontSize:9,color:C.t3}}>Positionen und Zeitfenster werden zwischen Aufgabenplanung und Gates synchronisiert.</span>
          </div>
          {(t.proc||[]).length===0&&<div style={{fontSize:9,color:C.t3,paddingLeft:4,marginBottom:2}}>—</div>}
          {(t.proc||[]).map((p,pi)=> <div key={pi} style={{display:"flex",gap:3,alignItems:"center",marginBottom:2,paddingLeft:4,fontSize:9}}>
            <input value={p.item} onChange={e=>{const ts=[...pr.tasks];const proc=[...(ts[ti].proc||[])];proc[pi]={...proc[pi],item:e.target.value};ts[ti]={...ts[ti],proc};upd("projects",pr.id,{tasks:ts});}} style={{flex:1,padding:"2px 4px",fontSize:9,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
            <input type="number" value={p.cost} onChange={e=>{const ts=[...pr.tasks];const proc=[...(ts[ti].proc||[])];proc[pi]={...proc[pi],cost:+e.target.value};ts[ti]={...ts[ti],proc};upd("projects",pr.id,{tasks:ts});}} style={{width:56,padding:"2px 4px",fontSize:9,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
            <input type="number" value={p.mo} min={0} onChange={e=>{const ts=[...pr.tasks];const proc=[...(ts[ti].proc||[])];proc[pi]={...proc[pi],mo:+e.target.value};ts[ti]={...ts[ti],proc};upd("projects",pr.id,{tasks:ts});}} style={{width:34,padding:"2px 4px",fontSize:9,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
            <Btn small color="danger" onClick={()=>{const ts=[...pr.tasks];const proc=[...(ts[ti].proc||[])];proc.splice(pi,1);ts[ti]={...ts[ti],proc};upd("projects",pr.id,{tasks:ts});}}>×</Btn>
          </div>)}
          <Btn small onClick={()=>{const ts=[...pr.tasks];const np=[...(ts[ti].proc||[]),{item:"Komponente",cost:0,mo:t.s||pr.start}];ts[ti]={...ts[ti],proc:np};upd("projects",pr.id,{tasks:ts});}}>+ Einkaufsposten</Btn>
          </div>
          <div className="lp-task-section">
          <div className="lp-task-section-title">Unteraufgaben & Breakdown</div>
          <div style={{fontSize:9,color:C.t3,paddingLeft:4,marginTop:4}}>Unteraufgaben (bis 5 Ebenen, inkl. Verantwortlich/Zeitraum/Notwendig)</div>
          <WorkTreeEditor
            nodes={t.subtasks||[]}
            maxDepth={5}
            ownerOptions={[...(s.team||[]).map(tm=>memberKey(tm))]}
            defaults={{owner:t.owner||memberKey(s.team[0])||"",s:t.s||pr.start,e:t.e||pr.start,sWeek:clampW(t.sWeek||1),eWeek:clampW(t.eWeek||4),required:t.gateMode!=="optional"}}
            onChange={(subs)=>{const ts=[...pr.tasks];const task=taskObj(ts[ti],memberKey(s.team[0])||"");const status=taskStatusFromTree(subs,task.status||"Geplant");ts[ti]={...task,subtasks:syncTree(subs),status};upd("projects",pr.id,{tasks:ts});}}
          />
          </div>
        </div>;})}<Btn small onClick={()=>upd("projects",pr.id,{tasks:[...(pr.tasks||[]),{id:gid(),name:"Neue Aufgabe",s:pr.start,e:pr.start+2,sWeek:1,eWeek:4,owner:memberKey(s.team[0])||"",h:40,status:"Geplant",gateMode:"required",priority:3,stream:(streamOptions[0]||"Integration"),kind:"System",station:"",vendor:"",qa:"",critical:false,buffer:0,deps:[],proc:[],subtasks:[]}]})}>+ Aufgabe</Btn>
          </div>}

          {editTab==="gates"&&!isSimple&&<div className="lp-modal-block lp-proj-edit-section">
        <div className="lp-modal-title">Gates & Checklisten</div>
        {(pr.milestones||[]).map((m0,mi)=>{const m=gateObj(m0,pr.start);const checks=gateChecklistForProject(m,pr.tasks,pr.milestones);return <div key={mi} style={{border:`1px solid ${C.b}`,borderRadius:8,padding:6,marginBottom:6}}>
          <div style={{display:"flex",gap:3,marginBottom:4,fontSize:10,alignItems:"center"}}>
            <input value={m.name} onChange={e=>{const ms=[...pr.milestones];ms[mi]={...m,name:e.target.value};upd("projects",pr.id,{milestones:ms});}} style={{flex:1,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
            <span style={{color:C.t3}}>Mo:</span><input type="number" value={m.mo} min={0} onChange={e=>{const ms=[...pr.milestones];ms[mi]={...m,mo:+e.target.value};upd("projects",pr.id,{milestones:ms});}} style={{width:36,padding:"2px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
            <span style={{color:C.t3}}>W:</span><input type="number" value={clampW(m.week)} min={1} max={4} onChange={e=>{const ms=[...pr.milestones];ms[mi]={...m,week:clampW(e.target.value)};upd("projects",pr.id,{milestones:ms});}} style={{width:24,padding:"2px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
            <select value={m.flowStatus||"Draft"} onChange={e=>{const ms=[...pr.milestones];ms[mi]={...m,flowStatus:e.target.value};upd("projects",pr.id,{milestones:ms});}} style={{minWidth:98,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}>
              {["Draft","Ready for Review","Approved","Rejected"].map(st=><option key={st} value={st}>{st}</option>)}
            </select>
            <select value={m.reviewer||""} onChange={e=>{const ms=[...pr.milestones];ms[mi]={...m,reviewer:e.target.value};upd("projects",pr.id,{milestones:ms});}} style={{minWidth:90,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}>
              <option value="">Reviewer</option>
              {(s.team||[]).map(tm=><option key={tm.id} value={memberKey(tm)}>{memberKey(tm)}</option>)}
            </select>
            <Badge color={gateProgress(m,pr.tasks,pr.milestones)===100?"green":"amber"}>{gateProgress(m,pr.tasks,pr.milestones)}%</Badge>
            <Btn small color="danger" onClick={()=>{const ms=[...pr.milestones];ms.splice(mi,1);upd("projects",pr.id,{milestones:ms});}}>×</Btn>
          </div>
          {checks.map((c0,ci)=>{const c=gateCheckObj(c0);const linkedTask=(pr.tasks||[]).find(t=>t.id===c.taskId);return <div key={c.id||ci} style={{border:`1px dashed ${C.b}`,borderRadius:8,padding:6,marginBottom:6,background:C.bg2}}>
            <div style={{display:"flex",gap:4,alignItems:"center",marginBottom:3}}>
              <input type="checkbox" checked={!!c.done} disabled title="Wird automatisch aus Unteraufgaben abgeleitet"/>
              <input value={c.text||""} onChange={e=>{if(c.taskId){const ts=[...pr.tasks];const ti=ts.findIndex(t=>t.id===c.taskId);if(ti>=0){ts[ti]={...ts[ti],name:e.target.value};upd("projects",pr.id,{tasks:ts});}return;}const ms=[...pr.milestones];const g=gateObj(ms[mi],pr.start);const cl=[...(g.checklist||[])];const mx=cl.findIndex(x=>!x.taskId&&(x.id===c.id));if(mx>=0)cl[mx]={...gateCheckObj(cl[mx]),text:e.target.value};ms[mi]={...g,checklist:cl};upd("projects",pr.id,{milestones:ms});}} placeholder="Grosse Aufgabe" style={{flex:1,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
              <select value={linkedTask?.owner||c.owner||""} onChange={e=>{if(!c.taskId)return;const ts=[...pr.tasks];const ti=ts.findIndex(t=>t.id===c.taskId);if(ti>=0){ts[ti]={...ts[ti],owner:e.target.value};upd("projects",pr.id,{tasks:ts});}}} disabled={!c.taskId} style={{minWidth:90,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:c.taskId?C.bg:C.bg2,color:C.t}}>
                {[...new Set([...(s.team||[]).map(tm=>memberKey(tm)),linkedTask?.owner||c.owner||""])].filter(Boolean).map(name=><option key={name} value={name}>{name}</option>)}
              </select>
              <span style={{fontSize:9,color:C.t3}}>M</span>
              <input type="number" value={linkedTask?.s??c.s??0} min={0} onChange={e=>{if(c.taskId){const ts=[...pr.tasks];const ti=ts.findIndex(t=>t.id===c.taskId);if(ti>=0){ts[ti]={...ts[ti],s:+e.target.value};upd("projects",pr.id,{tasks:ts});}return;}const ms=[...pr.milestones];const g=gateObj(ms[mi],pr.start);const cl=[...(g.checklist||[])];const mx=cl.findIndex(x=>!x.taskId&&x.id===c.id);if(mx>=0)cl[mx]={...gateCheckObj(cl[mx]),s:+e.target.value};ms[mi]={...g,checklist:cl};upd("projects",pr.id,{milestones:ms});}} style={{width:24,padding:"2px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
              <span style={{fontSize:9,color:C.t3}}>W</span>
              <input type="number" value={clampW(linkedTask?.sWeek??c.sWeek??1)} min={1} max={4} onChange={e=>{if(c.taskId){const ts=[...pr.tasks];const ti=ts.findIndex(t=>t.id===c.taskId);if(ti>=0){ts[ti]={...ts[ti],sWeek:clampW(e.target.value)};upd("projects",pr.id,{tasks:ts});}return;}const ms=[...pr.milestones];const g=gateObj(ms[mi],pr.start);const cl=[...(g.checklist||[])];const mx=cl.findIndex(x=>!x.taskId&&x.id===c.id);if(mx>=0)cl[mx]={...gateCheckObj(cl[mx]),sWeek:clampW(e.target.value)};ms[mi]={...g,checklist:cl};upd("projects",pr.id,{milestones:ms});}} style={{width:20,padding:"2px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
              <span style={{fontSize:9,color:C.t3}}>—</span>
              <input type="number" value={linkedTask?.e??c.e??0} min={0} onChange={e=>{if(c.taskId){const ts=[...pr.tasks];const ti=ts.findIndex(t=>t.id===c.taskId);if(ti>=0){ts[ti]={...ts[ti],e:+e.target.value};upd("projects",pr.id,{tasks:ts});}return;}const ms=[...pr.milestones];const g=gateObj(ms[mi],pr.start);const cl=[...(g.checklist||[])];const mx=cl.findIndex(x=>!x.taskId&&x.id===c.id);if(mx>=0)cl[mx]={...gateCheckObj(cl[mx]),e:+e.target.value};ms[mi]={...g,checklist:cl};upd("projects",pr.id,{milestones:ms});}} style={{width:24,padding:"2px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
              <span style={{fontSize:9,color:C.t3}}>W</span>
              <input type="number" value={clampW(linkedTask?.eWeek??c.eWeek??4)} min={1} max={4} onChange={e=>{if(c.taskId){const ts=[...pr.tasks];const ti=ts.findIndex(t=>t.id===c.taskId);if(ti>=0){ts[ti]={...ts[ti],eWeek:clampW(e.target.value)};upd("projects",pr.id,{tasks:ts});}return;}const ms=[...pr.milestones];const g=gateObj(ms[mi],pr.start);const cl=[...(g.checklist||[])];const mx=cl.findIndex(x=>!x.taskId&&x.id===c.id);if(mx>=0)cl[mx]={...gateCheckObj(cl[mx]),eWeek:clampW(e.target.value)};ms[mi]={...g,checklist:cl};upd("projects",pr.id,{milestones:ms});}} style={{width:20,padding:"2px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
              <select value={c.required===false?"optional":"required"} onChange={e=>{if(c.taskId){const ts=[...pr.tasks];const ti=ts.findIndex(t=>t.id===c.taskId);if(ti>=0){ts[ti]={...ts[ti],gateMode:e.target.value==="optional"?"optional":"required"};upd("projects",pr.id,{tasks:ts});}return;}const ms=[...pr.milestones];const g=gateObj(ms[mi],pr.start);const cl=[...(g.checklist||[])];const mx=cl.findIndex(x=>!x.taskId&&x.id===c.id);if(mx>=0)cl[mx]={...gateCheckObj(cl[mx]),required:e.target.value!=="optional"};ms[mi]={...g,checklist:cl};upd("projects",pr.id,{milestones:ms});}} style={{minWidth:72,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}>
                <option value="required">Notwendig</option>
                <option value="optional">Optional</option>
              </select>
              <Badge color={c.done?"green":"amber"}>{c.done?"Erledigt":"Offen"}</Badge>
              {c.required===false&&<Badge color="blue">ohne Gate-Einfluss</Badge>}
              <Btn small color="danger" onClick={()=>{if(c.taskId) return;const ms=[...pr.milestones];const g=gateObj(ms[mi],pr.start);const cl=[...(g.checklist||[])].filter(x=>x.id!==c.id);ms[mi]={...g,checklist:cl};upd("projects",pr.id,{milestones:ms});}}>{c.taskId?"↔":"×"}</Btn>
            </div>
            <div style={{paddingLeft:14}}>
              <WorkTreeEditor
                nodes={c.subtasks||[]}
                maxDepth={5}
                ownerOptions={[...(s.team||[]).map(tm=>memberKey(tm))]}
                defaults={{owner:linkedTask?.owner||c.owner||memberKey(s.team[0])||"",s:linkedTask?.s??c.s??pr.start,e:linkedTask?.e??c.e??m.mo,sWeek:clampW(linkedTask?.sWeek??c.sWeek??1),eWeek:clampW(linkedTask?.eWeek??c.eWeek??4),required:c.required!==false}}
                onChange={(subs)=>{
                  if(c.taskId){
                    const ts=[...pr.tasks];const ti=ts.findIndex(t=>t.id===c.taskId);
                    if(ti>=0){const task=taskObj(ts[ti],memberKey(s.team[0])||"");const status=taskStatusFromTree(subs,task.status||"Geplant");ts[ti]={...task,subtasks:syncTree(subs),status};upd("projects",pr.id,{tasks:ts});}
                    return;
                  }
                  const ms=[...pr.milestones];const g=gateObj(ms[mi],pr.start);const cl=[...(g.checklist||[])];const mx=cl.findIndex(x=>!x.taskId&&x.id===c.id);
                  if(mx>=0){const item=gateCheckObj(cl[mx]);cl[mx]={...item,subtasks:syncTree(subs),done:syncTree(subs).length>0?syncTree(subs).every(x=>x.done):item.done};ms[mi]={...g,checklist:cl};upd("projects",pr.id,{milestones:ms});}
                }}
              />
            </div>
          </div>;})}
          <Btn small onClick={()=>{const ms=[...pr.milestones];const g=gateObj(ms[mi],pr.start);ms[mi]={...g,checklist:[...(g.checklist||[]),{id:gid(),text:"Neuer Check",done:false,subtasks:[],s:pr.start,e:g.mo,sWeek:1,eWeek:4}]};upd("projects",pr.id,{milestones:ms});}}>+ Check</Btn>
        </div>;})}
        <Btn small onClick={()=>upd("projects",pr.id,{milestones:[...(pr.milestones||[]),{id:gid(),name:"Neues Gate",mo:pr.start,week:4,checklist:[]}]})}>+ Gate</Btn>
          </div>}

          {editTab==="revenue"&&!isSimple&&<div className="lp-modal-block lp-proj-edit-section">
        <div className="lp-modal-title">Projekt-Einnahmen</div>
        {(pr.revenue||[]).map((r,ri)=> <div key={ri} style={{display:"flex",gap:3,marginBottom:2,fontSize:10,alignItems:"center"}}>
          <input value={r.l} onChange={e=>{const rs=[...pr.revenue];rs[ri]={...rs[ri],l:e.target.value};upd("projects",pr.id,{revenue:rs});}} style={{flex:1,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
          <input type="number" value={r.amt} onChange={e=>{const rs=[...pr.revenue];rs[ri]={...rs[ri],amt:+e.target.value};upd("projects",pr.id,{revenue:rs});}} style={{width:60,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
          <span style={{color:C.t3}}>Mo:</span><input type="number" value={r.mo} min={0} onChange={e=>{const rs=[...pr.revenue];rs[ri]={...rs[ri],mo:+e.target.value};upd("projects",pr.id,{revenue:rs});}} style={{width:30,padding:"2px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
          <span style={{color:C.t3}}>W:</span><input type="number" value={r.week??1} min={1} max={4} onChange={e=>{const rs=[...pr.revenue];rs[ri]={...rs[ri],week:+e.target.value};upd("projects",pr.id,{revenue:rs});}} style={{width:26,padding:"2px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
          <Btn small color="danger" onClick={()=>{const rs=[...pr.revenue];rs.splice(ri,1);upd("projects",pr.id,{revenue:rs});}}>×</Btn>
        </div>)}<Btn small onClick={()=>upd("projects",pr.id,{revenue:[...(pr.revenue||[]),{l:"Zahlung",amt:0,mo:pr.start,week:1}]})}>+ Einnahme</Btn>
          </div>}
          {cx==="expert"&&editTab==="expert"&&<div className="lp-modal-block lp-proj-edit-section">
        <div className="lp-modal-title">Expert-Features (Analyse)</div>
        <div style={{display:"flex",gap:4,flexWrap:"wrap",marginBottom:8}}>
          {roleCanEdit(s)&&<><Btn small onClick={()=>{const by=s.currentUser||ROLE_LEITUNG;up(x=>{const i=(x.projects||[]).findIndex(p=>p.id===pr.id);if(i<0)return;const snap=dclone(x.projects[i]);x.projects[i].baseline={at:new Date().toLocaleString("de-DE"),by,snapshot:snap};x.projects[i].changeLog=[...(x.projects[i].changeLog||[]),{id:gid(),at:new Date().toLocaleString("de-DE"),by,reason:"Baseline eingefroren"}];});}}>Baseline einfrieren</Btn>
          <Btn small onClick={()=>{const reason=window.prompt("Change-Reason");if(!reason)return;const by=s.currentUser||ROLE_LEITUNG;up(x=>{const i=(x.projects||[]).findIndex(p=>p.id===pr.id);if(i<0)return;x.projects[i].changeLog=[...(x.projects[i].changeLog||[]),{id:gid(),at:new Date().toLocaleString("de-DE"),by,reason}];});}}>Change-Eintrag</Btn></>}
          {pr.baseline&&<Badge color="teal">Baseline: {pr.baseline.at}</Badge>}
        </div>
        {pr.baseline&&<div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:6,marginBottom:8}}>
          {(()=>{const d=projectDelta(pr)||{budget:0,proc:0,hours:0};return <>
            <Num label="Δ Budget" value={fE(d.budget)} status={d.budget>0?"warn":"ok"}/>
            <Num label="Δ Einkauf" value={fE(d.proc)} status={d.proc>0?"warn":"ok"}/>
            <Num label="Δ Stunden" value={`${fmt(d.hours)}h`} status={d.hours>0?"warn":"ok"}/>
          </>;})()}
        </div>}
        <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8,marginBottom:8}}>
          <div className="lp-surface">
            <div style={{fontSize:10,fontWeight:600,marginBottom:4}}>Critical Path</div>
            {(()=>{const cp=criticalPathAnalysis(pr);return <>
              <div style={{fontSize:10,color:C.t2,marginBottom:4}}>Dauer: {cp.durationW} Wochen</div>
              <div style={{fontSize:10}}>{cp.path.map(t=>t.name).join(" → ")||"—"}</div>
            </>;})()}
          </div>
          <div className="lp-surface">
            <div style={{fontSize:10,fontWeight:600,marginBottom:4}}>Delay-Impact Simulator</div>
            {(()=>{const sim={taskId:(expertSim[pr.id]?.taskId)||((pr.tasks||[])[0]?.id||""),delay:(expertSim[pr.id]?.delay??2)};const impact=delayImpact(pr,sim.taskId,sim.delay);return <>
              <div style={{display:"flex",gap:4,alignItems:"center",marginBottom:4}}>
                <select value={sim.taskId} onChange={e=>setExpertSim(v=>({...v,[pr.id]:{...(v[pr.id]||{}),taskId:e.target.value}}))} style={{flex:1,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}>
                  {(pr.tasks||[]).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
                <span style={{fontSize:9,color:C.t3}}>+W</span>
                <input type="number" min={0} value={sim.delay} onChange={e=>setExpertSim(v=>({...v,[pr.id]:{...(v[pr.id]||{}),delay:+e.target.value}}))} style={{width:40,padding:"2px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
              </div>
              <div style={{fontSize:10,color:C.t2}}>{impact.length?`Betroffene Gates: ${impact.map(x=>x.gate.name).join(", ")}`:"Keine Gate-Kollision im Simulationsfall."}</div>
            </>;})()}
          </div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8}}>
          <div className="lp-surface">
            <div style={{fontSize:10,fontWeight:600,marginBottom:4}}>Kritische Abhängigkeiten</div>
            {(st.dependencyIssues||[]).slice(0,6).map((d,i)=><div key={i} style={{fontSize:10,padding:"3px 0",borderBottom:`0.5px solid ${C.b}`}}>{d}</div>)}
            {(!st.dependencyIssues||st.dependencyIssues.length===0)&&<div style={{fontSize:10,color:C.t3}}>Keine kritischen Ketten erkannt.</div>}
          </div>
          <div className="lp-surface">
            <div style={{fontSize:10,fontWeight:600,marginBottom:4}}>Kapazitäts-Hotspots</div>
            {(st.capacityWarnings||[]).slice(0,6).map((d,i)=><div key={i} style={{fontSize:10,padding:"3px 0",borderBottom:`0.5px solid ${C.b}`}}>{d}</div>)}
            {(!st.capacityWarnings||st.capacityWarnings.length===0)&&<div style={{fontSize:10,color:C.t3}}>Keine Hotspots erkannt.</div>}
          </div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:6,marginTop:8}}>
          <Num label="Gate-Reifegrad" value={`${(pr.milestones||[]).length?Math.round((pr.milestones||[]).reduce((a,m)=>a+gateProgress(m,pr.tasks,pr.milestones),0)/Math.max(1,(pr.milestones||[]).length)):100}%`} sub={`${(pr.milestones||[]).length} Gates`}/>
          <Num label="Cost/Revenue Ratio" value={st.plannedRevenue>0?`${Math.round((st.procCost/st.plannedRevenue)*100)}%`:"—"} sub={`${fE(st.procCost)} / ${fE(st.plannedRevenue)}`}/>
          <Num label="Risk-Hinweis" value={st.riskLevel==="high"?"Hoch":st.riskLevel==="med"?"Mittel":"Niedrig"} status={st.riskLevel==="high"?"danger":st.riskLevel==="med"?"warn":"ok"}/>
        </div>
        <div className="lp-modal-title" style={{marginTop:14}}>PM-Methodik · Auftrag, Deliverables, RACI, Issues, Change, Steuerung</div>
        <p style={{fontSize:9,color:C.t3,margin:"0 0 10px",lineHeight:1.45}}>Inhaltlich gekoppelt an Ihre <strong>Gates</strong> und <strong>Tasks</strong> im gleichen Projekt. <strong>Outlook:</strong> Termine als .ics erzeugen (Teilnehmer mit E-Mail in „Mitarbeitende“). Ohne Microsoft Graph wird nicht automatisch gesendet — Datei herunterladen und in Outlook öffnen oder weiterleiten.</p>
        <div className="lp-surface" style={{marginBottom:8}}>
          <div style={{fontSize:10,fontWeight:600,marginBottom:6}}>1) Projektauftrag &amp; Scope</div>
          {[["goal","Ziel / Nutzen"],["scopeIn","Scope (enthalten)"],["scopeOut","Out-of-Scope"],["successKpis","Erfolgskriterien / KPIs"],["sponsor","Sponsor / Steering"]].map(([k,lab])=><div key={k} style={{marginBottom:6}}><div style={{fontSize:9,color:C.t2}}>{lab}</div><textarea value={kit.charter[k]||""} readOnly={pmRo} onChange={e=>patchPmKit(p=>{p.charter={...p.charter,[k]:e.target.value};})} rows={k==="goal"?2:1} style={{width:"100%",fontSize:10,padding:5,borderRadius:6,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/></div>)}
        </div>
        <div className="lp-surface" style={{marginBottom:8}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}><div style={{fontSize:10,fontWeight:600}}>2) Deliverables (WBS-light)</div>{!pmRo&&<Btn small onClick={()=>patchPmKit(p=>{p.deliverables=[...p.deliverables,{id:gid(),name:"Neues Deliverable",dueMo:pr.start,owner:"",status:"Geplant"}];})}>+ Deliverable</Btn>}</div>
          {kit.deliverables.length===0&&<div style={{fontSize:9,color:C.t3}}>Noch keine Deliverables — erfasst messbare Projektergebnisse.</div>}
          {kit.deliverables.map((d,i)=><div key={d.id} style={{display:"grid",gridTemplateColumns:"1fr 80px 100px 90px auto",gap:4,alignItems:"center",marginBottom:4,fontSize:10}}>
            <input value={d.name} readOnly={pmRo} onChange={e=>patchPmKit(p=>{const x=[...p.deliverables];x[i]={...x[i],name:e.target.value};p.deliverables=x;})} style={{padding:"3px 5px",borderRadius:5,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
            <input type="number" value={d.dueMo} readOnly={pmRo} onChange={e=>patchPmKit(p=>{const x=[...p.deliverables];x[i]={...x[i],dueMo:+e.target.value};p.deliverables=x;})} title="Fällig Plan-Monat" style={{padding:"3px",borderRadius:5,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
            <input value={d.owner} readOnly={pmRo} onChange={e=>patchPmKit(p=>{const x=[...p.deliverables];x[i]={...x[i],owner:e.target.value};p.deliverables=x;})} placeholder="Owner" style={{padding:"3px",borderRadius:5,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
            <select value={d.status||"Geplant"} disabled={pmRo} onChange={e=>patchPmKit(p=>{const x=[...p.deliverables];x[i]={...x[i],status:e.target.value};p.deliverables=x;})} style={{padding:"2px",fontSize:9,borderRadius:5,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}>{["Geplant","In Arbeit","Done","Risiko"].map(o=><option key={o} value={o}>{o}</option>)}</select>
            {!pmRo&&<Btn small color="danger" onClick={()=>patchPmKit(p=>{p.deliverables=p.deliverables.filter((_,j)=>j!==i);})}>×</Btn>}
          </div>)}
        </div>
        <div className="lp-surface" style={{marginBottom:8}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}><div style={{fontSize:10,fontWeight:600}}>3) RACI (Auszug)</div>{!pmRo&&<Btn small onClick={()=>patchPmKit(p=>{p.raci=[...p.raci,{id:gid(),wp:"Arbeitspaket / Thema",r:"",a:"",c:"",i:""}];})}>+ Zeile</Btn>}</div>
          <div style={{fontSize:9,color:C.t3,marginBottom:4}}>R=Responsible, A=Accountable, C=Consulted, I=Informed — Namen oder Rollen wie in Tasks.</div>
          {kit.raci.map((row,i)=><div key={row.id} style={{display:"grid",gridTemplateColumns:"1fr 72px 72px 72px 72px auto",gap:3,alignItems:"center",marginBottom:3,fontSize:9}}>
            <input value={row.wp} readOnly={pmRo} onChange={e=>patchPmKit(p=>{const x=[...p.raci];x[i]={...x[i],wp:e.target.value};p.raci=x;})} style={{padding:"2px 4px",borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
            {["r","a","c","i"].map(k=><input key={k} value={row[k]||""} readOnly={pmRo} onChange={e=>patchPmKit(p=>{const x=[...p.raci];x[i]={...x[i],[k]:e.target.value};p.raci=x;})} placeholder={k.toUpperCase()} style={{padding:"2px",borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>)}
            {!pmRo&&<Btn small color="danger" onClick={()=>patchPmKit(p=>{p.raci=p.raci.filter((_,j)=>j!==i);})}>×</Btn>}
          </div>)}
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:8}}>
          <div className="lp-surface">
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}><div style={{fontSize:10,fontWeight:600}}>4) Issues</div>{!pmRo&&<Btn small onClick={()=>patchPmKit(p=>{p.issues=[...p.issues,{id:gid(),title:"",owner:"",status:"Offen",dueMo:pr.start}];})}>+ Issue</Btn>}</div>
            {kit.issues.map((iss,i)=><div key={iss.id} style={{display:"grid",gridTemplateColumns:"1fr 70px 70px 50px auto",gap:3,marginBottom:3,fontSize:9}}>
              <input value={iss.title} readOnly={pmRo} onChange={e=>patchPmKit(p=>{const x=[...p.issues];x[i]={...x[i],title:e.target.value};p.issues=x;})} placeholder="Thema" style={{padding:"2px 4px",borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
              <input value={iss.owner} readOnly={pmRo} onChange={e=>patchPmKit(p=>{const x=[...p.issues];x[i]={...x[i],owner:e.target.value};p.issues=x;})} placeholder="Owner" style={{padding:"2px",borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
              <select value={iss.status} disabled={pmRo} onChange={e=>patchPmKit(p=>{const x=[...p.issues];x[i]={...x[i],status:e.target.value};p.issues=x;})} style={{fontSize:9,padding:"2px",borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}>{["Offen","In Arbeit","Gelöst"].map(o=><option key={o} value={o}>{o}</option>)}</select>
              <input type="number" value={iss.dueMo} readOnly={pmRo} onChange={e=>patchPmKit(p=>{const x=[...p.issues];x[i]={...x[i],dueMo:+e.target.value};p.issues=x;})} style={{padding:"2px",borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
              {!pmRo&&<Btn small color="danger" onClick={()=>patchPmKit(p=>{p.issues=p.issues.filter((_,j)=>j!==i);})}>×</Btn>}
            </div>)}
          </div>
          <div className="lp-surface">
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}><div style={{fontSize:10,fontWeight:600}}>5) Change Requests</div>{!pmRo&&<Btn small onClick={()=>patchPmKit(p=>{p.changeRequests=[...p.changeRequests,{id:gid(),title:"",impact:"",status:"Entwurf"}];})}>+ Change</Btn>}</div>
            {kit.changeRequests.map((ch,i)=><div key={ch.id} style={{display:"grid",gridTemplateColumns:"1fr 1fr 80px auto",gap:3,marginBottom:3,fontSize:9}}>
              <input value={ch.title} readOnly={pmRo} onChange={e=>patchPmKit(p=>{const x=[...p.changeRequests];x[i]={...x[i],title:e.target.value};p.changeRequests=x;})} placeholder="Änderung" style={{padding:"2px 4px",borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
              <input value={ch.impact} readOnly={pmRo} onChange={e=>patchPmKit(p=>{const x=[...p.changeRequests];x[i]={...x[i],impact:e.target.value};p.changeRequests=x;})} placeholder="Impact (Zeit/Kosten/Scope)" style={{padding:"2px 4px",borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
              <select value={ch.status} disabled={pmRo} onChange={e=>patchPmKit(p=>{const x=[...p.changeRequests];x[i]={...x[i],status:e.target.value};p.changeRequests=x;})} style={{fontSize:9,padding:"2px",borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}>{["Entwurf","Zur Freigabe","Genehmigt","Abgelehnt"].map(o=><option key={o} value={o}>{o}</option>)}</select>
              {!pmRo&&<Btn small color="danger" onClick={()=>patchPmKit(p=>{p.changeRequests=p.changeRequests.filter((_,j)=>j!==i);})}>×</Btn>}
            </div>)}
          </div>
        </div>
        <div className="lp-surface" style={{marginBottom:8}}>
          <div style={{fontSize:10,fontWeight:600,marginBottom:4}}>6) Steuerungs-Rhythmus (Freitext)</div>
          <textarea value={kit.commsCadence||""} readOnly={pmRo} onChange={e=>patchPmKit(p=>{p.commsCadence=e.target.value;})} placeholder="z. B. Weekly Ops Di10:00, Steering 1. Fr im Monat, Gate-Reviews mit Checklisten …" rows={2} style={{width:"100%",fontSize:10,padding:5,borderRadius:6,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
        </div>
        <div className="lp-surface" style={{marginBottom:8}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}><div style={{fontSize:10,fontWeight:600}}>7) Termine &amp; Outlook (.ics)</div>{!pmRo&&<Btn small onClick={()=>patchPmKit(p=>{const start=new Date();start.setMinutes(0,0,0);start.setHours(start.getHours()+1);p.meetings=[...p.meetings,{id:gid(),title:"Steering / Gate-Review",desc:`Projekt: ${pr.name}`,location:"",startLocal:toDatetimeLocalValue(start),durationMin:60,agendaLink:"",attendeeTeamIds:(s.team||[]).slice(0,3).map(t=>t.id)}];})}>+ Termin</Btn>}</div>
          {kit.meetings.length===0&&<div style={{fontSize:9,color:C.t3}}>Noch keine Termine — .ics enthält ATTENDEE-Zeilen nur für Kolleg:innen mit E-Mail im Profil.</div>}
          {kit.meetings.map((m,mi)=><div key={m.id} style={{border:`1px solid ${C.b}`,borderRadius:8,padding:8,marginBottom:6}}>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6,marginBottom:6}}>
              <div><div style={{fontSize:9,color:C.t2}}>Titel</div><input value={m.title} readOnly={pmRo} onChange={e=>patchPmKit(p=>{const x=[...p.meetings];x[mi]={...x[mi],title:e.target.value};p.meetings=x;})} style={{width:"100%",padding:"3px 5px",fontSize:10,borderRadius:5,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/></div>
              <div><div style={{fontSize:9,color:C.t2}}>Ort / Link</div><input value={m.location||""} readOnly={pmRo} onChange={e=>patchPmKit(p=>{const x=[...p.meetings];x[mi]={...x[mi],location:e.target.value};p.meetings=x;})} style={{width:"100%",padding:"3px 5px",fontSize:10,borderRadius:5,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/></div>
            </div>
            <div style={{marginBottom:6}}><div style={{fontSize:9,color:C.t2}}>Agenda-Link (URL, optional)</div><input value={m.agendaLink||""} readOnly={pmRo} onChange={e=>patchPmKit(p=>{const x=[...p.meetings];x[mi]={...x[mi],agendaLink:e.target.value};p.meetings=x;})} placeholder="https://…" style={{width:"100%",padding:"3px 5px",fontSize:10,borderRadius:5,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/></div>
            <div style={{marginBottom:6}}><div style={{fontSize:9,color:C.t2}}>Agenda / Notizen</div><textarea value={m.desc||""} readOnly={pmRo} onChange={e=>patchPmKit(p=>{const x=[...p.meetings];x[mi]={...x[mi],desc:e.target.value};p.meetings=x;})} rows={2} style={{width:"100%",fontSize:10,padding:5,borderRadius:6,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/></div>
            <div style={{display:"flex",gap:6,flexWrap:"wrap",alignItems:"center",marginBottom:6}}>
              <div><span style={{fontSize:9,color:C.t2}}>Start</span><input type="datetime-local" value={m.startLocal||""} readOnly={pmRo} onChange={e=>patchPmKit(p=>{const x=[...p.meetings];x[mi]={...x[mi],startLocal:e.target.value};p.meetings=x;})} style={{marginLeft:4,padding:"3px",fontSize:10,borderRadius:5,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/></div>
              <div><span style={{fontSize:9,color:C.t2}}>Min</span><input type="number" min={15} step={15} value={m.durationMin||60} readOnly={pmRo} onChange={e=>patchPmKit(p=>{const x=[...p.meetings];x[mi]={...x[mi],durationMin:+e.target.value};p.meetings=x;})} style={{width:48,marginLeft:4,padding:"3px",fontSize:10,borderRadius:5,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/></div>
            </div>
            <div style={{fontSize:9,color:C.t2,marginBottom:4}}>Teilnehmer (E-Mail aus Stammdaten)</div>
            <div style={{display:"flex",flexWrap:"wrap",gap:6,marginBottom:6}}>
              {(s.team||[]).map(tm=><label key={tm.id} style={{display:"flex",alignItems:"center",gap:4,fontSize:9,cursor:pmRo?"default":"pointer"}}>
                <input type="checkbox" disabled={pmRo} checked={(m.attendeeTeamIds||[]).includes(tm.id)} onChange={e=>patchPmKit(p=>{const x=[...p.meetings];const ids=new Set(x[mi].attendeeTeamIds||[]);if(e.target.checked)ids.add(tm.id);else ids.delete(tm.id);x[mi]={...x[mi],attendeeTeamIds:[...ids]};p.meetings=x;})}/>
                {memberKey(tm)}{tm.email?` (${tm.email})`:" (ohne E-Mail)"}
              </label>)}
            </div>
            <div style={{display:"flex",gap:4,flexWrap:"wrap"}}>
              <Btn small onClick={()=>{const start=m.startLocal?new Date(m.startLocal):new Date();const end=new Date(start.getTime()+Math.max(15,m.durationMin||60)*60000);const att=teamAttendees(s,m.attendeeTeamIds||[]);downloadIcsFile({title:`${pr.name} · ${m.title||"Termin"}`,description:[m.desc,m.agendaLink?`Link: ${m.agendaLink}`:"",`Projekt: ${pr.name}`,att.length?`Teilnehmer: ${att.map(a=>`${a.name} <${a.email}>`).join("; ")}`:""].filter(Boolean).join("\n"),location:m.location||"",start,end,attendees:att});}}>Outlook-Termin (.ics)</Btn>
              {!pmRo&&<Btn small color="danger" onClick={()=>patchPmKit(p=>{p.meetings=p.meetings.filter((_,j)=>j!==mi);})}>Entfernen</Btn>}
            </div>
          </div>)}
        </div>
        <div className="lp-surface">
          <div style={{fontSize:10,fontWeight:600,marginBottom:4}}>8) Lessons Learned</div>
          <textarea value={kit.lessons||""} readOnly={pmRo} onChange={e=>patchPmKit(p=>{p.lessons=e.target.value;})} placeholder="Nach jedem Gate oder Projektende: Was lief gut, was ändern wir beim nächsten Mal?" rows={3} style={{width:"100%",fontSize:10,padding:5,borderRadius:6,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
        </div>
          </div>}
        </div>
      </>;})()}
      </Modal>;})()}

      {modal?.type==="person"&&(()=>{const t=s.team.find(x=>x.id===modal.id);if(!t) return null;
        const personId=memberKey(t);
        const dealWork=(s.deals||[]).filter(d=>!d.wi||s.wiMode).flatMap(d=>(d.work||[]).filter(w=>w.who===personId||w.who===t.role).map(w=>({...w,src:d.name,type:"Deal"})));
        const projWork=(s.projects||[]).filter(p=>!p.wi||s.wiMode).flatMap(p=>(p.tasks||[]).filter(tk=>tk.owner===personId||tk.owner===t.role).map(tk=>({who:personId,h:tk.h||0,s:tk.s||0,e:tk.e||0,src:p.name,type:"Projekt",task:tk.name})));
        const allWork=[...dealWork,...projWork];
        const totalH=allWork.reduce((a,w)=>a+(w.h||0),0);const avail=effectiveWeeklyHours(t)*4.33*3*(t.cnt||1);const utilPct=avail>0?totalH/avail*100:0;
        const yearlyH=12;
        const monthlyAvail=effectiveWeeklyHours(t)*4.33*(t.cnt||1);
        const monthlyLoad=Array.from({length:yearlyH},()=>0);
        const monthlyProjects=Array.from({length:yearlyH},()=>new Set());
        const yearlyAssignments=allWork.map(w=>{const start=Math.max(0,Math.min(yearlyH-1,w.s||0));const end=Math.max(start+1,Math.min(yearlyH,w.e||start+1));const dur=Math.max(1,end-start);for(let m=start;m<end;m++)monthlyLoad[m]+=((w.h||0)/dur);return {...w,start,end};});
        yearlyAssignments.forEach(w=>{for(let m=w.start;m<w.end;m++)monthlyProjects[m].add(w.src||"Unbekannt");});
        const monthlyProjectCount=monthlyProjects.map(set=>set.size);
        const monthUtil=monthlyLoad.map(h=>monthlyAvail>0?Math.round(h/monthlyAvail*100):0);
        const warnProjects=Math.max(1,s.overloadWarnProjects??3);
        const dangerProjects=Math.max(warnProjects+1,s.overloadDangerProjects??4);
        return <Modal title={memberKey(t)} onClose={()=>setModal(null)}>
          <IR label="Name" value={t.name||""} onChange={v=>upd("team",t.id,{name:v})}/><IR label="Rolle" value={t.role} onChange={v=>upd("team",t.id,{role:v})}/><IR label="E-Mail" value={t.email||""} onChange={v=>upd("team",t.id,{email:v})} ph="für Kalendereinladungen (.ics)"/><IR label="Gehalt (Monat)" value={t.cost} type="number" onChange={v=>upd("team",t.id,{cost:v})}/><SR label="Anzahl (FTE)" value={t.cnt||1} min={1} max={5} step={1} onChange={v=>upd("team",t.id,{cnt:v})}/><IR label="Basis h/Woche" value={t.hw} type="number" onChange={v=>upd("team",t.id,{hw:v})}/><Sel label="Abteilung" value={t.dept} onChange={v=>upd("team",t.id,{dept:v})} options={["Mgmt","Tech","Produkt","Sales","Marketing","HR","Sonstiges"]}/>
          <div style={{fontSize:10,color:C.t2,marginBottom:8,lineHeight:1.4}}>FTE und Stunden wirken auf Kapazität und Kosten. Detaillierte Wochentage stehen unter „Mitarbeitende“ → „Arbeitszeiten“.</div>
          <SH>Auslastung (3 Mo.)</SH>
          <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:6}}><div style={{flex:1,minWidth:0}}><Bar value={utilPct} max={100} h={6} track="soft" color={utilPct>90?C.r8:utilPct>70?C.a8:C.g8}/></div><span style={{fontSize:11,fontWeight:500,whiteSpace:"nowrap"}}>{Math.round(totalH)}h / {Math.round(avail)}h ({Math.round(utilPct)}%)</span></div>
          <SH>Jahres-Gantt & Überlastung</SH>
          <div style={{overflowX:"auto",marginBottom:8}}>
            <div style={{minWidth:640}}>
              <div style={{display:"grid",gridTemplateColumns:"180px 1fr",gap:6,marginBottom:4}}>
                <div style={{fontSize:9,color:C.t3}}>Monate</div>
                <div style={{display:"grid",gridTemplateColumns:"repeat(12,minmax(0,1fr))",gap:2}}>{Array.from({length:12},(_,i)=><div key={i} style={{fontSize:8,textAlign:"center",color:C.t3}}>{mS(i,s.sm)}</div>)}</div>
              </div>
              {yearlyAssignments.slice(0,10).map((w,i)=><div key={i} style={{display:"grid",gridTemplateColumns:"180px 1fr",gap:6,alignItems:"center",marginBottom:3}}>
                <div style={{fontSize:9,color:C.t2,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}><Badge color={w.type==="Deal"?"teal":"purple"}>{w.type}</Badge> {w.task?`${w.task} · `:""}{w.src}</div>
                <div style={{position:"relative",height:14,background:C.bg2,border:`1px solid ${C.b}`,borderRadius:6}}>
                  <div style={{position:"absolute",left:`${(w.start/12)*100}%`,width:`${((w.end-w.start)/12)*100}%`,top:1,bottom:1,borderRadius:5,background:w.type==="Deal"?C.tl50:C.bl50,border:`1px solid ${w.type==="Deal"?C.tl8:C.bl8}`}} />
                </div>
              </div>)}
              <div style={{display:"grid",gridTemplateColumns:"180px 1fr",gap:6,alignItems:"center",marginTop:6}}>
                <div style={{fontSize:9,fontWeight:600}}>Überlastungs-Heatmap</div>
                <div style={{display:"grid",gridTemplateColumns:"repeat(12,minmax(0,1fr))",gap:2}}>
                  {monthUtil.map((u,i)=>{const pCount=monthlyProjectCount[i]||0;const bg=pCount>=dangerProjects?"rgba(220,38,38,.65)":pCount>=warnProjects?"rgba(217,119,6,.55)":"rgba(22,163,74,.45)";return <div key={i} title={`${mS(i,s.sm)}: ${pCount} Projekte · ${u}% Auslastung`} style={{height:12,borderRadius:3,background:bg}} />;})}
                </div>
              </div>
            </div>
          </div>
          <SH>Zugewiesene Arbeit</SH>
          {allWork.map((w,i)=> <div key={i} style={{display:"flex",justifyContent:"space-between",padding:"2px 0",borderBottom:`0.5px solid ${C.b}`,fontSize:10}}>
            <span><Badge color={w.type==="Deal"?"teal":"purple"}>{w.type}</Badge> {w.src}</span><span>{w.h}h (M{w.s}—M{w.e})</span>
          </div>)}
          {allWork.length===0&&<div style={{fontSize:10,color:C.t3}}>Keine Arbeit zugewiesen.</div>}
        </Modal>;})()}

      {modal?.type==="hire"&&(()=>{const h=s.hires.find(x=>x.id===modal.id);if(!h) return null;return <Modal title={h.role} onClose={()=>setModal(null)}>
        <IR label="Rolle" value={h.role} onChange={v=>upd("hires",h.id,{role:v})}/><IR label="Gehalt" value={h.cost} type="number" onChange={v=>upd("hires",h.id,{cost:v})}/><Sel label="Abteilung" value={h.dept} onChange={v=>upd("hires",h.id,{dept:v})} options={["Tech","Produkt","Sales","Marketing","HR","Sonstiges"]}/><SR label="Start-Monat" value={h.mo} min={0} max={s.pm-1} step={1} onChange={v=>upd("hires",h.id,{mo:v})} format={v=>mL(v,s.sy,s.sm)}/><SR label="Einarbeitung" value={h.rampUp||0} min={0} max={6} step={1} onChange={v=>upd("hires",h.id,{rampUp:v})} suffix=" Mo."/><SR label="h/Woche" value={h.hw||40} min={10} max={50} step={5} onChange={v=>upd("hires",h.id,{hw:v})}/>
        <div style={{fontSize:10,color:C.t2,marginTop:4}}>Ab Startmonat wird die Stelle mit 100% Kosten berücksichtigt. Die Einarbeitungszeit ({h.rampUp||0} Mo.) dient nur der Planungskennzeichnung.</div>
      </Modal>;})()}

      {modal?.type==="fund"&&(()=>{const r=s.rounds.find(x=>x.id===modal.id);if(!r) return null;return <Modal title={r.name} onClose={()=>setModal(null)}><IR label="Name" value={r.name} onChange={v=>upd("rounds",r.id,{name:v})}/><Sel label="Status" value={r.status} onChange={v=>upd("rounds",r.id,{status:v})} options={["Plan","Prep","Aktiv","Done"]}/><IR label="Lead" value={r.lead||""} onChange={v=>upd("rounds",r.id,{lead:v})}/><IR label="Ziel-Metriken" value={r.metrics||""} onChange={v=>upd("rounds",r.id,{metrics:v})}/><IR label="Woche (1-4)" value={r.week??1} type="number" onChange={v=>upd("rounds",r.id,{week:Math.max(1,Math.min(4,v||1))})}/></Modal>;})()}

      {modal?.type==="cash-week"&&(()=>{const m=modal.month;const month=proj.months?.[m];if(month==null)return null;const weeks=monthWeekFlow(s,proj,m)||[];return <Modal title={`Wochenansicht · ${month.label}`} onClose={()=>setModal(null)} maxWidth={780}>
        <p className="lp-cf-modal-note">Wiederkehrende Beträge (MRR, Team, Fixkosten) werden zu je ¼ pro Woche verteilt. Zahlungen aus Deals, Projekten und Funding erscheinen in der jeweils geplanten Kalenderwoche (1–4).</p>
        <div className="lp-cf-modal-table-wrap">
          <table className="lp-cf-modal-table">
            <thead><tr>{["Woche","Einnahmen","Ausgaben","Netto","Cash (Ende)","Hinweise"].map(h=> <th key={h} style={{textAlign:h==="Hinweise"||h==="Woche"?"left":"right"}}>{h}</th>)}</tr></thead>
            <tbody>{weeks.map((w,i)=><tr key={i}>
              <td style={{textAlign:"left",fontWeight:700}}>Woche {w.w}</td>
              <td style={{textAlign:"right",color:C.g8,fontVariantNumeric:"tabular-nums"}}>{fE(w.in)}</td>
              <td style={{textAlign:"right",color:C.r8,fontVariantNumeric:"tabular-nums"}}>{fE(w.out)}</td>
              <td style={{textAlign:"right",color:w.net>=0?C.g8:C.r8,fontWeight:600,fontVariantNumeric:"tabular-nums"}}>{fE(w.net)}</td>
              <td style={{textAlign:"right",fontWeight:600,color:w.cash<50000?C.r8:C.t,fontVariantNumeric:"tabular-nums"}}>{fE(w.cash)}</td>
              <td style={{textAlign:"left",color:C.t2,fontSize:9,lineHeight:1.35}}>{(w.notes||[]).slice(0,3).join(" · ")||"—"}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </Modal>;})()}

      {modal?.type==="risk"&&(()=>{const r=s.risks.find(x=>x.id===modal.id);if(!r) return null;return <Modal title={r.n} onClose={()=>setModal(null)}><IR label="Name" value={r.n} onChange={v=>upd("risks",r.id,{n:v})}/><Sel label="Kategorie" value={r.cat} onChange={v=>upd("risks",r.id,{cat:v})} options={["Team","Markt","Produkt","Revenue","Legal","Tech","Kapazität","Finanzen","Sonstiges"]}/><IR label="Quelle" value={r.src} onChange={v=>upd("risks",r.id,{src:v})}/><IR label="Mitigation" value={r.fix} onChange={v=>upd("risks",r.id,{fix:v})}/></Modal>;})()}
    </div>
    </div>
    </div>
  );
}
