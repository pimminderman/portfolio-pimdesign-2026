/**
 * Append this file to your EXISTING Apps Script project. Never publish the
 * sheet ID or report data to GitHub. Set PORTFOLIO_SHEET_ID only in Apps Script.
 * Keep syncPortfolio() as-is. Use syncPortfolioExtended for the hourly trigger.
 */
const PORTFOLIO_SHEET_ID = 'PASTE_YOUR_EXISTING_SPREADSHEET_ID_HERE';
const PORTFOLIO_PROPERTY = 'properties/493133920';
const PORTFOLIO_DETAIL_SHEET = 'Case study analytics';

// GA4 report model shared by the browser and Apps Script.
const PORTFOLIO_REPORT_HEADERS = ['Scope','Start date','End date','Case study','Entry source','Opens','Active seconds','Scroll 25','Scroll 50','Scroll 75','Scroll 90','Closes','Shares','CV downloads','Contact clicks','Portfolio opens','Last sync'];
const PORTFOLIO_CASE_EVENTS = ['case_study_open','case_study_close','case_study_share','case_study_scroll','case_study_engagement'];
const PORTFOLIO_EVENTS = [...PORTFOLIO_CASE_EVENTS,'portfolio_open','cv_download','contact_click'];
const PORTFOLIO_CASES = ['transparency','ai-insights','domain-assets','certifications','painter-carpentry'];
const PORTFOLIO_SOURCE = ['story','cards','direct','history','navigation','unknown'];
function portfolioRequest(scope, dims, metrics, events) {
  const filters = [{filter:{fieldName:'eventName',inListFilter:{values:events,caseSensitive:true}}},
    {filter:{fieldName:'hostName',stringFilter:{matchType:'EXACT',value:'pimminderman.github.io',caseSensitive:false}}},
    {filter:{fieldName:'pagePath',stringFilter:{matchType:'BEGINS_WITH',value:'/portfolio-pimdesign-2026/',caseSensitive:true}}}];
  if(scope.id!=='all') filters.push({filter:{fieldName:'sessionCampaignName',stringFilter:{matchType:'EXACT',value:scope.id,caseSensitive:true}}});
  return {dateRanges:[{startDate:scope.start,endDate:'today'}],dimensions:dims.map(name=>({name})),metrics:metrics.map(name=>({name})),dimensionFilter:{andGroup:{expressions:filters}},limit:10000};
}
function portfolioDecode(response) {
  if(response.metadata?.subjectToThresholding || response.metadata?.dataLossFromOtherRow) throw Error('GA4 reporting thresholds or data loss: previous detail retained.');
  if(Number(response.rowCount||0)>(response.rows||[]).length) throw Error('GA4 row limit reached: previous detail retained.');
  return (response.rows||[]).map(r=>[r.dimensionValues.map(v=>v.value),r.metricValues.map(v=>{const n=Number(v.value);if(!Number.isFinite(n)||n<0)throw Error('Invalid GA4 metric');return n})]);
}
function portfolioRows(scope, end, synced, count, cases, seconds, scroll) {
  const summary=[scope.id,scope.start,end,'__summary__','',0,0,0,0,0,0,0,0,0,0,0,synced];
  const map=new Map();
  function detail(c,s) {
    if(!PORTFOLIO_CASES.includes(c)) c='(unassigned)';
    if(!PORTFOLIO_SOURCE.includes(s)) s='unknown';
    const key=c+'|'+s;
    if(!map.has(key)) map.set(key,[scope.id,scope.start,end,c,s,0,0,0,0,0,0,0,0,0,0,0,synced]);
    return map.get(key);
  }
  const pos={case_study_open:5,case_study_close:11,case_study_share:12,cv_download:13,contact_click:14,portfolio_open:15};
  for(const [[event],[value]] of count) if(pos[event]!==undefined) summary[pos[event]]+=value;
  for(const [[c,s,event],[value]] of cases) if(pos[event]!==undefined) detail(c,s)[pos[event]]+=value;
  for(const [[c,s],[value]] of seconds) {detail(c,s)[6]+=value;summary[6]+=value;}
  for(const [[c,s,p],[value]] of scroll) {const i=[25,50,75,90].indexOf(Number(p));if(i>=0){detail(c,s)[7+i]+=value;summary[7+i]+=value;}}
  return [summary,...map.values()];
}
function portfolioQueries(scope) {
  return [
    portfolioRequest(scope,['eventName'],['eventCount'],PORTFOLIO_EVENTS),
    portfolioRequest(scope,['customEvent:case_id','customEvent:entry_source','eventName'],['eventCount'],['case_study_open','case_study_close','case_study_share']),
    portfolioRequest(scope,['customEvent:case_id','customEvent:entry_source'],['customEvent:active_seconds'],['case_study_engagement']),
    portfolioRequest(scope,['customEvent:case_id','customEvent:entry_source','customEvent:scroll_percent'],['eventCount'],['case_study_scroll'])
  ];
}

function portfolioSpreadsheet() {
  if (PORTFOLIO_SHEET_ID && !PORTFOLIO_SHEET_ID.startsWith('PASTE_')) return SpreadsheetApp.openById(PORTFOLIO_SHEET_ID);
  const bound = SpreadsheetApp.getActiveSpreadsheet();
  if (bound) return bound;
  throw Error('Set PORTFOLIO_SHEET_ID in the private script editor.');
}
function syncPortfolioExtended() {
  syncPortfolio(); // existing hourly session sync, unchanged
  syncPortfolioDetails();
}
function syncPortfolioDetails() {
  const lock=LockService.getScriptLock(); if(!lock.tryLock(1000)) throw Error('Another detail sync is running.');
  try {
    const ss=portfolioSpreadsheet(), applications=ss.getSheetByName('Applications');
    if(!applications) throw Error('Applications tab missing.');
    const values=applications.getDataRange().getValues(), tz=ss.getSpreadsheetTimeZone();
    const end=Utilities.formatDate(new Date(),tz,'yyyy-MM-dd'), synced=new Date().toISOString();
    const scopes=[{id:'all',start:'2026-12-15'}], seen=new Set();
    for(const row of values.slice(1)) {
      const id=String(row[2]||'').trim();
      if(!/^app_[a-z0-9]{4,64}$/i.test(id)||seen.has(id)) continue;
      const start=row[3] instanceof Date?Utilities.formatDate(row[3],tz,'yyyy-MM-dd'):String(row[3]||'2026-12-15');
      if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||start>end) throw Error('Invalid start date for '+id);
      scopes.push({id,start});seen.add(id);
    }
    const result=[];
    // Fetch everything before replacing data; if a GA query fails, existing
    // case-study results remain unchanged and the execution reports the error.
    for(const scope of scopes) {
      const reports=portfolioQueries(scope).map(body=>portfolioDecode(AnalyticsData.Properties.runReport(body,PORTFOLIO_PROPERTY)));
      result.push(...portfolioRows(scope,end,synced,...reports));
    }
    let sh=ss.getSheetByName(PORTFOLIO_DETAIL_SHEET);
    if(!sh) sh=ss.insertSheet(PORTFOLIO_DETAIL_SHEET);
    const oldLast=sh.getLastRow(), table=[PORTFOLIO_REPORT_HEADERS,...result];
    if(sh.getMaxRows()<table.length)sh.insertRowsAfter(sh.getMaxRows(),table.length-sh.getMaxRows());
    if(sh.getMaxColumns()<PORTFOLIO_REPORT_HEADERS.length)sh.insertColumnsAfter(sh.getMaxColumns(),PORTFOLIO_REPORT_HEADERS.length-sh.getMaxColumns());
    sh.getRange(1,1,table.length,table[0].length).setValues(table);
    if(oldLast>table.length)sh.getRange(table.length+1,1,oldLast-table.length,table[0].length).clearContent();
    sh.setFrozenRows(1);
    sh.getRange(1,1,1,table[0].length).setFontWeight('bold').setBackground('#25354a').setFontColor('#ffffff');
    sh.getRange(2,2,result.length,2).setNumberFormat('@');
    sh.getRange(2,6,result.length,11).setNumberFormat('0');
    sh.getRange(2,17,result.length,1).setNumberFormat('@');
    sh.autoResizeColumns(1,table[0].length);
    SpreadsheetApp.flush();
    console.log('Detailed GA4 sync complete: '+result.length+' rows at '+synced);
  } finally {lock.releaseLock();}
}
/**
 * Optional private report mode. Add the following line at the top of your
 * existing doGet(e) function, WITHOUT removing the existing behavior:
 * if (e && e.parameter && e.parameter.view === 'case-studies') return portfolioDetailReport();
 * Keep deployment access ONLY YOURSELF (or existing explicitly trusted users).
 */
function portfolioDetailReport() {
  // Fail closed on anonymously accessible or execute-as-owner public deployments.
  const visitor=Session.getActiveUser().getEmail(),effective=Session.getEffectiveUser().getEmail();
  if(!visitor||!effective||visitor.toLowerCase()!==effective.toLowerCase())return HtmlService.createHtmlOutput('<p>Private report unavailable. Use the signed-in owner account and an Only myself deployment, or download the Case study analytics tab as CSV directly from your private sheet.</p>');
  const sh=portfolioSpreadsheet().getSheetByName(PORTFOLIO_DETAIL_SHEET);
  if(!sh||sh.getLastRow()<2)return HtmlService.createHtmlOutput('<p>No detailed sync yet. Run syncPortfolioDetails in Apps Script.</p>');
  const data=sh.getDataRange().getValues();
  const csv=data.map(row=>row.map((v,i)=>{if(v instanceof Date)v=i===16?v.toISOString():Utilities.formatDate(v,portfolioSpreadsheet().getSpreadsheetTimeZone(),'yyyy-MM-dd');return '"'+String(v??'').replace(/"/g,'""')+'"';}).join(',')).join('\n');
  const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
  const html='<meta name="viewport" content="width=device-width,initial-scale=1"><title>Case-study analytics</title><style>body{font:15px system-ui;margin:28px;color:#213043}table{border-collapse:collapse;white-space:nowrap}td,th{padding:9px;border-bottom:1px solid #ddd;text-align:left}th{background:#eef1f5}button{padding:10px;font:inherit;cursor:pointer}.scroll{overflow:auto}textarea{width:100%;height:100px}</style><h1>Case-study analytics</h1><p>Latest hourly spreadsheet snapshot. Only consented, recorded GA4 activity. Scope “all” includes test traffic; campaign rows are separate. Average active seconds per open is approximate.</p><button id="download">Download snapshot CSV</button><p>Import this file into your GitHub analytics dashboard. Keep it private.</p><textarea id="csv" hidden>'+esc(csv)+'</textarea><div class="scroll"><table>'+data.map((r,i)=>'<tr>'+r.map(v=>'<'+(i?'td':'th')+'>'+esc(v instanceof Date?v.toISOString():v)+'</'+(i?'td':'th')+'>').join('')+'</tr>').join('')+'</table></div><script>document.getElementById("download").onclick=()=>{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([document.getElementById("csv").value],{type:"text/csv"}));a.download="portfolio-case-studies.csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};</script>';
  return HtmlService.createHtmlOutput(html).setTitle('Private case-study analytics');
}
