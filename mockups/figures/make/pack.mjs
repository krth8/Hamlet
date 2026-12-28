import { readFileSync, writeFileSync } from 'node:fs';
const rd=f=>JSON.parse(readFileSync(new URL(f,import.meta.url)));
const all={};const now=rd('./now.json');const T={1:{mann:'#5f86a3',kvinne:'#b5694d',gutt:'#8a9a55',jente:'#b98a3f',hest:'#a07350'},2:{mann:'#a4513f',kvinne:'#5d7a6a',gutt:'#a4513f',jente:'#7c5a82',hest:'#4a3427'},3:{mann:'#e8b894',kvinne:'#f3cdb0',gutt:'#f3cdb0',jente:'#f3cdb0',hest:'#c29a78'}};
const b=(A,x)=>Buffer.from(new A(x).buffer).toString('base64');
all.idag={};
for(const[k,g]of Object.entries(now)){const s=k==='gutt'||k==='jente'?.72:1,n0=g.p.length/9,cols=[],hidden=new Set([7,8,14,15]);const keep=[...Array(n0).keys()].filter(f=>!hidden.has(g.l[f*12+2]));for(const[q,w]of[['p',9],['c',9],['l',12]])g[q]=keep.flatMap(f=>g[q].slice(f*w,f*w+w));const n=keep.length;
  const map={0:0,1:1,2:2,3:3,4:4,5:5,11:6},r=[],hex=[],piv={};let top=0;
  for(let v=0;v<n*3;v++){const[y,z,l,t]=g.l.slice(v*4,v*4+4);top=Math.max(top,g.p[v*3+1]*s);let id=map[l]??0;const held=l===6||l===12||l===13;if(held)id=g.p[v*3]>0?4:5;
    if(k==='hest'){id=l===3?3:l===11?6:l===1||l===2?(z>0?(g.p[v*3]>0?7:8):(g.p[v*3]>0?9:10)):0;}
    r.push(id);if(!held)piv[id]??=[id===4?.19*s:id===5?-.19*s:0,y*s,z*s]}
  for(let f=0;f<n;f++){const t=g.l[f*12+3],c=g.c.slice(f*9,f*9+3).map(v=>v);cols.push([t,c])}
  // linear to sRGB
  const enc=v=>Math.round(255*(v<=.0031308?12.92*v:1.055*Math.min(1,v)**(1/2.4)-.055)).toString(16).padStart(2,'0'),paints=[],c=[];
  for(const[t,q]of cols){const h=t?T[t][k]:'#'+q.map(enc).join('');let i=paints.indexOf(h);if(i<0)i=paints.push(h)-1;c.push(i)}
  const lev={n,p:b(Int16Array,g.p.map(v=>Math.round(v*s*8000))),c:b(Uint16Array,c),wide:1,r:b(Uint8Array,r),w:b(Uint8Array,r.map(()=>255))};
  all.idag[k]={top,piv,paints,levels:[lev]}}
for(const s of['eventyr','tre','folk','nisse'])all[s]=rd(`./out-${s}.json`)[s];
writeFileSync(new URL('../figures.js',import.meta.url),'window.MODELS='+JSON.stringify(all).replaceAll('},"',  '},\n"')+';\n');
