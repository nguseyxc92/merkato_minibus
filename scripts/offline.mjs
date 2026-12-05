// Inline the production bundle so the game opens directly from an extracted ZIP.
import fs from 'node:fs';
const dir='dist/assets/';
const files=fs.readdirSync(dir);
const js=fs.readFileSync(dir+files.find(x=>x.endsWith('.js')),'utf8');
let css=fs.readFileSync(dir+files.find(x=>x.endsWith('.css')),'utf8');
for (const file of files.filter(x=>x.endsWith('.webp'))) {
  css=css.replaceAll('/assets/'+file,'data:image/webp;base64,'+fs.readFileSync(dir+file).toString('base64'));
}
const html=fs.readFileSync('dist/index.html','utf8')
  .replace(/<script type="module"[^>]*src="[^"]+"[^>]*><\/script>/,()=>'<script type="module">'+js.replace(/<\/script/gi,'<\\/script')+'</script>')
  .replace(/<link rel="stylesheet"[^>]*>/,()=>'<style>'+css+'</style>');
fs.writeFileSync('Play-Merkato.html',html);
