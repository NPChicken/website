// Run in a temporary npm project with exact package versions installed.
// This script never modifies website files until both bundles and notices exist.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const root=path.resolve(process.argv[2]||'.');
const project=path.resolve(process.argv[3]||'.');
const require=createRequire(path.join(project,'package.json'));
const {build}=require('esbuild');
const vendor=path.join(root,'vendor');
await fs.mkdir(vendor,{recursive:true});
const model=await build({absWorkingDir:project,entryPoints:[path.join(project,'node_modules/@google/model-viewer/dist/model-viewer-module.min.js')],bundle:true,format:'esm',platform:'browser',minify:true,legalComments:'inline',write:false,metafile:true});
if(model.outputFiles.length!==1||model.outputFiles[0].contents.length<100000)throw Error('Unexpected Model Viewer bundle');
if(Object.values(model.metafile.outputs).some(o=>o.imports.some(i=>i.external)))throw Error('External Model Viewer imports remain');
await fs.writeFile(path.join(vendor,'model-viewer-4.1.0.js'),model.outputFiles[0].contents);
const sb=await build({absWorkingDir:project,stdin:{contents:"export {createClient} from '@supabase/supabase-js';",resolveDir:project},bundle:true,format:'esm',platform:'browser',minify:true,legalComments:'inline',write:false,metafile:true});
if(sb.outputFiles.length!==1||sb.outputFiles[0].contents.length<10000)throw Error('Unexpected Supabase bundle');
if(Object.values(sb.metafile.outputs).some(o=>o.imports.some(i=>i.external)))throw Error('External imports remain');
await fs.writeFile(path.join(vendor,'supabase-2.120.0.js'),sb.outputFiles[0].contents);
const notices=[];
async function scan(dir){
 for(const e of await fs.readdir(dir,{withFileTypes:true})){
  if(!e.isDirectory()||e.name.startsWith('.'))continue;
  const p=path.join(dir,e.name);
  if(e.name.startsWith('@')){await scan(p);continue;}
  let pkg;try{pkg=JSON.parse(await fs.readFile(path.join(p,'package.json'),'utf8'));}catch{continue;}
  const files=(await fs.readdir(p)).filter(n=>/^(licen[cs]e|copying|notice|copyright)([._-]|$)/i.test(n));
  const texts=[];for(const n of files){const f=path.join(p,n);if((await fs.stat(f)).isFile())texts.push(n+'\n'+await fs.readFile(f,'utf8'));}
  notices.push({name:pkg.name,version:pkg.version,license:pkg.license||'not declared',texts});
  try{await scan(path.join(p,'node_modules'));}catch(e){if(e.code!=='ENOENT')throw e;}
 }
}
await scan(path.join(project,'node_modules'));
for(const name of ['@google/model-viewer','@supabase/supabase-js','three'])if(!notices.some(x=>x.name===name&&x.texts.length))throw Error('Missing license files for '+name);
await fs.writeFile(path.join(vendor,'THIRD-PARTY-NOTICES.txt'),notices.sort((a,b)=>a.name.localeCompare(b.name)).map(x=>x.name+' '+x.version+' | '+JSON.stringify(x.license)+'\n'+x.texts.join('\n\n')).join('\n\n----------------\n\n'));
await fs.copyFile(path.join(project,'package-lock.json'),path.join(vendor,'package-lock.json'));
const changes=[];
for(const name of ['index.html','exile.html','personal.js','expo.html']){
 const file=path.join(root,name),old=await fs.readFile(file,'utf8');
 let next=old;
 if(name==='index.html'||name==='exile.html')next=next.replace('https://ajax.googleapis.com/ajax/libs/model-viewer/4.1.0/model-viewer.min.js','./vendor/model-viewer-4.1.0.js');
 else next=next.replace('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm','./vendor/supabase-2.120.0.js');
 if(next===old&&!old.includes(name==='index.html'||name==='exile.html'?'./vendor/model-viewer-4.1.0.js':'./vendor/supabase-2.120.0.js'))throw Error('Expected library import missing: '+name);
 if(name==='index.html'||name==='exile.html')next=next.replace(/\.\/vendor\/model-viewer-4\.1\.0\.js(?:\?v=[^"']*)?/g,'./vendor/model-viewer-4.1.0.js?v=20261213-three');
 changes.push([file,next]);
}
const personal=path.join(root,'personal.html');
const html=await fs.readFile(personal,'utf8');
changes.push([personal,html.replace(/personal\.js\?v=[^"]+/,'personal.js?v=20261213-local-vendor')]);
const checksums={};for(const name of ['model-viewer-4.1.0.js','supabase-2.120.0.js','THIRD-PARTY-NOTICES.txt','package-lock.json'])checksums[name]=createHash('sha256').update(await fs.readFile(path.join(vendor,name))).digest('hex');
await fs.writeFile(path.join(vendor,'sha256.json'),JSON.stringify(checksums,null,2)+'\n');
for(const [file,next] of changes)await fs.writeFile(file,next);
console.log('Local distributions and licenses prepared.');
