const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {renderWebsiteCountries:render,gameplayForTests}=require("../admin.js");

function dom(t) {
  function node(tag){
    return {tag,children:[],value:"",textContent:"",style:{},
      append(...items){this.children.push(...items);},
      replaceChildren(...items){this.children=items;this.textContent="";this.value="";}};
  }
  const elements=new Map();
  const get=id=>{if(!elements.has(id))elements.set(id,node(id));return elements.get(id);};
  global.document={getElementById:get,createElement:node};
  t.after(()=>{delete global.document;});
  const picker=get("website-countries-day"),table=get("website-countries-table"),status=get("website-countries-status");
  const rows=()=>table.children[0].children.find(n=>n.tag==="tbody").children.map(r=>r.children.map(c=>c.textContent));
  return {picker,table,status,rows};
}
function report(){
  return {filters:{platform:"web",environment:"live"},coverage:{website_countries_available:true},
    website_countries:{property_id:"571844680",timezone:"Pacific/Auckland",latest_report_date:"2026-12-29",
      last_imported_at:"2026-12-30T01:00:00Z",rows:[
        {date:"2026-12-29",country_code:"AU",sessions:21,active_users:15},
        {date:"2026-12-29",country_code:"unknown",sessions:2,active_users:0},
        {date:"2026-12-27",country_code:"AU",sessions:19,active_users:15}
      ]}};
}
test("GA4 shows one original reporting date, separate country rows and actual zeroes",t=>{
  const {picker,status,rows}=dom(t),data=report();
  render(data);
  assert.deepEqual(picker.children.map(o=>o.value),["2026-12-29","2026-12-27"]);
  assert.equal(picker.value,"2026-12-29");
  assert.match(status.textContent,/Pacific\/Auckland.*2026-12-29.*UTC/);
  assert.deepEqual(rows(),[["2026-12-29","澳大利亚","21","15"],["2026-12-29","未记录地区","2","0"]]);
  picker.value="2026-12-27";
  render(data);
  assert.deepEqual(rows(),[["2026-12-27","澳大利亚","19","15"]]);
  data.website_countries.rows.pop();
  render(data);
  assert.equal(picker.value,"2026-12-29");
});
test("Unavailable, missing and excluded GA4 reports replace any prior results with unknown",t=>{
  const {picker,table}=dom(t);
  for(const update of [d=>delete d.website_countries,d=>d.website_countries.rows=[],
    d=>d.website_countries.property_id="0",d=>d.coverage.website_countries_available=false,
    d=>d.filters.platform="android",d=>d.filters.environment="test"]){
    const data=report(); render(data);update(data);render(data);
    assert.equal(picker.disabled,true);
    assert.equal(picker.children.length,0);
    assert.match(table.children[0].children[1].textContent,/访问量未知/);
  }
});
test("Incomplete or duplicate GA4 cells never become valid zeroes",t=>{
  const {picker,table}=dom(t);
  for(const change of [r=>r.timezone=null,r=>r.rows[0].date="2026-11-31",
    r=>r.rows[0].sessions=null,r=>r.rows[0].active_users=-1,r=>r.rows.push(r.rows[0])]){
    const data=report();change(data.website_countries);render(data);
    assert.equal(picker.disabled,true);
    assert.match(table.children[0].children[1].textContent,/暂不可用/);
  }
});
test("Country report is in the private dashboard and cleared on session loss",t=>{
  const {picker,table,status}=dom(t),data=report();
  data.filters={environment:"all",platform:"all"};render(data);
  assert.equal(picker.disabled,false);
  gameplayForTests.clearPrivate();
  assert.equal(table.children.length,0);assert.equal(picker.children.length,0);assert.equal(status.textContent,"");
  const html=readFileSync(require.resolve("../admin.html"),"utf8");
  assert.match(html,/id="dashboard" hidden[\s\S]*id="view-traffic"[\s\S]*id="website-countries-table"[\s\S]*id="view-stores"/);
  assert.match(html,/活跃用户不能跨日期或地区相加/);
});
