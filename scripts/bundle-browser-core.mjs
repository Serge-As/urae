const esbuild=await import('esbuild').catch(()=>null);
import {readFile,writeFile,cp} from 'node:fs/promises';
// No code splitting: preserves deferred controller order and stable offline URLs.
const output='.build/apps/web/src/boot-core.js';
if(esbuild){
const result=await esbuild.build({entryPoints:['apps/web/src/boot-core.js'],outfile:output,bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,keepNames:true,metafile:true,legalComments:'eof',logLevel:'warning'});
await cp(output,'.build/src/boot-core.js');
let before=0;for(const name of Object.keys(result.metafile.inputs)){const compiled='.build/'+name.replace(/\.ts$/,'.js');before+=compiled===output?0:(await readFile(compiled)).length;}const after=(await readFile(output)).length;
const receipt={schema:1,owner:'ConnectedApplication',strategy:'STATIC_CORE_BUNDLE_NO_SPLITTING',inputs:Object.keys(result.metafile.inputs).length,inputBytes:before,outputBytes:after,savedBytes:before-after,portableBuildRequiresLockedDependencies:false};
await writeFile('.build/eco-bundle-report.json',JSON.stringify(receipt,null,2)+'\n');
console.log('Browser core:',receipt.inputs,'static modules,',before,'→',after,'bytes; deferred UI boundaries preserved.');
}else{console.log('Portable browser core: original ESM graph retained; optimized release requires locked esbuild.');await writeFile('.build/eco-bundle-report.json',JSON.stringify({strategy:'PORTABLE_ESM_FALLBACK',optimized:false})+'\n');}

// Bundle the static UI edges, not the entry controller. Lazy imports keep their
// URLs and the voice bridge, core and translation state keep their singletons.
// The two output trees use the same bytes for both copies of the PWA.
if(esbuild){
 const path=(await import('node:path')).default;
 const dir=path.resolve('.build/apps/web/src'),mainPath=path.join(dir,'main.js');
 const main=await readFile(mainPath,'utf8');
 const imports=[],names=[],shared=new Set(['boot-core.js','voice-entry-ui.js','runtime-i18n.js','i18n.js','deferred-ui.js']);
 const rewritten=main.replace(/^import\s*\{([^{}\n]+)\}\s*from\s*(['"])([^'"]+)\2;?\s*$/gm,(line,list,_quote,url)=>{
   if(!url.startsWith('.')||shared.has(path.basename(url)))return line;
   const named=list.split(',').map(v=>v.trim()).filter(Boolean);
   if(!named.every(v=>/^[A-Za-z_$][\w$]*$/.test(v)))return line;
   imports.push('export {'+named.join(',')+'} from '+JSON.stringify(url)+';');names.push(...named);return '';
 });
 if(names.length&&names.length===new Set(names).size){
   const result=await esbuild.build({stdin:{contents:imports.join('\n'),resolveDir:dir,sourcefile:'ui-exports.js'},
     outfile:path.join(dir,'ui-core.js'),bundle:true,format:'esm',platform:'browser',target:'es2022',
     minify:true,keepNames:true,metafile:true,legalComments:'eof',logLevel:'warning',
     plugins:[{name:'preserve-lazy-ui',setup(build){
       build.onResolve({filter:/^\./},args=>{
         if(args.kind!=='dynamic-import'&&!shared.has(path.basename(args.path)))return;
         const url=path.relative(dir,path.resolve(args.resolveDir,args.path)).replaceAll('\\','/');
         return {path:url.startsWith('.')?url:'./'+url,external:true};
       });
     }}]});
   const entry="import {"+names.join(',')+"} from './ui-core.js';\n"+rewritten;
   await writeFile(mainPath,entry);await cp(mainPath,'.build/src/main.js');
   await cp(path.join(dir,'ui-core.js'),'.build/src/ui-core.js');
   for(const dest of ['.build/index.html','.build/apps/web/index.html']){
     const html=await readFile(dest,'utf8');
     await writeFile(dest,html.replace('<link rel="modulepreload" href="/src/boot-core.js">','$&\n  <link rel="modulepreload" href="/src/ui-core.js">'));
   }
   const bytes=(await readFile(path.join(dir,'ui-core.js'))).length;
   console.log('UI startup:',imports.length,'direct imports grouped,',Object.keys(result.metafile.inputs).length,'static files,',bytes,'bytes');
 }
}
