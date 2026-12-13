"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const {parseDelimited,normalizeReport,reportNumber,csvCell,forecast,present} = require("../admin.js");

test("missing analytics is distinct from observed zero",()=>{
  assert.equal(present(null),false);assert.equal(present(undefined),false);assert.equal(present(""),false);
  assert.equal(present(0),true);assert.equal(present("0"),true);
  assert.equal(reportNumber(""),null);assert.equal(reportNumber("0"),0);
});
test("CSV quoted commas, double quotes and CRLF retain values",()=>{
  const rows=parseDelimited('date,key,metric,value,currency\r\n2026-01-01,"A, ""quoted""",downloads,0,\r\n');
  assert.equal(rows[0].key,'A, "quoted"');assert.equal(rows[0].value,"0");
});
test("Apple TSV separates first downloads, redownloads and updates",()=>{
  const input=parseDelimited("Date\tApp Name\tApp Apple Identifier\tTerritory\tDownload Type\tCounts\n2026-01-01\tViralQuiz\t12345\tAU\tFirst-time download\t3\n2026-01-01\tViralQuiz\t12345\tAU\tRedownload\t2\n2026-01-01\tViralQuiz\t12345\tAU\tUpdate\t7\n");
  const result=normalizeReport(input,"apple","total");
  assert.equal(result.dimension,"country");
  assert.deepEqual(result.rows.map(r=>[r.metric,r.value]),[["downloads",3],["redownloads",2],["updates",7]]);
});
test("Google user installs ignore separate device installs",()=>{
  const rows=parseDelimited("Date,Package Name,Country,Daily User Installs,Daily Device Installs\n2026-01-01,com.playviralquiz.mobile,AU,3,8\n");
  const result=normalizeReport(rows,"google_play","total");assert.equal(result.rows.length,1);assert.equal(result.rows[0].value,3);
});
test("Google blank legacy metric remains unavailable",()=>{
  const rows=parseDelimited("Date,Package Name,Country,Daily User Installs,Daily Device Installs\n2026-01-01,com.playviralquiz.mobile,AU,,8\n");
  assert.equal(normalizeReport(rows,"google_play","country").rows[0].value,null);
});
test("unknown Apple download types are rejected, never silently included",()=>{
  assert.throws(()=>normalizeReport(parseDelimited("Date\tApp Name\tApp Apple Identifier\tDownload Type\tCounts\n2026-01-01\tViralQuiz\t12345\tOther\t5\n"),"apple","total"),/未识别/);
});
test("reports for another package are rejected",()=>{
  assert.throws(()=>normalizeReport(parseDelimited("Date,Package Name,Daily User Installs\n2026-01-01,other.application,5\n"),"google_play","total"),/每行都属于/);
});
test("money requires currency and discrete counts require integers",()=>{
  assert.throws(()=>normalizeReport([{date:"2026-01-01",key:"all",metric:"gross_sales",value:"5.50",currency:""}],"apple","total"),/币种/);
  assert.throws(()=>normalizeReport([{date:"2026-01-01",key:"all",metric:"downloads",value:"1.5",currency:""}],"apple","total"),/整数/);
  assert.equal(normalizeReport([{date:"2026-01-01",key:"all",metric:"gross_sales",value:"5.50",currency:"usd"}],"apple","total").rows[0].currency,"USD");
});
test("invalid calendar dates and duplicate normalized cells fail",()=>{
  assert.throws(()=>normalizeReport([{date:"2026-02-30",key:"all",metric:"downloads",value:"1"}],"apple","total"),/有效/);
  assert.throws(()=>normalizeReport([{date:"2026-99-30",key:"all",metric:"downloads",value:"1"}],"apple","total"),/有效/);
  const row={date:"2026-01-01",key:"all",metric:"downloads",value:"1"};assert.throws(()=>normalizeReport([row,row],"apple","total"),/重复/);
});
test("total report cannot quietly combine country keys",()=>{
  assert.throws(()=>normalizeReport([{date:"2026-01-01",key:"AU",metric:"downloads",value:"1"}],"google_play","total"),/对应维度/);
});
test("CSV import caps rows and rejects malformed quotes",()=>{
  assert.throws(()=>parseDelimited("date,key,metric,value\n"+"2026-01-01,all,downloads,1\n".repeat(1001)),/1,000/);
  assert.throws(()=>parseDelimited('date,key\n2026-01-01,"broken\n'),/未闭合/);
});
test("exported cells cannot execute spreadsheet formulas",()=>{
  assert.equal(csvCell("=HYPERLINK(\"bad\")"),'"\'=HYPERLINK(""bad"")"');
  assert.equal(csvCell("+SUM(1,2)"),'"\'+SUM(1,2)"');assert.equal(csvCell(null),'""');
});
const history=Array.from({length:35},(_,i)=>({date:new Date(Date.UTC(2026,0,1+i)).toISOString().slice(0,10),complete:true,active_players:10+i%7}));
test("forecast rejects pre-coverage padded zero days",()=>{
  const result=forecast(history,"2026-01-30T12:00:00Z",new Date("2026-02-05T00:00:00Z"));assert.equal(result.ready,false);assert.equal(result.days,5);
});
test("forecast requires contiguous complete non-null history",()=>{
  const missing=history.map(r=>({...r}));missing[25].active_players=null;
  assert.equal(forecast(missing,"2025-12-30T00:00:00Z",new Date("2026-02-05T00:00:00Z")).ready,false);
  assert.equal(forecast(history.map(r=>({...r,active_players:0})),"2025-12-30T00:00:00Z",new Date("2026-02-05T00:00:00Z")).ready,false);
});
test("forecast uses 28 full observed days and produces bounded next7",()=>{
  const result=forecast(history,"2025-12-30T00:00:00Z",new Date("2026-02-05T00:00:00Z"));assert.equal(result.ready,true);assert.equal(result.history.length,28);assert.equal(result.predictions.length,7);
  for(const r of result.predictions){assert.ok(r.lower>=0);assert.ok(r.upper>=r.prediction);assert.ok(r.lower<=r.prediction);}assert.equal(result.predictions[0].date,"2026-02-05");
});

test("forecast does not label stale historical dates as future",()=>{
  assert.equal(forecast(history,"2025-12-30T00:00:00Z",new Date("2026-02-08T00:00:00Z")).ready,false);
});

test("native source imports require one application identity",()=>{
  assert.throws(()=>normalizeReport([{date:"2026-01-01","daily user installs":"5"}],"google_play","total"),/Package Name/);
  const row={date:"2026-01-01","app name":"ViralQuiz","app apple identifier":"111","download type":"First-time download",counts:"5"};
  assert.throws(()=>normalizeReport([row,{...row,"app apple identifier":"222"}],"apple","total"),/不可混入/);
});
test("negative official net proceeds retained without changing sign",()=>{
  const r=normalizeReport([{date:"2026-01-01",key:"all",metric:"net_proceeds",value:"-2.40",currency:"AUD"}],"apple","total");
  assert.equal(r.rows[0].value,-2.4);
  assert.throws(()=>normalizeReport([{date:"2026-01-01",key:"all",metric:"gross_sales",value:"-2.40",currency:"AUD"}],"apple","total"),/仅平台净收益/);
});
