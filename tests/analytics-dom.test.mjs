import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
// Minimal DOM-backed test of the actual analytics section, no browser or network.
const html = await readFile(new URL('../personal.html', import.meta.url),'utf8');
const js = await readFile(new URL('../personal.js', import.meta.url),'utf8');
const section = html.slice(html.indexOf('<section class="analytics-section"'),html.indexOf('<section class="staff-orders"'));
class Node {
 constructor(tag='div'){this.tag=tag;this.children=[];this.attrs={};this.listeners={};this.hidden=false;this.disabled=false;this.value='';this.checked=false;this.textContent='';this.classList={toggle(){}}}
 append(...nodes){this.children.push(...nodes)}
 appendChild(node){this.append(node);return node}
 replaceChildren(...nodes){this.children=nodes}
 setAttribute(k,v){this.attrs[k]=String(v)}
 addEventListener(k,fn){this.listeners[k]=fn}
 querySelectorAll(){return this.children.filter(n=>n.checked)}
 get text(){return this.textContent+this.children.map(n=>n.text).join(' ')}
 find(predicate){return this.children.flatMap(n=>[...(predicate(n)?[n]:[]),...n.find(predicate)])}
}
const nodes=Object.fromEntries([...section.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Node()]));
nodes['staff-dashboard']=new Node();
nodes['analytics-period'].value='30'; nodes['analytics-channel'].value='all';
const filters=nodes['analytics-chart-filters'];
for(const [,value,checked] of section.matchAll(/type="checkbox" value="([^"]+)"( checked)?/g)){
 const input=new Node('input'); input.value=value;input.checked=!!checked;filters.append(input);
}
const context=vm.createContext({document:{createElement:t=>new Node(t),createElementNS:(_,t)=>new Node(t)},$:id=>nodes[id],console,
  window:{confirm:()=>false}});
const code=js.slice(js.indexOf('function element('),js.indexOf('const STATUS_LABELS'))+
js.slice(js.indexOf('/* Sales & marketing:'),js.indexOf('// Kalenderhantering.'));
vm.runInContext(code,context);
vm.runInContext(`
const now = new Date();
const day = n => {const d = new Date(now);d.setDate(d.getDate()-n);d.setHours(0,0,0,0);return d;};
analyticsDailyRows = [{day:analyticsLocalDay(day(2)),orders_count:3,units_sold:5,sales_ore:124500}];
analyticsPosts = [
 {id:'TEST-1',channel:'instagram',source:'instagram',title:'TEST known',published_at:day(2).toISOString(),view_count:2400,views_fetched_at:now.toISOString()},
 {id:'TEST-2',channel:'tiktok',source:'tiktok',title:'TEST zero',published_at:day(2).toISOString(),view_count:0,views_fetched_at:now.toISOString()},
 {id:'TEST-3',channel:'tiktok',source:'manual',title:'TEST unknown',published_at:day(2).toISOString(),view_count:null},
 {id:'TEST-4',channel:'instagram',source:'manual',title:'TEST old',published_at:day(45).toISOString(),view_count:null},
];
`,context);
const chart=nodes['analytics-chart'];
const list=nodes['analytics-posts-list'];
const render=()=>vm.runInContext('renderAnalyticsChart()',context);
const toggle=(value,checked)=>{filters.children.find(n=>n.value===value).checked=checked;filters.listeners.change()};
const metric=key=>chart.find(n=>n.attrs['data-metric']===key);
test('default metrics, actual event handler, five metrics, separate sales and social filters',()=>{
 render(); assert.equal(chart.children[0].attrs['aria-label'],'Betalda ordrar, Publicerade inlägg');
 assert.equal(nodes['analytics-views-note'].hidden,true);assert.equal(list.children.length,3);
 toggle('views',true); assert.equal(nodes['analytics-views-note'].hidden,false);
 assert.match(chart.text,/2\/3 inlägg med visningsdata/);
 assert.match(list.text,/0 visningar/);assert.match(list.text,/Visningar: saknas/);
 nodes['analytics-channel'].value='tiktok'; filters.listeners.change();
 assert.equal(list.children.length,2);assert.match(chart.text,/1\/2 inlägg med visningsdata/);
 assert.ok(metric('orders').length);
 toggle('sales',true);toggle('units',true);assert.ok(metric('sales').length);assert.ok(metric('units').length);
 nodes['analytics-channel'].value='all';nodes['analytics-period'].value='90';render();
 assert.equal(list.children.length,4);
 nodes['analytics-period'].value='365';render();assert.ok(metric('orders').length);
 for(const input of filters.children)toggle(input.value,false);
 assert.match(chart.text,/Välj minst ett mätvärde/);assert.equal(nodes['analytics-views-note'].hidden,true);
});
test('bucket sums, weekly period and invalid view counts',()=>{
 const json=vm.runInContext('JSON.stringify(analyticsBuckets(365, analyticsDateFrom(365), analyticsDailyRows, analyticsPosts))',context);
 const buckets=JSON.parse(json); assert.equal(buckets.length,53);
 assert.equal(buckets.reduce((s,b)=>s+b.orders,0),3);
 assert.equal(buckets.reduce((s,b)=>s+b.units,0),5);
 assert.equal(buckets.reduce((s,b)=>s+b.sales,0),1245);
 assert.equal(buckets.reduce((s,b)=>s+b.views,0),2400);
 assert.equal(buckets.reduce((s,b)=>s+b.knownViews,0),2);
 assert.equal(vm.runInContext('analyticsViewCount(null)',context),null);
 assert.equal(vm.runInContext('analyticsViewCount(0)',context),0);
});
