import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
// Load the actual Worker source without deploying or importing a live endpoint.
const source = await readFile(new URL('../cloudflare/spinroll-social-sync.js', import.meta.url), 'utf8');
const worker = await import('data:text/javascript;base64,' + Buffer.from(source +
  '\nexport { runSync, instagramViews, viewCount, savePosts };').toString('base64'));
const published = new Date(Date.now() - 86400000).toISOString();
const env = { INSTAGRAM_ACCESS_TOKEN:'TEST', INSTAGRAM_INSIGHTS_API_VERSION:'v99.0',
  TIKTOK_EXPECTED_OPEN_ID:'TEST_ID', TIKTOK_CLIENT_KEY:'TEST', TIKTOK_CLIENT_SECRET:'TEST',
  TIKTOK_INITIAL_REFRESH_TOKEN:'TEST', SUPABASE_SERVICE_ROLE_KEY:'TEST',
  SOCIAL_TOKENS:{ get:async()=>null, put:async(k,v)=>assert.equal(v,'TEST_ROTATED') } };

test('official API import, zero, unknown, pagination, upsert keys and token rotation (mock only)', async () => {
  const calls = [], writes = [];
  globalThis.fetch = async (input, options={}) => {
    const url = new URL(input); calls.push(url.pathname);
    if(url.hostname.endsWith('supabase.co')){
      assert.equal(options.method,'POST');
      writes.push({ path:url.pathname, conflict:url.searchParams.get('on_conflict'), rows:JSON.parse(options.body) });
      return new Response(null,{status:201});
    }
    let body;
    if(url.hostname==='graph.instagram.com'){
      if(url.pathname==='/me') body={id:'TEST',username:'spinrolluf'};
      else if(url.pathname==='/me/media') body={data:[{id:'TEST_IG',timestamp:published,caption:'TEST Instagram'},{id:'TEST_MISSING',timestamp:published}]};
      else if(url.pathname.includes('TEST_IG')) body={data:[{name:'views',values:[{value:0}]}]};
      else body={data:[]};
    } else if(url.hostname==='open.tiktokapis.com'){
      if(url.pathname.includes('/oauth/')) body={access_token:'TEST',refresh_token:'TEST_ROTATED'};
      else if(url.pathname.includes('/user/')) body={data:{user:{open_id:'TEST_ID'}},error:{code:'ok'}};
      else {
        assert.match(url.searchParams.get('fields'), /view_count/);
        const req=JSON.parse(options.body);
        body={data:{videos:[{id:'TEST_TT',title:'TEST TikTok',create_time:Math.floor(Date.parse(published)/1000),view_count:1500}],has_more:!req.cursor,cursor:123},error:{code:'ok'}};
      }
    } else assert.fail('Unexpected request '+url.hostname);
    return Response.json(body);
  };
  await worker.runSync(env);
  const posts=writes.filter(w=>w.path.endsWith('marketing_posts'));
  assert.ok(posts.every(w=>w.conflict==='source,external_id'));
  const rows=posts.flatMap(w=>w.rows);
  assert.equal(rows.length,3); // duplicate from second TikTok page removed
  assert.equal(rows.find(r=>r.external_id==='TEST_TT').view_count,1500);
  assert.equal(rows.find(r=>r.external_id==='TEST_IG').view_count,0);
  assert.ok(!Object.hasOwn(rows.find(r=>r.external_id==='TEST_MISSING'),'view_count'));
  assert.ok(rows.find(r=>r.external_id==='TEST_IG').views_fetched_at);
  assert.ok(writes.some(w=>w.rows.some(r=>r.error_message==='Instagram views unavailable')));
});
test('wrong accounts and invalid values are rejected', async()=>{
  const writes=[];
  globalThis.fetch=async(input,options={})=>{
    const url=new URL(input);
    if(url.hostname.endsWith('supabase.co')){writes.push(url.pathname);return new Response(null,{status:201});}
    if(url.hostname==='graph.instagram.com')return Response.json({username:'wrong-account'});
    assert.fail('TikTok must not request token without expected account id');
  };
  await worker.runSync({...env,TIKTOK_EXPECTED_OPEN_ID:undefined});
  assert.ok(writes.every(p=>p.endsWith('social_sync_status')));
  for(const invalid of [null,undefined,-1,1.5,'100',NaN])assert.equal(worker.viewCount(invalid),null);
  assert.equal(worker.viewCount(0),0);
});
