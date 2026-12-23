"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {googlePlayForTests:ui,gameplayForTests:gameplay}=require("../admin.js");

class Node {
  constructor(tag="div"){this.tag=tag;this.children=[];this.dataset={};this.attributes={};this.hidden=false;this.disabled=false;this.value="";this._text="";}
  set textContent(value){this._text=String(value);this.children=[];}
  get textContent(){return this._text+this.children.map(child=>child.textContent??"").join("");}
  set innerHTML(_){throw Error("Unsafe HTML assignment");}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this._text="";this.children=[...nodes];}
  setAttribute(name,value){this.attributes[name]=String(value);}
  addEventListener(){}
}
function documentStub(){const elements=new Map();return {elements,getElementById(id){if(!elements.has(id))elements.set(id,new Node(id));return elements.get(id);},createElement:tag=>new Node(tag),createElementNS:(_ns,tag)=>new Node(tag)};}
const main=(days=7,platform="all",environment="live")=>({days,generated_at:"2026-12-19T10:00:00Z",filters:{platform,environment},kpis:{store_downloads:1004},series:[],sources:[{id:"google_play_downloads",status:"manual_import",latest_report_date:"2026-12-15"}],stores:{totals:[{source:"google_play",metric:"downloads",value:999},{source:"apple",metric:"downloads",value:5}],series:[{source:"google_play",date:"2026-12-13",metric:"downloads",value:999},{source:"apple",date:"2026-12-13",metric:"downloads",value:5}],breakdowns:[{source:"google_play",dimension:"country",key:"AU",metric:"downloads",value:999}]}});
function official(days=7){
  const source={id:"google_play",status:"connected",package_name:"com.playviralquiz.mobile",timezone:"America/Los_Angeles",last_attempt_at:"2026-12-19T09:59:00Z",last_success_at:"2026-12-19T10:00:00Z",latest_report_date:"2026-12-15",last_error:null,report_lag_days:4};
  const series=[];for(const [date,values] of [["2026-12-13",{downloads:2,device_downloads:3,uninstalls:0,updates:0,current_device_installs:5}],["2026-12-15",{downloads:0,device_downloads:0,uninstalls:null,updates:1,current_device_installs:7}]])for(const [metric,value] of Object.entries(values))series.push({date,metric,value,dimension:"total",timezone:source.timezone});
  return {ok:true,schema_version:1,generated_at:"2026-12-19T10:00:00Z",days,source,coverage:{start_date:days===7?"2026-12-13":"2026-11-20",end_date:"2026-12-19",requested_days:days,reported_days:2,known_download_days:2,dau_available:false,official_test_split:false},totals:[{metric:"downloads",value:2,reported_days:2,known_days:2,aggregation:"sum"},{metric:"device_downloads",value:3,reported_days:2,known_days:2,aggregation:"sum"},{metric:"uninstalls",value:0,reported_days:2,known_days:1,aggregation:"sum"},{metric:"updates",value:1,reported_days:2,known_days:2,aggregation:"sum"}],snapshots:[{metric:"current_device_installs",value:7,date:"2026-12-15",aggregation:"latest"}],series,breakdowns:[{dimension:"country",key:"AU",metric:"downloads",value:1,aggregation:"sum",date:null,reported_days:2},{dimension:"country",key:"US",metric:"downloads",value:null,aggregation:"sum",date:null,reported_days:2},{dimension:"language",key:"en",metric:"downloads",value:2,aggregation:"sum",date:null,reported_days:2},{dimension:"app_version",key:"10021",metric:"downloads",value:2,aggregation:"sum",date:null,reported_days:2}],reports:[{report_month:"202612",dimension:"total",updated_at:"2026-12-19T10:00:00Z",row_count:10}],notes:["官方月度报表可能延迟 3–7 天。"]};
}
function activity(days=7,environment="live"){
  return {ok:true,schema_version:1,generated_at:"2026-12-19T10:00:00Z",timezone:"UTC",days,filters:{platform:"android",environment},measurement:{basis:"verified_account_game_starts",platform_basis:"request_origin",platform_attested:false,capture_started_at:"2026-12-19T08:00:00Z",history_before_capture:"platform_unknown",countries_available:false},kpis:{active_players:2,rounds:3,completed_rounds:2,daily_sessions:1,training_sessions:1,online_players:0,last_activity_at:"2026-12-19T09:30:00Z"},daily:[{date:"2026-12-18",complete:true,active_players:null,rounds:null,completed_rounds:null,daily_sessions:null,training_sessions:null},{date:"2026-12-19",complete:false,active_players:2,rounds:3,completed_rounds:2,daily_sessions:1,training_sessions:1}],platforms:[],coverage:{tagged_game_starts:3,unknown_game_starts:50,source_since:[]}};
}
function setup(data=main()){
  global.document=documentStub();document.getElementById("google-play-breakdown-metric").value="downloads";
  ui.reset({data,googlePlay:null,googlePlayLoading:false,googlePlaySyncing:false,googlePlayError:"",googlePlaySyncMessage:"",privacyEpoch:0,gameplay:null,gameplayLoading:false,gameplayError:""});return document;
}
const text=id=>document.getElementById(id).textContent;
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {resolve,promise};};

test("official daily values keep missing dates and suppressed cells separate from zero",()=>{
  const d=official();assert.equal(ui.validGooglePlayDashboard(d,7),true);
  const rows=ui.googlePlayDaily(d);assert.equal(rows.length,7);
  assert.equal(rows[0].downloads,2);assert.equal(rows[1].downloads,null);assert.equal(rows[1].reported,undefined);
  assert.equal(rows[2].downloads,0);assert.equal(rows[2].uninstalls,null);assert.equal(rows[2].reported,true);
});
test("bad app identity, duplicate cells and snapshot sum semantics fail validation",()=>{
  for(const change of [d=>{d.source.package_name="other.app";},d=>{d.series.push(d.series[0]);},d=>{d.snapshots[0].aggregation="sum";},d=>{d.totals[0].metric="current_user_installs";},d=>{d.series[0].value=-1;}]){const d=official();change(d);assert.equal(ui.validGooglePlayDashboard(d,7),false);}
});
test("snapshot UI shows latest value and date without adding earlier days",()=>{
  setup();ui.reset({googlePlay:official()});ui.renderGooglePlay();
  const cards=document.getElementById("google-play-snapshots").children;
  assert.equal(cards[1].children[1].textContent,"7");assert.match(cards[1].children[2].textContent,/2026-12-15/);
  assert.equal(cards[0].children[1].textContent,"—");assert.match(text("google-play-coverage"),/2 \/ 7/);
  assert.match(text("google-play-daily-table"),/等待报告/);assert.match(text("google-play-daily-table"),/部分指标不可用/);
});
test("official source replaces legacy Google values without adding duplicate installs",()=>{
  setup();ui.reset({googlePlay:official()});assert.equal(ui.combinedStoreDownloads(),7);
  const records=ui.storeSeriesRecords();assert.equal(records.filter(row=>row.source==="google_play").length,2);assert.ok(!records.some(row=>row.value===999));
  ui.reset({data:main(7,"android")});assert.equal(ui.combinedStoreDownloads(),2);
});
test("connection status without any official report does not erase separately imported historical data",()=>{
  setup();const d=official();d.source.status="error";d.source.last_error="reports_permission_denied";d.source.last_success_at=null;d.reports=[];d.series=[];d.totals=[];d.snapshots=[];d.breakdowns=[];ui.reset({googlePlay:d});
  assert.equal(ui.combinedStoreDownloads(),1004);assert.ok(ui.storeSeriesRecords().some(row=>row.source==="google_play"&&row.value===999));
});
test("official source notes are localized and provider timestamp is labeled separately from sync time",()=>{
  setup();const d=official();d.notes=["Official Google Play reports use America/Los_Angeles report dates and are delayed, not realtime.","Daily User Installs is the Google user-install measure, not first-ever downloads or app opens."];ui.reset({googlePlay:d});ui.renderGooglePlay();
  assert.match(text("google-play-notes"),/通常延迟 3–7 天/);assert.match(text("google-play-notes"),/不等同于首次新增用户/);assert.match(text("google-play-reports-table"),/最近来源更新/);assert.match(text("google-play-source"),/上次同步成功/);
});
test("official panel hides for web, iOS and purchase test filters and makes no request",async()=>{
  for(const [platform,environment] of [["web","live"],["ios","live"],["android","test"]]){
    setup(main(7,platform,environment));ui.reset({googlePlay:official()});let calls=0;await ui.loadGooglePlay(async()=>{calls++;return official();});
    assert.equal(calls,0);assert.equal(document.getElementById("google-play-content").hidden,true);assert.equal(document.getElementById("google-play-sync").disabled,true);assert.equal(document.getElementById("google-play-metrics").children.length,0);assert.equal(ui.currentGooglePlay(),null);
  }
});
test("countries, language, versions and provider notes render as text",()=>{
  setup();const d=official();d.breakdowns[0].key="<img src=x onerror=alert(1)>";d.notes=["<script>alert(1)</script>"];ui.reset({googlePlay:d});ui.renderGooglePlay();
  assert.match(text("google-play-countries"),/<img/);assert.equal(document.getElementById("google-play-notes").children[0].textContent,d.notes[0]);
  assert.match(text("google-play-languages"),/英语/);assert.match(text("google-play-versions"),/10021/);
});
test("late official reply after logout cannot restore private DOM or state",async()=>{
  setup();const response=deferred(),pending=ui.loadGooglePlay(()=>response.promise);ui.clearPrivate();response.resolve(official());await pending;
  assert.equal(ui.getState().googlePlay,null);assert.equal(document.getElementById("google-play-content").hidden,true);assert.equal(document.getElementById("google-play-metrics").children.length,0);assert.equal(text("google-play-source"),"");
});
test("superseded official date request cannot overwrite latest successful report",async()=>{
  setup();const response=deferred(),first=ui.loadGooglePlay(()=>response.promise);ui.reset({data:main(30)});await ui.loadGooglePlay(async()=>official(30));response.resolve(official());await first;
  assert.equal(ui.getState().googlePlay.days,30);assert.match(text("google-play-coverage"),/30 个报告日/);
});
test("malformed refresh preserves last valid official snapshot and reports failure",async()=>{
  setup();ui.reset({googlePlay:official()});await ui.loadGooglePlay(async()=>({ok:true}));
  assert.equal(ui.getState().googlePlay.snapshots[0].value,7);assert.match(text("google-play-status"),/保留上次成功/);
});
test("revoked administrator clears Play and gameplay private values",async()=>{
  setup();ui.reset({googlePlay:official(),gameplay:activity()});ui.renderGooglePlay();gameplay.renderAndroidGameplay();
  await ui.loadGooglePlay(async()=>{throw Object.assign(Error("admin_required"),{status:403,code:"admin_required"});});
  assert.equal(ui.getState().data,null);assert.equal(text("google-play-metrics"),"");assert.equal(text("android-gameplay-metrics"),"");assert.equal(document.getElementById("android-gameplay-panel").hidden,true);
});
test("sync serializes clicks, calls dedicated endpoint then reloads official data",async()=>{
  setup();const response=deferred(),calls=[];
  const read=async(body,endpoint)=>{calls.push({body,endpoint});return body.action==="sync"?response.promise:official();};
  const pending=ui.syncGooglePlay(read);await ui.syncGooglePlay(read);assert.equal(calls.length,1);response.resolve({ok:true,status:"connected",objects_synced:2,rows_synced:10});await pending;
  assert.deepEqual(calls.map(call=>call.body.action),["sync","dashboard"]);assert.ok(calls.every(call=>call.endpoint==="google-play-reports"));assert.equal(ui.getState().googlePlaySyncing,false);assert.match(text("google-play-status"),/更新 2 份报表/);
});
test("Google report permission errors leave the signed-in administrator and existing data intact",async()=>{
  setup();ui.reset({googlePlay:official()});await ui.syncGooglePlay(async()=>{throw Object.assign(Error("reports_permission_denied"),{status:502,code:"reports_permission_denied"});});
  assert.ok(ui.getState().data);assert.equal(ui.getState().googlePlay.snapshots[0].value,7);assert.match(text("google-play-status"),/账号级报表只读权限.*48 小时/);
});
test("gameplay requests Android and preserves UTC null history without deriving DAU from installs",async()=>{
  setup();let request;
  await gameplay.loadGameplay(async body=>{request=body;return activity();});
  assert.deepEqual(request,{action:"gameplay_metrics",days:7,platform:"android",environment:"live"});
  assert.equal(document.getElementById("android-gameplay-metrics").children[0].children[1].textContent,"2");
  assert.equal(document.getElementById("android-gameplay-metrics").children[2].children[1].textContent,"5");
  assert.match(text("android-gameplay-daily-table"),/历史平台不可用/);assert.match(text("android-gameplay-coverage"),/平台未知 50 局/);assert.match(text("android-gameplay-coverage"),/UTC/);
});
test("gameplay missing capture metadata does not turn history into zero players",()=>{
  setup();const d=activity();d.measurement.capture_started_at=null;d.kpis.active_players=0;gameplay.reset({gameplay:d});gameplay.renderAndroidGameplay();
  assert.equal(document.getElementById("android-gameplay-metrics").children[0].children[1].textContent,"—");assert.match(text("android-gameplay-status"),/历史 Android 玩家数不可用/);
});
test("late gameplay reply after logout cannot restore its separate private panel",async()=>{
  setup();const response=deferred(),pending=gameplay.loadGameplay(()=>response.promise);gameplay.clearPrivate();response.resolve(activity());await pending;
  assert.equal(gameplay.getState().gameplay,null);assert.equal(text("android-gameplay-metrics"),"");assert.equal(document.getElementById("android-gameplay-panel").hidden,true);
});
test("gameplay failure does not erase the independently successful Google source",async()=>{
  setup();ui.reset({googlePlay:official()});await gameplay.loadGameplay(async()=>{throw Error("temporarily unavailable");});
  assert.ok(ui.currentGooglePlay());assert.match(text("android-gameplay-status"),/安装报表仍可独立查看/);
});
test("markup preserves social reports and ChatGPT entry alongside explicit metric source labels",()=>{
  const html=readFileSync(require.resolve("../admin.html"),"utf8");
  assert.match(html,/id="view-social"/);assert.match(html,/href="https:\/\/chatgpt\.com\/"/);assert.match(html,/Google Play 的 DAU 表示打开 App/);assert.match(html,/未经设备完整性验证/);assert.match(html,/官方月度报表通常延迟 3–7 天/);
});

test("modern install events remain separate from legacy downloads and unknown language is visible",()=>{
  setup();const d=official();d.coverage.known_install_event_days=1;
  d.series.push({date:"2026-12-13",metric:"install_events",value:3,dimension:"total",timezone:d.source.timezone});
  d.series.push({date:"2026-12-13",metric:"update_events",value:7,dimension:"total",timezone:d.source.timezone});
  d.totals.push({metric:"install_events",value:3,reported_days:1,known_days:1,aggregation:"sum"},{metric:"update_events",value:7,reported_days:1,known_days:1,aggregation:"sum"});
  d.breakdowns.push({dimension:"language",key:"__not_reported__",metric:"install_events",value:3,aggregation:"sum",date:null,reported_days:1});
  d.breakdowns.push({dimension:"country",key:"AU",metric:"active_device_installs",value:2,aggregation:"latest",date:"2026-12-15",reported_days:1});
  ui.reset({googlePlay:d});assert.equal(ui.validGooglePlayDashboard(d,7),true);assert.equal(ui.combinedStoreDownloads(),7);
  document.getElementById("google-play-breakdown-metric").value="install_events";ui.renderGooglePlay();
  assert.match(text("google-play-languages"),/未报告/);assert.match(text("google-play-metrics"),/安装事件/);assert.match(text("google-play-metrics"),/更新事件/);
  assert.match(text("google-play-coverage"),/安装事件有数值 1 天/);
  assert.equal(ui.googlePlayDaily(d)[0].downloads,2);assert.equal(ui.googlePlayDaily(d)[0].install_events,3);
  document.getElementById("google-play-breakdown-metric").value="active_device_installs";ui.renderGooglePlayBreakdowns();assert.match(text("google-play-breakdown-table"),/2026-12-15/);
});
