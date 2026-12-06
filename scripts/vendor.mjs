import {mkdir,copyFile,readdir} from 'node:fs/promises';
const root=new URL('../node_modules/maplibre-gl/',import.meta.url), dest=new URL('../dist/vendor/',import.meta.url);
await mkdir(dest,{recursive:true});
for(const n of ['maplibre-gl.mjs','maplibre-gl-shared.mjs','maplibre-gl-worker.mjs','maplibre-gl.css'])await copyFile(new URL('dist/'+n,root),new URL(n,dest));
const license=(await readdir(root)).find(x=>/^LICENSE(?:\.txt|\.md)?$/i.test(x));
if(license)await copyFile(new URL(license,root),new URL('MAPLIBRE-LICENSE.txt',dest));

for(const [pkg,files] of [['leaflet',['leaflet.js','leaflet.css']],['leaflet.markercluster',['leaflet.markercluster.js','MarkerCluster.css','MarkerCluster.Default.css']]]){
 const dir=new URL('../node_modules/'+pkg+'/',import.meta.url);
 for(const f of files)await copyFile(new URL('dist/'+f,dir),new URL(f,dest));
 const lic=(await readdir(dir)).find(x=>/^LICENSE(?:\.txt|\.md)?$/i.test(x));
 if(lic)await copyFile(new URL(lic,dir),new URL(pkg+'-LICENSE.txt',dest));
}
