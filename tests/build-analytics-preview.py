"""Generate offline review page from the real changed analytics section."""
from pathlib import Path
import sys
root=Path(__file__).resolve().parents[1]
html=(root/'personal.html').read_text()
section=html[html.index('<section class="analytics-section"'):html.index('<section class="staff-orders"')].replace(' hidden aria-labelledby="analytics-title"', ' aria-labelledby="analytics-title"',1)
js=(root/'personal.js').read_text()
helpers=js[js.index('function element('):js.index('const STATUS_LABELS')]
analytics=js[js.index('/* Sales & marketing:'):js.index('// Kalenderhantering.')]
mock="""
const $ = id => document.getElementById(id);
const fixtureDate = (offset, hour=12) => {
  const d = new Date(); d.setDate(d.getDate()-offset); d.setHours(hour,0,0,0); return d;
};
const fixturePosts = [
  {id:'TEST-1',channel:'instagram',source:'instagram',title:'TEST · Exile-trailer',published_at:fixtureDate(2).toISOString(),view_count:2400,views_fetched_at:fixtureDate(0).toISOString()},
  {id:'TEST-2',channel:'tiktok',source:'tiktok',title:'TEST · Spelet bakom kulisserna',published_at:fixtureDate(2).toISOString(),view_count:5700,views_fetched_at:fixtureDate(0).toISOString()},
  {id:'TEST-3',channel:'instagram',source:'instagram',title:'TEST · Nytt inlägg',published_at:fixtureDate(8).toISOString(),view_count:null},
  {id:'TEST-4',channel:'tiktok',source:'tiktok',title:'TEST · Noll visningar',published_at:fixtureDate(12).toISOString(),view_count:0,views_fetched_at:fixtureDate(0).toISOString()},
  {id:'TEST-5',channel:'instagram',source:'manual',title:'TEST · Äldre manuellt inlägg',published_at:fixtureDate(45).toISOString(),view_count:null}
];
const fixtureSales = [2,3,8,12,25,45,115].map((offset,i)=>({day:analyticsLocalDay(fixtureDate(offset)),orders_count:i+1,units_sold:i+2,sales_ore:(i+2)*24900}));
const mockResult = data => ({data,error:null});
const supabase = {
 rpc:async(name,params)=>{
   if(name==='sales_profit_by_product')return mockResult([{product_name:'TEST · Exile',sold_quantity:35,sales_ore:871500,known_cost_ore:350000,missing_cost_quantity:0}]);
   if(name==='sales_trend_by_day')return mockResult(fixtureSales.filter(r=>r.day>=params.p_from));
   if(name==='add_marketing_post'){fixturePosts.push({id:'TEST-'+Math.random(),channel:params.p_channel,title:'TEST · '+params.p_title,published_at:params.p_published_at,source:'manual'});return mockResult(null);}
   if(name==='delete_marketing_post'){const i=fixturePosts.findIndex(p=>p.id===params.p_post_id && p.source==='manual');if(i>=0)fixturePosts.splice(i,1);return mockResult(null);}
   throw Error('Unsupported mock RPC');
 },
 from:name=>({select:()=>name==='social_sync_status'?Promise.resolve(mockResult([])):{
   gte:(field,start)=>({order:()=>({limit:async()=>mockResult(fixturePosts.filter(p=>p.published_at>=start))})})
 }})
};
"""
out=Path(sys.argv[1]) if len(sys.argv)>1 else root/'tests/analytics-preview.html'
out.write_text('<!doctype html><html lang="sv"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>SpinRoll – TESTDATA</title><style>'+
(root/'personal.css').read_text()+
'</style></head><body><main class="personal-main" id="staff-dashboard"><p style="border:2px solid #f2c99e;padding:12px;border-radius:8px;font-weight:bold">TESTDATA – offline-granskning. Alla siffror är påhittade. Ingen produktionsanslutning. Ändringar sparas endast i minnet.</p>'+
section+'</main><script>'+helpers+analytics+mock+
'\nloadAnalytics();\n</script></body></html>')
