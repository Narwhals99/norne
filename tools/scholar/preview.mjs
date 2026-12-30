// Generate a self-contained file for review. Campaign input and saving
// are disabled, while the normal maker materials and controls still run.
import fs from 'node:fs';
import {prepareOutfit} from './review.mjs';
const output=process.argv[2],briar=process.argv.includes('--briar');
if(!output?.endsWith('.html'))throw Error('Provide a new HTML file path');
const read=p=>fs.readFileSync(p,'utf8');
let s=prepareOutfit(read('maker/index.html'),briar);
function swap(before,after){
  if(!s.includes(before))throw Error('Missing maker hook '+before);
  s=s.replace(before,()=>after);
}
const imports={};
for(const file of ['vendor/three.module.min.js',...fs.readdirSync('maker/lib',{recursive:true}).filter(f=>f.endsWith('.js')).map(f=>'maker/lib/'+f.replaceAll('\\','/'))]){
  const key=file.startsWith('vendor')?'three':'three/addons/'+file.slice(10);
  const js=read(file).replaceAll('../utils/BufferGeometryUtils.js','three/addons/utils/BufferGeometryUtils.js');
  imports[key]='data:text/javascript;base64,'+Buffer.from(js).toString('base64');
}
s=s.replace(/<script type="importmap">[\s\S]*?<\/script>/,()=>'<script type="importmap">'+JSON.stringify({imports})+'</script>');
const assets={};
for (const f of fs.readdirSync('maker/assets'))assets['assets/'+f]=fs.readFileSync('maker/assets/'+f).toString('base64');
swap('const B64 = false;', 'const B64 = false; const offline='+JSON.stringify(assets)+';');
swap('const response = await fetch(url);', "const response = new Response(atob(offline[url.split('?')[0]]));");
swap("  if (!B64) return loader.loadAsync(url);","  if (!B64) return loader.parseAsync(Uint8Array.from(atob(offline[url]),v=>v.charCodeAt(0)).buffer,'');");
swap("const src = B64 ? 'data:image/webp;base64,' + (await (await fetch(url + '.b64.txt')).text()).trim() : url;", "const src='data:image/webp;base64,'+offline[url];");
swap("const r = await fetch(B64 ? url + '.b64.txt' : url);","const r=new Response(atob(offline[url]));");
fs.writeFileSync(output,s,{flag:'wx'});
