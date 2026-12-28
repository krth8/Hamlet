// distance fields, a mesher (surface nets) and the way from a dense mesh to facets
import { createRequire } from 'node:module';
const { MeshoptSimplifier: M } = await import('meshoptimizer');
await M.ready;
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,ss=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
export const ball=(x,y,z,r)=>(a,b,c)=>Math.hypot(a-x,b-y,c-z)-r;
export const egg=(x,y,z,rx,ry,rz)=>(a,b,c)=>{const p=(a-x)/rx,q=(b-y)/ry,s=(c-z)/rz,k0=Math.hypot(p,q,s),k1=Math.hypot(p/rx,q/ry,s/rz);return k0<1e-6?-Math.min(rx,ry,rz):k0*(k0-1)/k1};
/** a rod between two points, as thick as this at each */
export const rod=(A,B,r1,r2=r1)=>{const ba=[B[0]-A[0],B[1]-A[1],B[2]-A[2]],l=ba[0]**2+ba[1]**2+ba[2]**2;return(x,y,z)=>{const p=x-A[0],q=y-A[1],s=z-A[2],t=clamp((p*ba[0]+q*ba[1]+s*ba[2])/l,0,1);return Math.hypot(p-ba[0]*t,q-ba[1]*t,s-ba[2]*t)-mix(r1,r2,t)}};
export const smin=(a,b,k)=>{if(k<=0)return Math.min(a,b);const h=Math.max(k-Math.abs(a-b),0)/k;return Math.min(a,b)-h*h*k*.25};
export const join=(k,...f)=>(x,y,z)=>{let d=f[0](x,y,z);for(let i=1;i<f.length;i++)d=smin(d,f[i](x,y,z),k);return d};
export const cut=(k,f,g)=>(x,y,z)=>-smin(-f(x,y,z),g(x,y,z),k);
export const both=(k,f,g)=>(x,y,z)=>-smin(-f(x,y,z),-g(x,y,z),k);
export const grow=(f,r)=>(x,y,z)=>f(x,y,z)-r;
export const pair=f=>(x,y,z)=>f(Math.abs(x),y,z);
export const box=(X,Y,Z,w,h,d,r=0)=>(x,y,z)=>{const a=Math.abs(x-X)-w+r,b=Math.abs(y-Y)-h+r,c=Math.abs(z-Z)-d+r;return Math.hypot(Math.max(a,0),Math.max(b,0),Math.max(c,0))+Math.min(Math.max(a,b,c),0)-r};
/** turned on a lathe: [radius, height] from the bottom up. `deep` flattens it, `fold` waves its foot */
export const lathe=(pts,{round=.015,deep=1,x:X=0,z:Z=0,fold=0,n=7,tilt=0}={})=>{
  const P=[[0,pts[0][1]],...pts,[0,pts.at(-1)[1]]],y0=pts[0][1],y1=pts.at(-1)[1];
  return(x,y,z)=>{x-=X;z-=Z;if(tilt){const c=Math.cos(tilt),s=Math.sin(tilt),Y=y-y0;[y,z]=[y0+Y*c-z*s,Y*s+z*c]}
    z/=deep;let r=Math.hypot(x,z);if(fold)r-=fold*Math.cos(Math.atan2(x,z)*n)*(1-ss(y0,mix(y0,y1,.62),y))*ss(0,.08,r);
    let d=1e9,s=1;for(let i=0,j=P.length-1;i<P.length;j=i++){const [ax,ay]=P[i],[bx,by]=P[j],ex=bx-ax,ey=by-ay,wx=r-ax,wy=y-ay,L=ex*ex+ey*ey||1e-9,t=clamp((wx*ex+wy*ey)/L,0,1);
      // the axis is no wall
      if(!(ax===0&&bx===0))d=Math.min(d,(wx-ex*t)**2+(wy-ey*t)**2);
      const a=y>=ay,b=y<by,c=ex*wy>ey*wx;if((a&&b&&c)||(!a&&!b&&!c))s=-s}
    return s*Math.sqrt(d)*Math.min(1,deep)-round}};

function bounds(f){const h=.045,b=[9,9,9,-9,-9,-9];for(let x=-.8;x<=.8;x+=h)for(let y=-.1;y<=2.2;y+=h)for(let z=-1.1;z<=1.1;z+=h)if(f(x,y,z)<h){const p=[x,y,z];for(let i=0;i<3;i++){b[i]=Math.min(b[i],p[i]);b[i+3]=Math.max(b[i+3],p[i])}}return b.map((v,i)=>v+(i<3?-h:h))}
/** the surface as a dense mesh. `half`: only x >= 0, cut exactly at the middle */
export function net(f,half,fine=52){
  const b=bounds(f);if(b[3]<b[0])return{pos:new Float32Array(0),idx:new Uint32Array(0)};const size=Math.max(b[3]-b[0],b[4]-b[1],b[5]-b[2]),h=clamp(size/fine,.0035,.02);
  const x0=half?-h/2:b[0],nx=Math.ceil((b[3]-x0)/h)+2,ny=Math.ceil((b[4]-b[1])/h)+2,nz=Math.ceil((b[5]-b[2])/h)+2;
  const g=new Float32Array(nx*ny*nz),at=(i,j,k)=>(k*ny+j)*nx+i;
  for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)g[at(i,j,k)]=f(x0+i*h,b[1]+j*h,b[2]+k*h);
  const id=new Int32Array(g.length).fill(-1),pos=[],E=[];
  for(let c=0;c<8;c++)for(const a of[1,2,4])if(!(c&a))E.push([c,c|a]);
  for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
    const v=[];let m=0;for(let c=0;c<8;c++){v[c]=g[at(i+(c&1),j+(c>>1&1),k+(c>>2))];if(v[c]<0)m++}
    if(!m||m===8)continue;let X=0,Y=0,Z=0,n=0;
    for(const[p,q]of E)if(v[p]<0!==v[q]<0){const t=v[p]/(v[p]-v[q]);X+=mix(p&1,q&1,t);Y+=mix(p>>1&1,q>>1&1,t);Z+=mix(p>>2,q>>2,t);n++}
    let p=[x0+(i+X/n)*h,b[1]+(j+Y/n)*h,b[2]+(k+Z/n)*h];
    const e=.002;for(let r=0;r<2;r++){const d=f(...p),G=[f(p[0]+e,p[1],p[2])-f(p[0]-e,p[1],p[2]),f(p[0],p[1]+e,p[2])-f(p[0],p[1]-e,p[2]),f(p[0],p[1],p[2]+e)-f(p[0],p[1],p[2]-e)],L=Math.hypot(...G)||1;const s=clamp(d,-h*.5,h*.5)*.8;p=p.map((q,a)=>q-G[a]/L*s)}
    if(half&&i===0)p[0]=0;
    id[at(i,j,k)]=pos.length/3;pos.push(...p)}
  const idx=[],quad=(a,b,c,d,fl)=>{if([a,b,c,d].some(q=>q<0))return;fl?idx.push(a,b,c,a,c,d):idx.push(a,c,b,a,d,c)};
  for(let k=1;k<nz-1;k++)for(let j=1;j<ny-1;j++)for(let i=half?0:1;i<nx-1;i++){const a=g[at(i,j,k)]<0;
    if(!(half&&i===0)&&a!==g[at(i+1,j,k)]<0)quad(id[at(i,j-1,k-1)],id[at(i,j,k-1)],id[at(i,j,k)],id[at(i,j-1,k)],a);
    if(i>0){if(a!==g[at(i,j+1,k)]<0)quad(id[at(i-1,j,k-1)],id[at(i-1,j,k)],id[at(i,j,k)],id[at(i,j,k-1)],a);
      if(a!==g[at(i,j,k+1)]<0)quad(id[at(i-1,j-1,k)],id[at(i,j-1,k)],id[at(i,j,k)],id[at(i-1,j,k)],a)}}
  return{pos:new Float32Array(pos),idx:new Uint32Array(idx)}}
/** fewer triangles, larger where it is flat */
export function facets(m,n,half){
  const[ix]=M.simplify(m.idx,m.pos,3,Math.min(m.idx.length,Math.max(4,Math.round(half?n/2:n))*3),.35,['Regularize']);
  const out=[];const P=i=>[m.pos[i*3],m.pos[i*3+1],m.pos[i*3+2]];
  for(let i=0;i<ix.length;i+=3){const t=[P(ix[i]),P(ix[i+1]),P(ix[i+2])];out.push(t);if(half)out.push([t[0],t[2],t[1]].map(([x,y,z])=>[-x,y,z]))}
  return out}
