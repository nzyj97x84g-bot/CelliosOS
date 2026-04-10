"use client";

import { Fragment, useState, useMemo, useCallback, useEffect, useRef } from "react";

/* ── utils ── */
function gid(){return Math.random().toString(36).slice(2,9);}
function fmt(n){if(n==null)return "—";const a=Math.abs(n);if(a>=1e6)return (n<0?"-":"")+(a/1e6).toFixed(1).replace(".0","")+"M";if(a>=1e3)return (n<0?"-":"")+(a/1e3).toFixed(1).replace(".0","")+"k";return Math.round(n).toString();}
function fE(n){return fmt(n)+" €";}
const ML=["Jan","Feb","Mär","Apr","Mai","Jun","Jul","Aug","Sep","Okt","Nov","Dez"];
function mL(i,sy=2026,sm=0){return `${ML[(sm+i)%12]} ${sy+Math.floor((sm+i)/12)}`;}
function mS(i,sm=0){return ML[(sm+i)%12];}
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

/* ── initial data ── */
const INIT={
  name:"Mein Startup",cash:450000,pm:24,sy:2026,sm:0,mrr0:3500,orgG:5,churn:3,
  userRole:"Leitung",currentUser:"Max",
  wiMode:false,
  team:[
    {id:gid(),name:"Max",role:"CEO",cost:6000,cnt:1,hw:45,dept:"Mgmt",workdays:[1,1,1,1,1,0,0]},
    {id:gid(),name:"Lea",role:"CTO",cost:6000,cnt:1,hw:45,dept:"Tech",workdays:[1,1,1,1,1,0,0]},
    {id:gid(),name:"Jonas",role:"Sr. Dev",cost:7500,cnt:1,hw:40,dept:"Tech",workdays:[1,1,1,1,1,0,0]},
    {id:gid(),name:"Mia",role:"Designer",cost:5000,cnt:1,hw:40,dept:"Produkt",workdays:[1,1,1,1,1,0,0]},
    {id:gid(),name:"Noah",role:"Sales",cost:5500,cnt:1,hw:40,dept:"Sales",workdays:[1,1,1,1,1,0,0]},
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
    {id:gid(),name:"Anlage Alpha — Bau & Verkauf",status:"Aktiv",start:1,end:10,budget:45000,wi:false,baseline:null,changeLog:[],
     tasks:[
       {id:gid(),name:"Engineering & Design",s:1,e:3,owner:"CTO",h:200,status:"In Arbeit",proc:[{item:"CAD-Software",cost:2000,mo:1}]},
       {id:gid(),name:"Beschaffung Komponenten",s:3,e:5,owner:"CEO",h:40,status:"Geplant",proc:[{item:"Kernkomponenten",cost:18000,mo:3},{item:"Elektronik",cost:5000,mo:4}]},
       {id:gid(),name:"Montage & Test",s:5,e:7,owner:"Sr. Dev",h:160,status:"Geplant",proc:[{item:"Testequipment",cost:3000,mo:5}]},
       {id:gid(),name:"Abnahme & Auslieferung",s:7,e:9,owner:"CEO",h:60,status:"Geplant",proc:[]},
       {id:gid(),name:"Kundenschulung",s:9,e:10,owner:"Sales",h:30,status:"Geplant",proc:[]},
     ],
     milestones:[{name:"Design freeze",mo:3},{name:"Montage-Start",mo:5},{name:"FAT",mo:7},{name:"Auslieferung",mo:9}],
     revenue:[{l:"Anzahlung",amt:20000,mo:1},{l:"Zwischenzahlung",amt:30000,mo:5},{l:"Abnahme",amt:40000,mo:9}]},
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
  const projCost=(s.projects||[]).reduce((a,pr)=>a+(pr.tasks||[]).reduce((b,t)=>b+((t.proc||[]).reduce((c2,p2)=>c2+(p2.cost||0),0)),0),0);
  if(projCost>0)tips.push({p:"info",t:`Projekt-Einkauf: ${fE(projCost)}`,x:"Prüfe ob Projekt-Beschaffungskosten im Cash-Plan berücksichtigt sind."});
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
  const projects=s.projects||[];
  const totalProjHours=projects.reduce((a,pr)=>a+(pr.tasks||[]).reduce((b,t)=>b+(t.h||0),0),0);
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
  (s.projects||[]).forEach(pr=>(pr.tasks||[]).forEach(t=>addWindowHours(t.owner,t.h,t.s,t.e)));
  (s.deals||[]).forEach(d=>(d.work||[]).forEach(w=>addWindowHours(w.who,w.h,w.s,w.e)));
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
  const projH=projects.reduce((a,w)=>{const dur=Math.max(1,(w.e||0)-(w.s||0));return a+((w.h||0)*(inHorizon(w)/dur));},0);
  const planned=dealH+projH;
  const overtime=Math.max(0,planned-horizonAvail);
  const util=horizonAvail>0?Math.round((planned/horizonAvail)*100):0;
  const free=Math.max(0,Math.round(horizonAvail-planned));
  const monthlyLoad=Array.from({length:yearly},()=>0);
  [...deals,...projects].forEach(w=>{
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
const TABS=[{id:"dash",l:"Dashboard"},{id:"kpi",l:"KPIs"},{id:"cash",l:"Cashflow"},{id:"sales",l:"Sales"},{id:"cap",l:"Mitarbeitende"},{id:"proj",l:"Projekte"},{id:"fund",l:"Finanzierung"},{id:"risk",l:"Risiken"},{id:"ai",l:"AI Copilot"},{id:"survey",l:"Umfragen"},{id:"onedrive",l:"OneDrive"},{id:"set",l:"Settings"}];
const CAP_TABS=[{id:"people",l:"Mitarbeitende"},{id:"capacity",l:"Kapazität"},{id:"hours",l:"Arbeitszeiten"}];
const CASH_TABS=[{id:"plan",l:"Übersicht"},{id:"exp",l:"Ausgaben"},{id:"inc",l:"Einnahmen"},{id:"ledger",l:"Kontobewegungen"}];
const SALES_TABS=[{id:"pipeline",l:"Pipeline"},{id:"contacts",l:"Kontakte"},{id:"companies",l:"Unternehmen"},{id:"activities",l:"Aktivitäten"}];
const PROJECT_STREAMS=["Mechanik","Elektrik","Software","Integration","Inbetriebnahme","Einkauf","Management"];
function getProjectStreams(pr){
  const custom=(pr?.customStreams||[]).map(x=>`${x}`.trim()).filter(Boolean);
  return [...new Set([...PROJECT_STREAMS,...custom])];
}

export default function App(){
  const [s,setS]=useState(null);const [tab,setTab]=useState("dash");const [loading,setLd]=useState(true);const [modal,setModal]=useState(null);const [catOpen,setCatOpen]=useState(null);const [capTab,setCapTab]=useState("people");const [projTabs,setProjTabs]=useState({});const [deptOpen,setDeptOpen]=useState({});const [capMonth,setCapMonth]=useState(0);const [capWeek,setCapWeek]=useState(0);const [capDay,setCapDay]=useState(0);const [projEditVis,setProjEditVis]=useState({});const [projView,setProjView]=useState({});  const [projComplexity,setProjComplexity]=useState({});const [expertSim,setExpertSim]=useState({});
  const [cashSubTab,setCashSubTab]=useState("plan");
  const [salesSubTab,setSalesSubTab]=useState("pipeline");

  useEffect(()=>{(async()=>{try{const r=await window.storage.get("lp-v5");if(r?.value){const parsed=JSON.parse(r.value);if(!Array.isArray(parsed.companies))parsed.companies=JSON.parse(JSON.stringify(INIT.companies||[]));if(!Array.isArray(parsed.contacts))parsed.contacts=JSON.parse(JSON.stringify(INIT.contacts||[]));setS(parsed);}else setS(INIT);}catch(e){setS(INIT);}setLd(false);})();},[]);
  useEffect(()=>{if(!s||loading)return;const t=setTimeout(async()=>{try{await window.storage.set("lp-v5",JSON.stringify(s));}catch(e){}},500);return ()=>clearTimeout(t);},[s,loading]);
  const up=useCallback(fn=>{setS(prev=>{const n=JSON.parse(JSON.stringify(prev));fn(n);return n;});},[]);
  const add=(k,it)=>up(x=>{if(!Array.isArray(x[k]))x[k]=[];x[k].push({id:gid(),...it});});
  const rm=(k,id)=>up(x=>{if(Array.isArray(x[k]))x[k]=x[k].filter(v=>v.id!==id);});
  const upd=(k,id,ch)=>up(x=>{const i=(x[k]||[]).findIndex(v=>v.id===id);if(i>=0)Object.assign(x[k][i],ch);});

  const proj=useMemo(()=>s?compute(s):{months:[],rw:0,be:null},[s]);
  const ar=useMemo(()=>s?autoRisks(s,proj):[],[s,proj]);
  const ai=useMemo(()=>s?genAI(s,proj,ar):[],[s,proj,ar]);
  const allR=useMemo(()=>[...ar,...(s?.risks||[])] ,[ar,s?.risks]);
  const projectPortfolio=useMemo(()=>{
    if(!s) return {budget:0,proc:0,revenue:0,hours:0,active:0};
    return (s.projects||[]).reduce((acc,pr)=>{
      const st=projectStats(pr,s);
      acc.budget+=st.budget;
      acc.proc+=st.procCost;
      acc.revenue+=st.plannedRevenue;
      acc.hours+=st.totalHours;
      if(pr.status==="Aktiv") acc.active+=1;
      return acc;
    },{budget:0,proc:0,revenue:0,hours:0,active:0});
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
  const projOverview=useMemo(()=>s?projectPortfolioInsights(s):null,[s]);
  const hiringSignals=useMemo(()=>s?capacitySignals(s):{immediate:[],soon:[],ok:[]},[s]);
  const portfolioHotspots=useMemo(()=>s?portfolioConflicts(s):{owners:[],vendors:[],stations:[]},[s]);
  const ew=useMemo(()=>s?earlyWarningEngine(s,proj):[],[s,proj]);
  const weeklyCashData=useMemo(()=>weeklyCashSeries(s,proj),[s,proj]);
  const kpiRows=useMemo(()=>derivedKpis(s,proj,projOverview,ar),[s,proj,projOverview,ar]);
  const capPeopleSummary=useMemo(()=>{
    if(!s) return null;
    const team=s.team||[];
    const monthly=Math.round(team.reduce((a,t)=>a+(t.cost||0)*(t.cnt||1),0));
    const fte=team.reduce((a,t)=>a+(t.cnt||1),0);
    const hiresOn=(s.hires||[]).filter(h=>h.on).length;
    return {headcount:team.length,fte,monthly,hiresOn};
  },[s]);

  if(loading||!s) return <div style={{padding:20,color:C.t2}}>Lade...</div>;

  const nb=proj.months[0]?(proj.months[0].total-proj.months[0].totalIn+proj.months[0].fi):0;
  const rs=proj.rw>18?"ok":proj.rw>10?"warn":"danger";
  const catCosts={};s.costs.forEach(c=>{catCosts[c.cat]=(catCosts[c.cat]||0)+c.amt;});
  const totalFC=s.costs.reduce((a,c)=>a+c.amt,0);

  const saveSt=async(name)=>{const sv={id:gid(),name,date:new Date().toLocaleString("de-DE"),data:JSON.stringify(s)};up(x=>{x.saves.push(sv);});};
  const loadSt=(sv)=>{try{const d=JSON.parse(sv.data);setS(d);}catch(e){}};

  return (
    <div className="lp-app-shell">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600&display=swap');
        :root{
          --lp-bg:#FAFAF8;--lp-card:#FFFFFF;--lp-border:#E8E6E1;
          --lp-text:#1A1A18;--lp-text2:#6B6B66;--lp-text3:#A3A39E;
          --lp-accent:#2563EB;--lp-green:#16A34A;--lp-amber:#D97706;--lp-red:#DC2626;
        }
        @media (prefers-color-scheme: dark){
          :root{
            --lp-bg:#10100F;--lp-card:#1E1E1C;--lp-border:#3A3A36;
            --lp-text:#F6F6F2;--lp-text2:#C7C7C1;--lp-text3:#A3A39C;
            --lp-accent:#3B82F6;--lp-green:#22C55E;--lp-amber:#F59E0B;--lp-red:#EF4444;
          }
          .lp-member-row{background:#222320;border-color:#3a3d38}
          .lp-stat-chip{background:#262825;border-color:#3a3d38;color:#d2d3cd}
          .lp-dept-header{background:#252724;border-color:#40443f;color:#f1f2ed}
          .lp-dept-members{border-left-color:#4a4f48;background:linear-gradient(180deg,rgba(120,126,116,0.18),rgba(120,126,116,0.05))}
        }
        .lp-app-shell{font-family:'DM Sans',sans-serif;color:var(--lp-text);background:var(--lp-bg);min-height:100vh;padding:10px 14px;font-weight:400}
        .lp-app{max-width:1200px;margin:0 auto;font-size:12px;display:grid;gap:10px}
        .lp-top-shell{border:1px solid color-mix(in srgb, var(--lp-border) 88%, #fff);background:color-mix(in srgb, var(--lp-card) 96%, var(--lp-bg));border-radius:12px;padding:10px}
        .lp-header-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px}
        .lp-tab-shell{border-top:1px solid color-mix(in srgb, var(--lp-border) 70%, transparent);padding-top:8px}
        .lp-main-content{display:grid;gap:8px}
        .lp-tabbar{display:flex;gap:4px;overflow-x:auto;padding:4px;background:var(--lp-card);border:1px solid var(--lp-border);border-radius:10px}
        .lp-tab{font-size:10px;padding:6px 10px;border-radius:7px;border:0;background:transparent;color:var(--lp-text2);font-weight:500;cursor:pointer;white-space:nowrap}
        .lp-tab.active{background:var(--lp-accent);color:#fff}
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
        .lp-tab-view{display:grid;gap:8px}
        .lp-surface{border:1px solid color-mix(in srgb, var(--lp-border) 85%, #fff);background:color-mix(in srgb, var(--lp-card) 94%, var(--lp-bg));border-radius:10px;padding:8px}
        .lp-kpi-grid{display:grid;gap:8px;width:100%}
        .lp-kpi-grid--dash{grid-template-columns:repeat(4,minmax(0,1fr))}
        .lp-kpi-grid--tab{grid-template-columns:repeat(3,minmax(0,1fr))}
        @media (max-width:900px){
          .lp-kpi-grid--dash,.lp-kpi-grid--tab{grid-template-columns:repeat(2,minmax(0,1fr))}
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
        <div style={{display:"flex",alignItems:"baseline",gap:6}}><span style={{fontSize:18,fontWeight:500}}>Launchpad</span><span style={{fontSize:11,color:C.t3}}>{s.name}</span></div>
        <div style={{display:"flex",gap:4,alignItems:"center"}}>
          <Btn color={s.wiMode?"wi":undefined} onClick={()=>up(x=>{x.wiMode=!x.wiMode;})}>{s.wiMode?"✦ Was-wäre-wenn AN":"Was-wäre-wenn"}</Btn>
          <Btn small onClick={()=>{const n=window.prompt("Speicherstand-Name:");if(n)saveSt(n);}}>Speichern</Btn>
        </div>
      </div>
      {s.wiMode&&<div style={{background:"rgba(55,138,221,0.08)",borderRadius:8,padding:"6px 10px",fontSize:10,color:C.bl8,marginBottom:8}}>Was-wäre-wenn Modus aktiv — Planungs-Elemente (blau markiert) werden in Berechnungen einbezogen. Deaktiviere den Modus um nur bestätigte Daten zu sehen.</div>}

      {/* Tabs */}
      <div className="lp-tab-shell">
      <div className="lp-tabbar">
        {TABS.map(t=> <button key={t.id} type="button" onClick={()=>setTab(t.id)} className={`lp-tab${tab===t.id?" active":""}`}>{t.l}</button>)}
      </div>
      </div>
      </div>
      <div className="lp-main-content">
      {(tab==="survey"||tab==="onedrive")&&<div className="lp-soon">
        <Badge color="blue">Coming Soon</Badge>
        <div style={{fontSize:18,fontWeight:600}}>{tab==="survey"?"Umfragen":"OneDrive"} Integration</div>
        <div style={{fontSize:12,color:C.t2,maxWidth:480}}>Dieser Bereich wird als naechstes ausgebaut. Bald findest du hier eine voll integrierte, produktionsreife Ansicht im gleichen Dashboard-Stil.</div>
      </div>}


      {/* ══ DASHBOARD ══ */}
      {tab==="dash"&&<div className="lp-tab-view">
        <Card>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:10,flexWrap:"wrap"}}>
            <div>
              <div style={{fontSize:13,fontWeight:600,marginBottom:3}}>Executive Dashboard</div>
              <div style={{fontSize:11,color:C.t2}}>Zentraler Überblick über Liquidität, Runway, Portfolio-Leistung und Frühwarnsignale in Echtzeit.</div>
            </div>
            <div style={{display:"flex",gap:4,flexWrap:"wrap"}}>
              <Badge color="blue">Live-Status</Badge>
              <Badge color="teal">{s.name}</Badge>
            </div>
          </div>
        </Card>
        {ew.length>0&&<Card>
          <SH>Frühwarnsystem (laufend)</SH>
          {ew.slice(0,6).map(w=><div key={w.id} style={{display:"flex",justifyContent:"space-between",gap:8,padding:"4px 0",borderBottom:`0.5px solid ${C.b}`,fontSize:10}}>
            <div style={{display:"flex",gap:6,alignItems:"center",minWidth:0}}>
              <Badge color={w.sev==="high"?"red":w.sev==="med"?"amber":"blue"}>{w.sev==="high"?"High":w.sev==="med"?"Med":"Info"}</Badge>
              <span style={{fontWeight:600}}>{w.title}</span>
            </div>
            <span style={{color:C.t2,textAlign:"right"}}>{w.detail}</span>
          </div>)}
        </Card>}
        <div className="lp-surface">
        <SH>Finanz-Kernwerte</SH>
        <div style={{display:"grid",gridTemplateColumns:"repeat(5,minmax(0,1fr))",gap:6}}>
          <Num label="Cash" value={fE(s.cash)} sub={`Burn ${fE(nb)}/Mo.`} status={nb>s.cash/6?"danger":"ok"}/>
          <Num label="Runway" value={(proj.rw>=s.pm?s.pm+"+":proj.rw)+" Mo."} status={rs}/>
          <Num label="MRR" value={fE(s.mrr0)} sub={`+${s.orgG}%`}/>
          <Num label="Pipeline" value={fE(s.deals.reduce((a,d)=>a+d.val*(d.prob/100),0))} sub={s.deals.length+" Deals"}/>
          <Num label="Risiken" value={ar.filter(r=>r.sev*r.lik>=12).length+" krit."} status={ar.some(r=>r.sev*r.lik>=12)?"danger":"ok"}/>
        </div>
        </div>
        {projOverview&&<Card>
          <SH>Projektportfolio-Überblick</SH>
          <div style={{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:6}}>
            <Num label="Team-Auslastung (Portfolio)" value={`${projOverview.utilPct}%`} sub="geplante Projektstunden / Gesamtverfuegbarkeit" status={projOverview.utilPct>85?"danger":projOverview.utilPct>70?"warn":"ok"}/>
            <Num label="Projektkosten inkl. Reserve" value={fE(projOverview.totals.totalWithReserve)} sub={`Reserve ${fE(projOverview.totals.contingency)}`}/>
            <Num label="Projekt-Erlöse (Worst/Base/Best)" value={fE(projOverview.totals.revenue)} sub={`${fE(projOverview.totals.worst)} / ${fE(projOverview.totals.best)}`}/>
            <Num label="Finanzoptionen" value={projOverview.options[0]} sub={`Cash deckt ca. ${projOverview.cashCover} Monate inkl. Projekt-Opex`} status={projOverview.cashCover<8?"warn":"ok"}/>
          </div>
        </Card>}
        <div className="lp-surface">
          <SH>Cash-Entwicklung</SH>
          <CashChart data={weeklyCashData} height={228}/>
        </div>
        <div className="lp-surface">
        <SH>KPI-Übersicht</SH>
        <div className="lp-kpi-grid lp-kpi-grid--dash">
          {kpiRows.map(k=> <KpiTile key={k.id} k={k} showSource onClick={()=>setModal({type:"kpi",id:k.id})}/>)}
        </div>
        </div>
        <div className="lp-surface">
        <SH>Top-Empfehlungen</SH>
        {ai.slice(0,3).map((tip,i)=> <Card key={i} accent={tip.p==="high"?C.r8:tip.p==="med"?C.a8:tip.p==="ok"?C.g8:C.bl8}><div style={{display:"flex",gap:4,alignItems:"center",marginBottom:2}}><Badge color={tip.p==="high"?"red":tip.p==="med"?"amber":tip.p==="ok"?"green":"blue"}>{tip.t}</Badge></div><div style={{fontSize:11,color:C.t2}}>{tip.x}</div></Card>)}
        </div>
      </div>}

      {/* ══ KPIs ══ */}
      {tab==="kpi"&&<div className="lp-tab-view">
        <div className="lp-surface"><SH>KPIs</SH>
        <div style={{fontSize:10,color:C.t3,marginBottom:10,lineHeight:1.4}}>Berechnet aus Cashflow-Modell, Portfolio und Risiko-Engine (keine manuellen Importe).</div>
        {[...new Set(kpiRows.map(k=>k.cat))].map(cat=> <div key={cat}>
          <div className="lp-kpi-cat">{cat}</div>
          <div className="lp-kpi-grid lp-kpi-grid--tab">
            {kpiRows.filter(k=>k.cat===cat).map(k=> <KpiTile key={k.id} k={k} showSource onClick={()=>setModal({type:"kpi",id:k.id})}/>)}
          </div>
        </div>)}</div>
      </div>}

      {/* ══ CASHFLOW ══ */}
      {tab==="cash"&&<div className="lp-tab-view lp-cashflow">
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
          <SH>Monatsplanung</SH>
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
                <td style={{fontWeight:600,color:m.cash<50000?C.r8:C.t}}>{fE(m.cash)}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <p className="lp-cf-table-note">Hinweis: Team umfasst Personalkosten inkl. geplanter Hires ab Startmonat. Einkauf = projektbezogene Beschaffung im jeweiligen Monat.</p>
        </div>
        </>}

        {cashSubTab==="exp"&&<CashflowSoon which="exp"/>}
        {cashSubTab==="inc"&&<CashflowSoon which="inc"/>}
        {cashSubTab==="ledger"&&<CashflowSoon which="ledger"/>}
      </div>}

      {/* ══ SALES / CRM ══ */}
      {tab==="sales"&&<div className="lp-tab-view lp-crm">
        <div className="lp-cash-subtab-wrap">
          <div className="lp-tabbar">{SALES_TABS.map(t=> <button key={t.id} type="button" className={`lp-tab${salesSubTab===t.id?" active":""}`} onClick={()=>setSalesSubTab(t.id)}>{t.l}</button>)}</div>
        </div>

        {salesSubTab==="pipeline"&&<>
        <SH right={<div style={{display:"flex",gap:3,flexWrap:"wrap"}}>{s.wiMode&&<Btn color="wi" onClick={()=>add("deals",{name:"Plan-Deal",co:"",companyId:"",contactId:"",prob:30,val:10000,close:3,cycle:3,stage:"Lead",owner:memberKey(s.team[0])||"",channel:"Outbound",contact:"",nextStep:"",comp:"",risk:"",expMrr:0,pay:[],proc:[],work:[],notes:"",noteLog:[],wi:true})}>+ Plan-Deal</Btn>}<Btn color="primary" onClick={()=>add("deals",{name:"Neuer Deal",co:"",companyId:"",contactId:"",prob:30,val:10000,close:3,cycle:3,stage:"Lead",owner:memberKey(s.team[0])||"",channel:"Outbound",contact:"",nextStep:"",comp:"",risk:"",expMrr:0,pay:[],proc:[],work:[],notes:"",noteLog:[],wi:false})}>+ Deal</Btn></div>}>CRM & Vertrieb — Pipeline</SH>
        <p className="lp-crm-intro">Opportunities mit gewichteter Pipeline. Verknüpfen Sie Deals im Detail mit Unternehmen und Kontakten aus dem CRM — oder erfassen Sie sie unter den Reitern Kontakte / Unternehmen.</p>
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
        {(s.contacts||[]).length===0&&<div className="lp-surface" style={{fontSize:11,color:C.t3,padding:16}}>Noch keine Kontakte. „+ Kontakt“ legt einen Datensatz an.</div>}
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
        {(s.companies||[]).length===0&&<div className="lp-surface" style={{fontSize:11,color:C.t3,padding:16}}>Noch keine Unternehmen erfasst.</div>}
        </>}

        {salesSubTab==="activities"&&<CrmSoon/>}
      </div>}

      {/* ══ CAPACITY ══ */}
      {tab==="cap"&&<div className="lp-tab-view lp-cap">
        <div className="lp-cash-subtab-wrap">
          <div className="lp-tabbar">{CAP_TABS.map(t=> <button key={t.id} type="button" className={`lp-tab${capTab===t.id?" active":""}`} onClick={()=>setCapTab(t.id)}>{t.l}</button>)}</div>
        </div>
        {capTab==="people"&&<>
          <SH right={<Btn color="primary" onClick={()=>add("team",{name:"Neu",role:"Rolle",cost:5000,cnt:1,hw:40,dept:"Sonstiges",workdays:[1,1,1,1,1,0,0]})}>+ Person</Btn>}>Team &amp; Hiring</SH>
          <p className="lp-crm-intro">Stammdaten pro Person, gruppiert nach Abteilung. Kosten und Wochenstunden fließen in Cashflow und Kapazität; geplante Hires schalten Sie ein, sobald die Stelle wirksam werden soll.</p>
          {capPeopleSummary&&<div style={{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:8,marginBottom:10}}>
            <Num label="Personen" value={String(capPeopleSummary.headcount)} sub="im Team erfasst"/>
            <Num label="FTE (Σ)" value={String(capPeopleSummary.fte)} sub="Summe Anzahl"/>
            <Num label="Personalkosten" value={fE(capPeopleSummary.monthly)} sub="pro Monat (Plan)"/>
            <Num label="Aktive Hires" value={String(capPeopleSummary.hiresOn)} sub="im Cashflow aktiv"/>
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
            {deptSorted.length===0&&<div style={{fontSize:11,color:C.t3,padding:"8px 0"}}>Noch keine Teammitglieder — „+ Person“ anlegen.</div>}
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
          <SH right={<div style={{display:"flex",gap:3,flexWrap:"wrap"}}>{s.wiMode&&<Btn color="wi" onClick={()=>add("hires",{role:"Plan-Hire",cost:5000,mo:3,on:true,hw:40,dept:"Tech",rampUp:2,wi:true})}>+ Plan</Btn>}<Btn color="primary" onClick={()=>add("hires",{role:"Neue Stelle",cost:5000,mo:3,on:false,hw:40,dept:"Tech",rampUp:1})}>+ Hire</Btn></div>}>Geplante Hires</SH>
          <p className="lp-crm-intro" style={{marginTop:0}}>Zukünftige Rollen mit Startmonat. Nur eingeschaltete Stellen (&quot;an&quot;) erhöhen die Personalkosten im Modell.</p>
          {(s.hires||[]).length===0&&<div className="lp-surface" style={{fontSize:11,color:C.t3,padding:12}}>Keine geplanten Hires — optional über „+ Hire“ erfassen.</div>}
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
      </div>}

      {/* ══ PROJECTS ══ */}
      {tab==="proj"&&<div className="lp-tab-view lp-proj">
        <Card>
          <div style={{display:"flex",justifyContent:"space-between",gap:10,alignItems:"flex-start",flexWrap:"wrap"}}>
            <div>
              <div style={{fontSize:13,fontWeight:600,marginBottom:3}}>Projektsteuerung für komplexe Anlagen (HW + SW + Linie)</div>
              <p className="lp-crm-intro" style={{marginBottom:8}}>Alle Eingaben wirken automatisch systemweit: Einkauf in Cashflow, Stunden in Kapazität, Termin- und Abhängigkeitskonflikte in Risiken.</p>
              <div style={{display:"flex",gap:4,flexWrap:"wrap"}}>
                <Badge color="blue">Einkauf → Cashflow</Badge>
                <Badge color="teal">Stunden → Kapazität</Badge>
                <Badge color="amber">Abhängigkeiten → Risiko</Badge>
                <Badge color="purple">Meilensteine → Finanzierung</Badge>
              </div>
            </div>
            <div style={{display:"flex",gap:4,flexWrap:"wrap"}}>
              <Btn small onClick={()=>setTab("cash")}>Zum Cashflow</Btn>
              <Btn small onClick={()=>setTab("cap")}>Zur Kapazität</Btn>
              <Btn small onClick={()=>setTab("risk")}>Zu Risiken</Btn>
            </div>
          </div>
        </Card>
        <div className="lp-grid-4" style={{marginBottom:8}}>
          <Num label="Aktive Projekte" value={projectPortfolio.active.toString()} sub={`${(s.projects||[]).length} gesamt`}/>
          <Num label="Gesamtbudget" value={fE(projectPortfolio.budget)} sub={`Einkauf ${fE(projectPortfolio.proc)}`} status={projectPortfolio.proc>projectPortfolio.budget&&projectPortfolio.budget>0?"danger":"ok"}/>
          <Num label="Geplante Erlöse" value={fE(projectPortfolio.revenue)} sub={`Potenzial ${fE(projectPortfolio.revenue-projectPortfolio.proc)}`}/>
          <Num label="Engineering Stunden" value={`${fmt(projectPortfolio.hours)} h`} sub="Cross-funktional HW/SW"/>
        </div>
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
        <SH right={<div style={{display:"flex",gap:3,flexWrap:"wrap"}}>{s.userRole==="Leitung"&&<>{s.wiMode&&<Btn color="wi" onClick={()=>add("projects",{name:"Plan-Projekt",status:"Geplant",start:0,end:6,budget:0,wi:true,contingencyPct:12,targetMargin:22,revBestFactor:120,revWorstFactor:75,hardwareNre:0,softwareNre:0,opexMonthly:0,tasks:[],milestones:[],revenue:[]})}>+ Plan</Btn>}<Btn color="primary" onClick={()=>add("projects",{name:"Neues Projekt",status:"Geplant",start:0,end:6,budget:0,wi:false,contingencyPct:12,targetMargin:22,revBestFactor:120,revWorstFactor:75,hardwareNre:0,softwareNre:0,opexMonthly:0,tasks:[],milestones:[],revenue:[]})}>+ Projekt</Btn></>} {s.userRole!=="Leitung"&&<Badge color="amber">Read-only Rolle</Badge>}</div>}>Projektmanagement</SH>
        {sortedProjects.length===0&&<Card>
          <div style={{fontSize:11,color:C.t2,lineHeight:1.55}}>Noch keine Projekte erfasst. Legen Sie ein Vorhaben mit „+ Projekt“ an — Budget, Aufgaben und Einkauf wirken dann auf Cashflow, Kapazität und Risiken.</div>
        </Card>}
        {sortedProjects.map(pr=>{const st=projectStats(pr,s);const cx=projComplexity[pr.id]||"simple";const cr=projComplexityRank(cx);const isSimple=cx==="simple";const isAdvancedOrMore=cr>=2;const isExpert=cr>=3;const canEdit=s.userRole==="Leitung";const pv={compact:false,fin:isAdvancedOrMore,plan:true,readSetup:isAdvancedOrMore,readFinance:isAdvancedOrMore,readTasks:true,readGates:isAdvancedOrMore,readRev:isAdvancedOrMore,readExpert:isExpert,...(projView[pr.id]||{})};return <Card key={pr.id} wi={pr.wi}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:4,flexWrap:"wrap",gap:3}}>
            <div style={{display:"flex",gap:4,alignItems:"center"}}>{pr.wi&&<Badge color="blue">Plan</Badge>}<span style={{fontWeight:500,fontSize:12}}>{pr.name}</span><Badge color={pr.status==="Aktiv"?"green":pr.status==="Done"?"teal":"amber"}>{pr.status}</Badge></div>
            <div style={{display:"flex",gap:3,flexWrap:"wrap",alignItems:"center"}}>
              <Btn small onClick={()=>setProjView(v=>({...v,[pr.id]:{...(v[pr.id]||{}),compact:!pv.compact}}))} title="Minimalansicht">{pv.compact?"▸":"▾"}</Btn>
              <span style={{fontSize:9,color:C.t3}}>Minimal</span>
              {!isSimple&&<><Btn small onClick={()=>setProjView(v=>({...v,[pr.id]:{...(v[pr.id]||{}),fin:!pv.fin}}))} title="Finanzen & Fortschritt">{pv.fin?"▾":"▸"}</Btn>
              <span style={{fontSize:9,color:C.t3}}>Finanzen</span></>}
              <Btn small onClick={()=>setProjView(v=>({...v,[pr.id]:{...(v[pr.id]||{}),plan:!pv.plan}}))} title="Ablaufplan">{pv.plan?"▾":"▸"}</Btn>
              <span style={{fontSize:9,color:C.t3}}>Ablaufplan</span>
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
          <div style={{fontSize:10,color:C.t2,marginBottom:4,display:"flex",gap:6,alignItems:"center",flexWrap:"wrap"}}>
            <span>{mL(pr.start,s.sy,s.sm)} — {mL(pr.end,s.sy,s.sm)}</span>
            <Badge color={st.riskLevel==="high"?"red":st.riskLevel==="med"?"amber":"green"}>{st.riskLevel==="high"?"Critical Path Risk":st.riskLevel==="med"?"Attention":"On Track"}</Badge>
            <Badge color="blue">Fortschritt {st.progress}%</Badge>
          </div>
          {!pv.compact&&<div style={{marginBottom:8}}><Bar value={Math.min(100,Math.max(0,st.progress))} max={100} h={5} track="soft" color={st.progress>=100?C.g8:st.progress>=50?C.bl8:C.a8}/></div>}
          {!pv.compact&&!isSimple&&pv.fin&&<div className="lp-section">
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8,paddingBottom:6,borderBottom:`1px solid ${C.b}`}}>
              <div style={{fontSize:10,fontWeight:700,letterSpacing:".02em",textTransform:"uppercase",color:C.t2}}>Finanzen & Fortschritt</div>
              <div style={{display:"flex",gap:4,alignItems:"center"}}><div style={{fontSize:9,color:C.t3}}>Live aus Aufgaben, Einkauf und Erlösen aggregiert</div><Btn small onClick={()=>setProjView(v=>({...v,[pr.id]:{...(v[pr.id]||{}),fin:!pv.fin}}))}>▴</Btn></div>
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
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8,paddingBottom:6,borderBottom:`1px solid ${C.b}`}}>
              <div style={{fontSize:10,fontWeight:700,letterSpacing:".02em",textTransform:"uppercase",color:C.t2}}>Expertensteuerung</div>
              <Badge color="purple">Nur Experte</Badge>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:6}}>
              <Num label="Kritische Dep-Kette" value={`${st.dependencyIssues.length}`} sub={st.dependencyIssues[0]||"keine"} status={st.dependencyIssues.length?"danger":"ok"}/>
              <Num label="Kapazitätsdruck" value={`${st.capacityWarnings.length}`} sub={st.capacityWarnings.join(", ")||"ausgeglichen"} status={st.capacityWarnings.length?"warn":"ok"}/>
              <Num label="Kosten zu Erlös" value={st.plannedRevenue>0?`${Math.round((st.procCost/st.plannedRevenue)*100)}%`:"—"} sub={`Proc ${fE(st.procCost)} / Rev ${fE(st.plannedRevenue)}`}/>
              <Num label="Gate-Reife" value={`${(pr.milestones||[]).length?Math.round((pr.milestones||[]).reduce((a,m)=>a+gateProgress(m,pr.tasks,pr.milestones),0)/Math.max(1,(pr.milestones||[]).length)):100}%`} sub={`${(pr.milestones||[]).length} Gates`} />
            </div>
          </div>}
          {!pv.compact&&pv.plan&&<div className="lp-section">
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8,paddingBottom:6,borderBottom:`1px solid ${C.b}`}}>
              <div style={{fontSize:10,fontWeight:700,letterSpacing:".02em",textTransform:"uppercase",color:C.t2}}>Ablaufplan (Gantt nach Stream)</div>
              <div style={{display:"flex",gap:4,alignItems:"center"}}><div style={{fontSize:9,color:C.t3}}>Phasen, Streams und Gates im Zeitverlauf</div><Btn small onClick={()=>setProjView(v=>({...v,[pr.id]:{...(v[pr.id]||{}),plan:!pv.plan}}))}>▴</Btn></div>
            </div>
            <div className="lp-cash-subtab-wrap">
              <div className="lp-tabbar" role="tablist" aria-label={`Ansicht ${pr.name}`}>
                {[{id:"read",l:"Ansicht"},{id:"timeline",l:"Timeline"},{id:"tasks",l:"Aufgabenplan"}].map(sub=>
                  <button key={sub.id} type="button" role="tab" aria-selected={(projTabs[pr.id]||"read")===sub.id} className={`lp-tab${(projTabs[pr.id]||"read")===sub.id?" active":""}`} onClick={()=>setProjTabs(p=>({...p,[pr.id]:sub.id}))}>{sub.l}</button>)}
              </div>
            </div>
            {(projTabs[pr.id]||"read")==="read"&&<div style={{display:"grid",gap:8}}>
              <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}>
                {!isSimple&&<div style={{display:"flex",gap:3,alignItems:"center"}}><Btn small onClick={()=>setProjView(v=>({...v,[pr.id]:{...(v[pr.id]||{}),readSetup:!pv.readSetup}}))}>{pv.readSetup?"▾":"▸"}</Btn><span style={{fontSize:9,color:C.t3}}>Projekt-Setup</span></div>}
                {!isSimple&&<div style={{display:"flex",gap:3,alignItems:"center"}}><Btn small onClick={()=>setProjView(v=>({...v,[pr.id]:{...(v[pr.id]||{}),readFinance:!pv.readFinance}}))}>{pv.readFinance?"▾":"▸"}</Btn><span style={{fontSize:9,color:C.t3}}>Finanz/Szenario</span></div>}
                <div style={{display:"flex",gap:3,alignItems:"center"}}><Btn small onClick={()=>setProjView(v=>({...v,[pr.id]:{...(v[pr.id]||{}),readTasks:!pv.readTasks}}))}>{pv.readTasks?"▾":"▸"}</Btn><span style={{fontSize:9,color:C.t3}}>Aufgaben</span></div>
                {!isSimple&&<div style={{display:"flex",gap:3,alignItems:"center"}}><Btn small onClick={()=>setProjView(v=>({...v,[pr.id]:{...(v[pr.id]||{}),readGates:!pv.readGates}}))}>{pv.readGates?"▾":"▸"}</Btn><span style={{fontSize:9,color:C.t3}}>Gates</span></div>}
                {!isSimple&&<div style={{display:"flex",gap:3,alignItems:"center"}}><Btn small onClick={()=>setProjView(v=>({...v,[pr.id]:{...(v[pr.id]||{}),readRev:!pv.readRev}}))}>{pv.readRev?"▾":"▸"}</Btn><span style={{fontSize:9,color:C.t3}}>Einnahmen</span></div>}
                {isExpert&&<div style={{display:"flex",gap:3,alignItems:"center"}}><Btn small onClick={()=>setProjView(v=>({...v,[pr.id]:{...(v[pr.id]||{}),readExpert:!pv.readExpert}}))}>{pv.readExpert?"▾":"▸"}</Btn><span style={{fontSize:9,color:C.t3}}>Expert-Analyse</span></div>}
              </div>
              {pv.readSetup&&!isSimple&&<div className="lp-surface">
                <div style={{fontSize:10,fontWeight:600,color:C.t2,marginBottom:5}}>Projekt-Setup (Read-only)</div>
                <div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:6,fontSize:10}}>
                  <div><strong>Name:</strong> {pr.name}</div>
                  <div><strong>Status:</strong> {pr.status}</div>
                  <div><strong>Zeitraum:</strong> {mL(pr.start,s.sy,s.sm)} — {mL(pr.end,s.sy,s.sm)}</div>
                  <div><strong>Streams:</strong> {getProjectStreams(pr).join(", ")||"—"}</div>
                  <div><strong>Tasks:</strong> {(pr.tasks||[]).length}</div>
                  <div><strong>Abhängigkeiten:</strong> {(pr.tasks||[]).reduce((a,t)=>a+((t.deps||[]).length||0),0)}</div>
                </div>
              </div>}
              {pv.readFinance&&!isSimple&&<div className="lp-surface">
                <div style={{fontSize:10,fontWeight:600,color:C.t2,marginBottom:5}}>Finanz- und Szenarioplanung (Read-only)</div>
                <div style={{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:5}}>
                  <Num label="Budget" value={fE(pr.budget||0)} sub={`Reserve ${pr.contingencyPct??12}%`}/>
                  <Num label="NRE HW/SW" value={fE((pr.hardwareNre||0)+(pr.softwareNre||0))} sub={`${fE(pr.hardwareNre||0)} / ${fE(pr.softwareNre||0)}`}/>
                  <Num label="Revenue Best/Worst" value={fE(st.revBase)} sub={`${fE(st.revBest)} / ${fE(st.revWorst)}`}/>
                  <Num label="Opex & Marge" value={fE(pr.opexMonthly||0)} sub={`Ziel ${pr.targetMargin??22}%`}/>
                </div>
              </div>}
              {pv.readTasks&&<div className="lp-surface">
                <div style={{fontSize:10,fontWeight:600,color:C.t2,marginBottom:5}}>Aufgaben inkl. 5 Ebenen (Read-only)</div>
                <div style={{fontSize:9,color:C.t3,marginBottom:6}}>Meine To-dos: {taskPlanSort(pr.tasks||[]).filter(t=>(t.owner||"")===(s.currentUser||"")).length} Aufgaben für {s.currentUser||"—"}</div>
                {taskPlanSort(pr.tasks||[]).length===0&&<div style={{fontSize:10,color:C.t3,marginBottom:8}}>Keine Aufgaben erfasst — über „Bearbeiten“ im Projekt-Modal anlegen.</div>}
                {taskPlanSort(pr.tasks||[]).map((t,ti)=>{const tn=taskObj(t);return <div key={ti} style={{border:`1px solid ${C.b}`,borderRadius:8,padding:6,marginBottom:6}}>
                  <div style={{display:"flex",gap:4,flexWrap:"wrap",alignItems:"center",fontSize:10,marginBottom:4}}>
                    <span style={{fontWeight:600}}>{tn.name}</span>
                    <Badge color={(tn.gateMode||"required")==="optional"?"blue":"purple"}>{(tn.gateMode||"required")==="optional"?"Optional":"Notwendig"}</Badge>
                    <span style={{color:C.t3}}>{tn.owner||"—"}</span>
                    <span style={{color:C.t3}}>{mL(tn.s||0,s.sy,s.sm)} W{clampW(tn.sWeek)} — {mL(tn.e||0,s.sy,s.sm)} W{clampW(tn.eWeek)}</span>
                    <span style={{color:C.t3}}>{(tn.deps||[]).length>0?`${(tn.deps||[]).length} Abh.`:`Prio P${tn.priority??3}`}</span>
                  </div>
                  <WorkTreeReadOnly nodes={tn.subtasks||[]} maxDepth={5}/>
                </div>;})}
              </div>}
              {pv.readGates&&<div className="lp-surface">
                <div style={{fontSize:10,fontWeight:600,color:C.t2,marginBottom:5}}>Gates & Checklisten (Read-only)</div>
                {!(pr.milestones||[]).length&&<div style={{fontSize:10,color:C.t3,marginBottom:8}}>Keine Gates definiert.</div>}
                {(pr.milestones||[]).map((m0,mi)=>{const m=gateObj(m0,pr.start);const checks=gateChecklistForProject(m,pr.tasks,pr.milestones);return <div key={mi} style={{border:`1px solid ${C.b}`,borderRadius:8,padding:6,marginBottom:6}}>
                  <div style={{display:"flex",gap:4,alignItems:"center",marginBottom:4}}>
                    <span style={{fontWeight:600,fontSize:10}}>{m.name}</span>
                    <span style={{fontSize:10,color:C.t3}}>{mL(m.mo,s.sy,s.sm)} W{m.week}</span>
                    <Badge color={gateProgress(m,pr.tasks,pr.milestones)===100?"green":"amber"}>{gateProgress(m,pr.tasks,pr.milestones)}%</Badge>
                  </div>
                  {checks.map((c,ci)=><div key={ci} style={{marginBottom:4,paddingLeft:4}}>
                    <div style={{display:"flex",gap:4,alignItems:"center",fontSize:9,flexWrap:"wrap"}}>
                      <Badge color={c.done?"green":"amber"}>{c.done?"Done":"Offen"}</Badge>
                      <span style={{fontWeight:500}}>{c.text}</span>
                      <span style={{color:C.t3}}>{c.owner||"—"}</span>
                      <span style={{color:C.t3}}>{mL(c.s||0,s.sy,s.sm)} W{clampW(c.sWeek)} — {mL(c.e||0,s.sy,s.sm)} W{clampW(c.eWeek)}</span>
                      <Badge color={c.required===false?"blue":"purple"}>{c.required===false?"Optional":"Notwendig"}</Badge>
                    </div>
                    <WorkTreeReadOnly nodes={c.subtasks||[]} maxDepth={5}/>
                  </div>)}
                </div>;})}
              </div>}
              {pv.readRev&&<div className="lp-surface">
                <div style={{fontSize:10,fontWeight:600,color:C.t2,marginBottom:5}}>Projekt-Einnahmen (Read-only)</div>
                {(pr.revenue||[]).length===0&&<div style={{fontSize:10,color:C.t3}}>—</div>}
                {(pr.revenue||[]).map((r,ri)=><div key={ri} style={{display:"flex",justifyContent:"space-between",padding:"3px 0",borderBottom:`0.5px solid ${C.b}`,fontSize:10}}>
                  <span>{r.l}</span><span>{fE(r.amt)} · {mL(r.mo,s.sy,s.sm)} W{clampW(r.week)}</span>
                </div>)}
              </div>}
              {pv.readExpert&&isExpert&&<div className="lp-surface">
                <div style={{fontSize:10,fontWeight:600,color:C.t2,marginBottom:5}}>Expert-Analyse (Read-only)</div>
                <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8}}>
                  <div style={{fontSize:10}}>
                    <div style={{fontWeight:600,marginBottom:3}}>Top Abhängigkeitsrisiken</div>
                    {(st.dependencyIssues||[]).slice(0,4).map((d,i)=><div key={i} style={{padding:"3px 0",borderBottom:`0.5px solid ${C.b}`,color:C.t2}}>{d}</div>)}
                    {(!st.dependencyIssues||st.dependencyIssues.length===0)&&<div style={{color:C.t3}}>Keine kritischen Ketten erkannt.</div>}
                  </div>
                  <div style={{fontSize:10}}>
                    <div style={{fontWeight:600,marginBottom:3}}>Kapazitäts-Hotspots</div>
                    {(st.capacityWarnings||[]).slice(0,4).map((d,i)=><div key={i} style={{padding:"3px 0",borderBottom:`0.5px solid ${C.b}`,color:C.t2}}>{d}</div>)}
                    {(!st.capacityWarnings||st.capacityWarnings.length===0)&&<div style={{color:C.t3}}>Keine Hotspots erkannt.</div>}
                  </div>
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
            {(pr.tasks||[]).length===0&&<div style={{fontSize:10,color:C.t3,marginBottom:8}}>Noch keine Aufgaben — Streams erscheinen nach Anlage im Projekt-Modal.</div>}
            {!isSimple&&pr.milestones?.length>0&&<div>
              <div style={{fontSize:10,fontWeight:600,color:C.t2,marginBottom:4}}>Gate-Timeline</div>
              <div className="lp-ms-rail">
                {pr.milestones.map((m0,mi)=>{const m=gateObj(m0,pr.start);const total=Math.max(1,(pr.end||0)-(pr.start||0));const l=((m.mo-pr.start)/total*100);return <div key={`m-pill-${mi}`} className="lp-ms-item" style={{left:Math.max(2,Math.min(98,l))+"%"}} title={`${m.name} (${mL(m.mo,s.sy,s.sm)} W${m.week}) · ${gateProgress(m,pr.tasks,pr.milestones)}%`}>{m.name} · {mL(m.mo,s.sy,s.sm)} W{m.week} · {gateProgress(m,pr.tasks,pr.milestones)}%</div>;})}
              </div>
            </div>}
            </>}
            {(projTabs[pr.id]||"read")==="tasks"&&<div style={{overflowX:"auto"}}>
              <div style={{fontSize:10,fontWeight:600,color:C.t2,marginBottom:6}}>Gantt nach Verantwortlichen</div>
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
          {st.dependencyIssues.length>0&&<div style={{fontSize:10,color:C.r8,marginBottom:4}}>Abhängigkeitskonflikte: {st.dependencyIssues.slice(0,2).join(" · ")}{st.dependencyIssues.length>2?" …":""}</div>}
          {st.capacityWarnings.length>0&&<div style={{fontSize:10,color:C.a8,marginBottom:4}}>Kapazitätswarnung: {st.capacityWarnings.join(", ")}</div>}
          {!isSimple&&pr.milestones?.length>0&&<div style={{fontSize:10,color:C.t2}}><strong style={{fontWeight:500,color:C.t}}>Gates:</strong> {pr.milestones.map(m0=>{const m=gateObj(m0,pr.start);return `${m.name} (${mL(m.mo,s.sy,s.sm)} W${m.week} · ${gateProgress(m,pr.tasks,pr.milestones)}%)`;}).join(" → ")}</div>}
          {!isSimple&&pr.revenue?.length>0&&<div style={{fontSize:10,color:C.g8}}><strong style={{fontWeight:500}}>Einnahmen:</strong> {pr.revenue.map(r=>`${r.l}: ${fE(r.amt)} (${mL(r.mo,s.sy,s.sm)})`).join(" → ")}</div>}
          <div style={{fontSize:10,color:C.t3}}>Einkauf: {fE(pr.tasks?.reduce((a,t)=>a+(t.proc?.reduce((b,p)=>b+p.cost,0)||0),0)||0)} · Stunden: {pr.tasks?.reduce((a,t)=>a+t.h,0)||0}h</div>
        </Card>;})}
      </div>}

      {/* ══ FUNDING ══ */}
      {tab==="fund"&&<div className="lp-tab-view">
        <Card>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:10,flexWrap:"wrap"}}>
            <div>
              <div style={{fontSize:13,fontWeight:600,marginBottom:3}}>Finanzierung & Dilution-Planung</div>
              <div style={{fontSize:11,color:C.t2}}>Plane Runden, Wahrscheinlichkeiten und Verwässerung mit klarer Sicht auf Bewertung und Gründeranteile.</div>
            </div>
            <Btn color="primary" onClick={()=>add("rounds",{name:"Neue Runde",amt:5e5,mo:8,prob:40,dil:15,status:"Plan",lead:"",metrics:""})}>+ Runde</Btn>
          </div>
        </Card>
        <div className="lp-grid-4">
          {(()=>{const total=s.rounds.reduce((a,r)=>a+(r.amt||0),0);const expected=s.rounds.reduce((a,r)=>a+((r.amt||0)*((r.prob||0)/100)),0);const avgDil=s.rounds.length?Math.round(s.rounds.reduce((a,r)=>a+(r.dil||0),0)/s.rounds.length):0;const done=s.rounds.filter(r=>r.status==="Done").length;return <>
            <Num label="Geplantes Volumen" value={fE(total)} sub={`${s.rounds.length} Runden`} />
            <Num label="Expected Funding" value={fE(expected)} sub="Wahrscheinlichkeitsgewichtet" />
            <Num label="Ø Dilution" value={`${avgDil}%`} sub="über alle Runden" status={avgDil>18?"warn":"ok"} />
            <Num label="Abgeschlossen" value={`${done}`} sub="Status Done" status={done>0?"ok":"warn"} />
          </>;})()}
        </div>
        <div className="lp-surface">
          <SH>Runden-Plan</SH>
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
      </div>}

      {/* ══ RISKS ══ */}
      {tab==="risk"&&<div className="lp-tab-view">
        <Card>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:10,flexWrap:"wrap"}}>
            <div>
              <div style={{fontSize:13,fontWeight:600,marginBottom:3}}>Risikomanagement & Maßnahmen</div>
              <div style={{fontSize:11,color:C.t2}}>Bewerte operative und finanzielle Risiken anhand Impact/Likelihood und priorisiere konkrete Gegenmaßnahmen.</div>
            </div>
            <Btn color="primary" onClick={()=>add("risks",{n:"Neu",sev:2,lik:2,cat:"Sonstiges",src:"",fix:""})}>+ Risiko</Btn>
          </div>
        </Card>
        <div className="lp-grid-4">
          {(()=>{const all=[...ar,...(s.risks||[])];const high=all.filter(r=>(r.sev||0)*(r.lik||0)>=12).length;const med=all.filter(r=>{const sc=(r.sev||0)*(r.lik||0);return sc>=6&&sc<12;}).length;const autoCnt=ar.length;const manCnt=(s.risks||[]).length;return <>
            <Num label="Gesamtrisiken" value={`${all.length}`} sub={`${autoCnt} Auto · ${manCnt} Manuell`} />
            <Num label="Kritisch" value={`${high}`} sub="Score ≥ 12" status={high>0?"danger":"ok"} />
            <Num label="Mittel" value={`${med}`} sub="Score 6-11" status={med>0?"warn":"ok"} />
            <Num label="Top-Exposure" value={`${all.reduce((a,r)=>Math.max(a,(r.sev||0)*(r.lik||0)),0)}`} sub="Maximaler Score" />
          </>;})()}
        </div>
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
          {ar.length===0&&<div style={{fontSize:10,color:C.t3}}>Keine automatisch erkannten Risiken.</div>}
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
          {(s.risks||[]).length===0&&<div style={{fontSize:10,color:C.t3}}>Noch keine manuellen Risiken erfasst.</div>}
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
      </div>}

      {/* ══ AI COPILOT ══ */}
      {tab==="ai"&&<div className="lp-tab-view">
        <SH>AI Copilot — Analyse & Empfehlungen</SH>
        {ai.map((tip,i)=> <Card key={i} accent={tip.p==="high"?C.r8:tip.p==="med"?C.a8:tip.p==="ok"?C.g8:C.bl8}><div style={{display:"flex",gap:3,marginBottom:2}}><Badge color={tip.p==="high"?"red":tip.p==="med"?"amber":tip.p==="ok"?"green":"blue"}>{tip.p==="high"?"Dringend":tip.p==="med"?"Wichtig":tip.p==="ok"?"Positiv":"Info"}</Badge><span style={{fontWeight:500,fontSize:11}}>{tip.t}</span></div><div style={{fontSize:11,color:C.t2,lineHeight:1.6}}>{tip.x}</div></Card>)}
      </div>}

      {/* ══ SETTINGS ══ */}
      {tab==="set"&&<div className="lp-tab-view">
        <div className="lp-surface"><SH>Einstellungen</SH>
        <IR label="Firmenname" value={s.name} onChange={v=>up(x=>{x.name=v;})}/>
        <Sel label="Rolle" value={s.userRole||"Leitung"} onChange={v=>up(x=>{x.userRole=v;})} options={["Leitung","Mitarbeitend"]}/>
        <Sel label="Aktueller User" value={s.currentUser||memberKey(s.team?.[0]||{})} onChange={v=>up(x=>{x.currentUser=v;})} options={[...new Set((s.team||[]).map(t=>memberKey(t)).filter(Boolean))]}/>
        <SR label="Planungshorizont" value={s.pm} min={6} max={48} step={1} onChange={v=>up(x=>{x.pm=v;})} suffix=" Mo."/>
        <SR label="Startjahr" value={s.sy} min={2024} max={2030} step={1} onChange={v=>up(x=>{x.sy=v;})}/>
        <SR label="Startmonat" value={s.sm} min={0} max={11} step={1} onChange={v=>up(x=>{x.sm=v;})} format={v=>ML[v]}/>
        <SR label="MRR" value={s.mrr0} min={0} max={1e5} step={500} onChange={v=>up(x=>{x.mrr0=v;})} format={fmt} suffix=" €"/>
        <SR label="Startkapital" value={s.cash} min={1e4} max={5e6} step={1e4} onChange={v=>up(x=>{x.cash=v;})} format={fmt} suffix=" €"/>
        <SR label="Org. Wachstum" value={s.orgG} min={0} max={25} step={0.5} onChange={v=>up(x=>{x.orgG=v;})} suffix="%"/>
        <SR label="Churn" value={s.churn} min={0} max={15} step={0.5} onChange={v=>up(x=>{x.churn=v;})} suffix="%"/>
        <IR label="Warnung ab # Projekten" value={s.overloadWarnProjects??3} type="number" onChange={v=>up(x=>{x.overloadWarnProjects=Math.max(1,v||1);if((x.overloadDangerProjects??4)<=x.overloadWarnProjects)x.overloadDangerProjects=x.overloadWarnProjects+1;})}/>
        <IR label="Kritisch ab # Projekten" value={s.overloadDangerProjects??4} type="number" onChange={v=>up(x=>{x.overloadDangerProjects=Math.max((x.overloadWarnProjects??3)+1,v||((x.overloadWarnProjects??3)+1));})}/>
        {s.saves?.length>0&&<div><SH>Gespeicherte Stände</SH>{s.saves.map(sv=> <div key={sv.id} style={{display:"flex",justifyContent:"space-between",padding:"3px 0",borderBottom:`0.5px solid ${C.b}`,fontSize:11,alignItems:"center",gap:6}}><span style={{fontWeight:500,flex:1}}>{sv.name}</span><span style={{color:C.t3}}>{sv.date}</span><Btn small onClick={()=>loadSt(sv)}>Laden</Btn><Btn small color="danger" onClick={()=>up(x=>{x.saves=(x.saves||[]).filter(v=>v.id!==sv.id);})}>×</Btn></div>)}</div>}
        <SH>Daten</SH>
        <Btn color="danger" onClick={async()=>{if(window.confirm("Reset?")){setS(INIT);try{await window.storage.set("lp-v5",JSON.stringify(INIT));}catch(e){}}}}>Alles zurücksetzen</Btn></div>
      </div>}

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
          const vis={tasks:true,gates:true,revenue:true,...(projEditVis[pr.id]||{})};
          return <>
        <div className="lp-modal-stack">
          <div style={{display:"flex",gap:6,flexWrap:"wrap",padding:"2px 2px 0"}}>
            <span className="lp-stat-chip">Setup</span>
            <span className="lp-stat-chip">Finanzen</span>
            <span className="lp-stat-chip">Aufgaben</span>
            <span className="lp-stat-chip">Gates</span>
            <span className="lp-stat-chip">Einnahmen</span>
          </div>
          <div style={{display:"flex",gap:6,flexWrap:"wrap",padding:"0 2px"}}>
            <div style={{display:"flex",alignItems:"center",gap:4}}>
              <span style={{fontSize:9,color:C.t3}}>Komplexität:</span>
              <select value={cx} onChange={e=>setProjComplexity(v=>({...v,[pr.id]:e.target.value}))} style={{padding:"2px 6px",fontSize:9,borderRadius:6,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}>
                <option value="simple">Einfach</option>
                <option value="advanced">Erweitert</option>
                <option value="expert">Experte</option>
              </select>
            </div>
            <Btn small color={vis.tasks?"primary":undefined} onClick={()=>setProjEditVis(v=>({...v,[pr.id]:{...(v[pr.id]||{}),tasks:!vis.tasks}}))}>{vis.tasks?"Aufgabenplanung ausblenden":"Aufgabenplanung einblenden"}</Btn>
            {!isSimple&&<Btn small color={vis.gates?"primary":undefined} onClick={()=>setProjEditVis(v=>({...v,[pr.id]:{...(v[pr.id]||{}),gates:!vis.gates}}))}>{vis.gates?"Gates ausblenden":"Gates einblenden"}</Btn>}
            {!isSimple&&<Btn small color={vis.revenue?"primary":undefined} onClick={()=>setProjEditVis(v=>({...v,[pr.id]:{...(v[pr.id]||{}),revenue:!vis.revenue}}))}>{vis.revenue?"Einnahmen ausblenden":"Einnahmen einblenden"}</Btn>}
          </div>
          {!isSimple&&<div className="lp-modal-block">
            <div className="lp-modal-title">Projekt-Setup</div>
            <div className="lp-edit-grid">
              <div><IR label="Name" value={pr.name} onChange={v=>upd("projects",pr.id,{name:v})}/></div>
              <div><Sel label="Status" value={pr.status} onChange={v=>upd("projects",pr.id,{status:v})} options={["Geplant","Aktiv","Pausiert","Done"]}/></div>
            </div>
            <IR label="Budget" value={pr.budget||0} type="number" onChange={v=>upd("projects",pr.id,{budget:v})}/>
            <SR label="Start" value={pr.start} min={0} max={s.pm-1} step={1} onChange={v=>upd("projects",pr.id,{start:v})} format={v=>mL(v,s.sy,s.sm)}/>
            <SR label="Ende" value={pr.end} min={0} max={s.pm-1} step={1} onChange={v=>upd("projects",pr.id,{end:v})} format={v=>mL(v,s.sy,s.sm)}/>
            <IR label="Eigene Streams" value={(pr.customStreams||[]).join(", ")} onChange={v=>upd("projects",pr.id,{customStreams:v.split(",").map(x=>x.trim()).filter(Boolean)})} ph="z.B. Systemintegration, QS, Commissioning"/>
            <div className="lp-subtle-help" style={{marginTop:4}}>Hinweis: Einkaufsposten wirken auf Cashflow, Stunden auf Kapazität und Abhängigkeiten auf Risiko/Termin.</div>
          </div>}

          {!isSimple&&<div className="lp-modal-block">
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

          {vis.tasks&&<div className="lp-modal-block">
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

          {vis.gates&&!isSimple&&<div className="lp-modal-block">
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

          {vis.revenue&&!isSimple&&<div className="lp-modal-block">
        <div className="lp-modal-title">Projekt-Einnahmen</div>
        {(pr.revenue||[]).map((r,ri)=> <div key={ri} style={{display:"flex",gap:3,marginBottom:2,fontSize:10,alignItems:"center"}}>
          <input value={r.l} onChange={e=>{const rs=[...pr.revenue];rs[ri]={...rs[ri],l:e.target.value};upd("projects",pr.id,{revenue:rs});}} style={{flex:1,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
          <input type="number" value={r.amt} onChange={e=>{const rs=[...pr.revenue];rs[ri]={...rs[ri],amt:+e.target.value};upd("projects",pr.id,{revenue:rs});}} style={{width:60,padding:"2px 4px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
          <span style={{color:C.t3}}>Mo:</span><input type="number" value={r.mo} min={0} onChange={e=>{const rs=[...pr.revenue];rs[ri]={...rs[ri],mo:+e.target.value};upd("projects",pr.id,{revenue:rs});}} style={{width:30,padding:"2px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
          <span style={{color:C.t3}}>W:</span><input type="number" value={r.week??1} min={1} max={4} onChange={e=>{const rs=[...pr.revenue];rs[ri]={...rs[ri],week:+e.target.value};upd("projects",pr.id,{revenue:rs});}} style={{width:26,padding:"2px",fontSize:10,borderRadius:4,border:`0.5px solid ${C.b}`,background:C.bg,color:C.t}}/>
          <Btn small color="danger" onClick={()=>{const rs=[...pr.revenue];rs.splice(ri,1);upd("projects",pr.id,{revenue:rs});}}>×</Btn>
        </div>)}<Btn small onClick={()=>upd("projects",pr.id,{revenue:[...(pr.revenue||[]),{l:"Zahlung",amt:0,mo:pr.start,week:1}]})}>+ Einnahme</Btn>
          </div>}
          {cx==="expert"&&<div className="lp-modal-block">
        <div className="lp-modal-title">Expert-Features (Analyse)</div>
        <div style={{display:"flex",gap:4,flexWrap:"wrap",marginBottom:8}}>
          <Btn small onClick={()=>{const by=s.currentUser||"Leitung";up(x=>{const i=(x.projects||[]).findIndex(p=>p.id===pr.id);if(i<0)return;const snap=dclone(x.projects[i]);x.projects[i].baseline={at:new Date().toLocaleString("de-DE"),by,snapshot:snap};x.projects[i].changeLog=[...(x.projects[i].changeLog||[]),{id:gid(),at:new Date().toLocaleString("de-DE"),by,reason:"Baseline eingefroren"}];});}}>Baseline einfrieren</Btn>
          <Btn small onClick={()=>{const reason=window.prompt("Change-Reason");if(!reason)return;const by=s.currentUser||"Leitung";up(x=>{const i=(x.projects||[]).findIndex(p=>p.id===pr.id);if(i<0)return;x.projects[i].changeLog=[...(x.projects[i].changeLog||[]),{id:gid(),at:new Date().toLocaleString("de-DE"),by,reason}];});}}>Change-Eintrag</Btn>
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
          <IR label="Name" value={t.name||""} onChange={v=>upd("team",t.id,{name:v})}/><IR label="Rolle" value={t.role} onChange={v=>upd("team",t.id,{role:v})}/><IR label="Gehalt (Monat)" value={t.cost} type="number" onChange={v=>upd("team",t.id,{cost:v})}/><SR label="Anzahl (FTE)" value={t.cnt||1} min={1} max={5} step={1} onChange={v=>upd("team",t.id,{cnt:v})}/><IR label="Basis h/Woche" value={t.hw} type="number" onChange={v=>upd("team",t.id,{hw:v})}/><Sel label="Abteilung" value={t.dept} onChange={v=>upd("team",t.id,{dept:v})} options={["Mgmt","Tech","Produkt","Sales","Marketing","HR","Sonstiges"]}/>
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
