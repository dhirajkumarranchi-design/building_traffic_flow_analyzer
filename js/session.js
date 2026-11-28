/* ============================================================
   SESSION SAVE / LOAD — full app state as a portable JSON file
============================================================ */
function serializeSession(){
  return JSON.stringify({
    schema:'building-traffic-flow-analyser',
    version:1,
    savedAt:new Date().toISOString(),
    activeTab: document.querySelector('.tabbtn.active') ? document.querySelector('.tabbtn.active').dataset.tab : 'tab1',
    t1:T1_STATE,
    t2:T2_STATE,
    plan:planSerialize(),
  }, null, 2);
}
function sessionFilename(){
  return 'traffic-flow-session-'+new Date().toISOString().slice(0,10)+'.json';
}
function setSessionNote(msg,isError,asHtml){
  const el=document.getElementById('sessionNote');
  if(!el) return;
  if(asHtml) el.innerHTML=msg; else el.textContent=msg;
  el.style.color=isError?'var(--red)':'var(--ink-soft)';
}
async function saveSession(){
  const json=serializeSession();
  const filename=sessionFilename();
  // Note: the File System Access API (showSaveFilePicker) is intentionally not used here —
  // it is unreliable on file:// origins, which is how this standalone HTML file is normally
  // opened. The standard download below works consistently everywhere; enable your browser's
  // "Ask where to save each file" setting to be prompted for a location every time.
  const blob=new Blob([json],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url; a.download=filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(()=>URL.revokeObjectURL(url),2000);
  setSessionNote('Session downloaded as '+filename+'. Enable "Ask where to save each file" in your browser\u2019s download settings to choose a location every time.');
}
function triggerLoadSession(){
  document.getElementById('sessionFileInput').click();
}
function replaceStateContents(target,source,getDefaults){
  const fresh=getDefaults();
  Object.keys(target).forEach(k=>delete target[k]);
  Object.assign(target,fresh,source);
}
function handleSessionFileSelected(evt){
  const file=evt.target.files[0];
  if(!file) return;
  const reader=new FileReader();
  reader.onload=(e)=>{
    try{
      const data=JSON.parse(e.target.result);
      if(!data || typeof data!=='object' || (!data.t1 && !data.t2)){
        throw new Error('This file does not look like a Building Traffic Flow Analyser session export.');
      }
      if(data.t1) replaceStateContents(T1_STATE,data.t1,getDefaultT1State);
      if(data.t2) replaceStateContents(T2_STATE,data.t2,getDefaultT2State);
      refreshTab1Panel();
      refreshTab2Panel();
      updateTitleMeta();
      if(data.plan) planRestore(data.plan);
      if(data.activeTab){
        const btn=document.querySelector('.tabbtn[data-tab="'+data.activeTab+'"]');
        if(btn) btn.click();
      }
      setSessionNote('Session loaded from '+file.name+' — saved '+(data.savedAt?new Date(data.savedAt).toLocaleString():'unknown date')+'.');
    } catch(err){
      setSessionNote('Could not load this file: '+err.message,true);
    }
  };
  reader.onerror=()=>setSessionNote('Could not read this file.',true);
  reader.readAsText(file);
  evt.target.value='';
}
function exportWord(tab){
  const bodyHtml = buildReportHTML(tab,'full','word');
  const fullHtml = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
  <head><meta charset="utf-8"><title>Report</title>
  <style>
    @page WordSection1 {size: 595.3pt 841.9pt; margin: 42.5pt 42.5pt 42.5pt 42.5pt; mso-page-orientation: portrait;}
    div.WordSection1 {page: WordSection1;}
    body{font-family:Calibri,Arial,sans-serif;font-size:11pt;color:#111827;line-height:1.4;}
    h1{font-size:18pt;font-weight:600;color:#111827;margin-bottom:4pt;}
    h2{font-size:13pt;font-weight:600;color:#111827;margin-top:20pt;border-bottom:0.75pt solid #e5e7eb;padding-bottom:4pt;}
    table{border-collapse:collapse;width:100%;margin-top:6pt;}
    td,th{border:none;border-bottom:0.5pt solid #e5e7eb;padding:5pt 6pt 5pt 0;font-size:10pt;text-align:left;}
    th{background:none;color:#9ca3af;font-weight:normal;font-size:9pt;border-bottom:0.75pt solid #d1d5db;}
    .rptSubtitle{color:#6b7280;font-size:10pt;}
    .rptFoot{font-size:8.5pt;color:#9ca3af;margin-top:14pt;}
    .rptFoot span{display:block;margin-bottom:2pt;}
    .rptMeta td{padding:3pt 8pt 3pt 0;font-size:10pt;color:#6b7280;}
    .rptPageBreak{page-break-before:always; mso-page-break-before:always; height:0;}
    .rptBadge{font-weight:bold;padding:1pt 6pt;}
    .rptBadge.red{background:#fdeeee;color:#d64545;}
    .rptBadge.amber{background:#fdf4e6;color:#c27a1a;}
    .rptBadge.green{background:#e9f7ef;color:#2f9e6a;}
    .rptCallout{background:#f7f8fa;padding:8pt 10pt;margin:8pt 0;}
    .rptCover{text-align:center;padding-top:100pt;}
    .rptCoverMeta{margin:20pt auto 0;text-align:left;width:60%;}
    .rptCoverMeta td{padding:5pt 8pt;color:#6b7280;}
    .rptSignTable td{padding:14pt 6pt 4pt;border-bottom:0.5pt solid #d1d5db;}
    .note{font-size:8.5pt;color:#9ca3af;}
  </style></head>
  <body><div class="WordSection1">${bodyHtml}
  <p class="note">Charts are included in the PDF export; this Word document is tables-and-text only for maximum compatibility.</p>
  </div></body></html>`;
  const blob=new Blob(['\ufeff', fullHtml], {type:'application/msword'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url; a.download=(tab==='tab1'?'reception-lobby-summary':'reception-lobby-thumbrule-summary')+'.doc';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(()=>URL.revokeObjectURL(url), 2000);
}

function plainLanguageSummary(worst,r,s){
  if(worst.margin>=15){
    return `Every system — reception, floor space, code limits, exits, and lifts — has healthy headroom at this peak. Nothing here is close to its limit.`;
  }
  const urgent = worst.margin<0;
  if(worst.name.endsWith(' — HC5%')){
    const bankName=worst.name.replace(' — HC5%','');
    const br=r.bankResults.find(b=>b.name===bankName);
    return `"${bankName}" can only move about ${fmt(br?br.hc5:0,1)}% of its served population every 5 minutes, against a target set for that bank. ${urgent?"People will visibly queue at that lift lobby at peak":"It is workable but tight"} — more lifts, bigger cars, or spreading out arrivals would help.`;
  }
  if(worst.name.endsWith(' — Real-time Queue')){
    const bankName=worst.name.replace(' — Real-time Queue','');
    const br=r.bankResults.find(b=>b.name===bankName);
    return `Right now, people are arriving at "${bankName}" (${fmt(br?br.lambdaBank:0,1)} ppl/min) faster than it can clear them (${fmt(br?br.bankCapacity:0,1)} ppl/min capacity). ${urgent?"That queue has no steady state — it keeps growing for as long as the peak lasts":"It is close to the line"} — this is the arrival-rate view of the same shortfall the HC5% check flags for this bank, just measured against who is actually arriving right now.`;
  }
  switch(worst.name){
    case 'Egress Width':
      return `The exit doors do not have quite enough combined width for the number of people the code allows in this lobby. ${urgent?"This is a compliance gap, not just a comfort one":"It is close to the line"} — widen the exits or reduce the occupant load.`;
    case 'Reception / Turnstiles':
      return `Reception lanes are running ${urgent?'over':'close to'} capacity at peak. ${urgent?'Expect a queue that keeps growing':'Expect a short, manageable queue'} — a few more lanes would give real breathing room.`;
    case 'Lobby Density (LOS)':
      return `At peak, the crowd will feel noticeably tighter than your comfort target — people closer together than intended, though ${urgent?'approaching an uncomfortable crush':'not dangerously so'}.`;
    case 'Code Occupant Load':
      return `At peak, more people are modeled in the lobby than the fire code's legal maximum for this floor area — this needs resolving before occupancy.`;
    default: return '';
  }
}
