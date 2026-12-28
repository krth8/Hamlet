import { writeFileSync } from 'node:fs';
import { ball,egg,rod,join,cut,both,grow,pair,box,lathe,net,facets,ss,mix,clamp } from './sdf.mjs';
const INK='#2b2118',LINEN='#efe4cb',BOOT='#553b2a',up=(y,s=1)=>(_,b)=>s*(y-b);
/** what a corner turns with, and how much */
const [BODY,LEGR,LEGL,HEAD,ARMR,ARML,TAIL,FR,FL,BR,BL]=Array(11).keys();
const STYLES={
 eventyr:{ // big heads, a pear for a body, soft hems
  H:.17,hv:1.02,hw:1,L:.32,hem:.205,waist:.15,chest:.165,sy:.7,sx:.16,cy:.7,deep:.86,arm:.05,wrist:.054,hand:.05,boot:[.062,.05,.1],leg:.06,nose:.034,eye:.02,ey:.02,fold:.012,neck:.06,blush:1,kid:{s:.72,head:1.2}},
 tre:{ // turned on a lathe, like a wooden toy
  H:.15,hv:.95,hw:1,L:.12,hem:.2,waist:.165,chest:.15,sy:.72,sx:.155,cy:.71,deep:1,arm:.046,wrist:.046,hand:.05,boot:[.07,.045,.1],leg:.06,nose:.03,eye:.018,ey:.01,fold:0,neck:.07,blush:1,peg:1,kid:{s:.68,head:1.15}},
 folk:{ // nearly like real people
  H:.112,hv:1.16,hw:.9,L:.5,hem:.165,waist:.115,chest:.15,sy:.9,sx:.165,cy:.95,deep:.74,arm:.04,wrist:.034,hand:.036,boot:[.045,.05,.085],leg:.05,nose:.022,eye:.0125,ey:.0,fold:.012,neck:.045,blush:0,kid:{s:.68,head:1.3}},
 nisse:{ // short and broad, with large boots, mittens and hats
  H:.185,hv:.86,hw:1.1,L:.2,hem:.25,waist:.225,chest:.2,sy:.56,sx:.2,cy:.53,deep:.92,arm:.066,wrist:.072,hand:.068,boot:[.09,.07,.135],leg:.08,nose:.048,eye:.021,ey:-.01,fold:.008,neck:.08,blush:1,kid:{s:.74,head:1.14}},
};
const LOOKS={
 mann:{coat:'#5f86a3',legs:'#6d5a48',hair:'#7a4a2c',skin:'#eec19b',hat:'#c2974a'},
 kvinne:{coat:'#a9604a',legs:'#6d5a48',hair:'#5d3f2b',skin:'#f0c8a6',hat:'#5d7a6a'},
 gutt:{coat:'#8a9a55',legs:'#7a6248',hair:'#c98f4a',skin:'#f3cdb0',hat:'#a4513f'},
 jente:{coat:'#c79a45',legs:'#efe4cb',hair:'#a4582f',skin:'#f3cdb0',hat:'#7c5a82'},
};
function person(name,kind){
  const S=STYLES[name],c=LOOKS[kind],kid=kind==='gutt'||kind==='jente',she=kind==='kvinne'||kind==='jente';
  const k=kid?S.kid.s:1,fat=kid?1.12:1,s={...S};
  for(const q of['L','sy','cy'])s[q]=S[q]*k;for(const q of['hem','waist','chest','sx','arm','wrist','hand','leg','neck'])s[q]=S[q]*k*fat;
  s.boot=S.boot.map(v=>v*k*fat);s.H=S.H*k*S.kid.head**(kid?1:0);s.nose=S.nose*(kid?.8:1);s.eye=S.eye*(kid?1.02:1);if(kid)s.cy=s.sy*.985+(S.cy-S.sy)*k;
  const P=[],add=(paint,sdf,n,o={})=>P.push({paint,sdf,n,limb:BODY,half:true,...o});
  const H=s.H,hy=s.cy+H*s.hv,hx=H*s.hw,long=she&&kind==='kvinne'||s.peg,hem=long&&!s.peg?s.L*.14+.02:kind==='jente'?s.L*.62:s.peg?.045*k:s.L*.8,wy=mix(s.L,s.sy,s.peg?.55:.42);
  // legs
  if(!s.peg)for(const e of[1,-1]){const x=e*s.leg*1.25,l=e>0?LEGR:LEGL,b=s.boot,top=s.L*(name==='nisse'?1.05:.62);
    add(c.legs,rod([x,s.L*1.02,0],[x,b[1]*1.4,0],s.leg*1.02,s.leg*.8),44,{limb:l,half:false});
    add(BOOT,cut(.01,join(.05*k,egg(x+e*.006,b[1]*.62,b[2]*.38,b[0],b[1]*.95,b[2]),rod([x,b[1]*.8,0],[x,top*.72,0],s.leg*.98,s.leg*1.12)),(a,y)=>y-.004),76,{limb:l,half:false});
    if(name!=='folk')add(she?'#8a5f42':'#6e4c35',lathe([[s.leg*1.2,top*.66],[s.leg*1.24,top*.8]],{x,round:.012*k}),30,{limb:l,half:false})}
  else for(const e of[1,-1])add(BOOT,cut(.01,egg(e*s.hem*.5,s.boot[1]*.5,s.hem*.5,s.boot[0],s.boot[1],s.boot[2]),(a,y)=>y-.004),44,{limb:e>0?LEGR:LEGL,half:false});
  // coat
  const hr=long&&!s.peg?s.hem*1.28:kind==='jente'?s.hem*1.12:s.hem*(name==='folk'&&!she?.92:1);
  const body=join(.05*k,lathe([[hr,hem],[mix(hr,s.waist,.55),mix(hem,wy,.5)],[s.waist*(she?.93:1),wy],[s.chest,mix(wy,s.sy,.62)],[s.chest*.86,s.sy-.035*k],[s.neck*1.05,s.sy]],{deep:s.deep,fold:s.fold*(she?1.9:1.1)*k*(long?1.25:1),n:she?8:6,round:.014*k}),
    pair(ball(s.sx*.72,s.sy-.075*k,0,s.arm*1.25)));
  add(c.coat,body,s.peg?190:210);
  const over=(r,y0,y1,more)=>both(.004,both(.004,grow(body,r),(a,y)=>Math.max(y0-y,y-y1)),more??(()=>-1));
  add('#5a3d2b',over(.022,wy-.026*k,wy+.022*k),72);
  add('#d9b15a',box(0,wy,s.waist*s.deep+.04*k,.024*k,.021*k,.012,.006),12);
  if(s.peg)add('#f0ddb0',over(.016,hem+.028*k,hem+.07*k),96);
  if(kind==='kvinne'){const apron=(x,y,z)=>Math.max(Math.abs(x)-mix(.62,.5,ss(hem,wy,y))*mix(hr,s.waist,ss(hem,wy,y)),-z);add(LINEN,over(.02,hem+(s.peg?.09:.05),wy+.005,apron),90)}
  // collar or scarf
  const ring=(y,r,t,dz=0)=>(x,Y,z)=>Math.hypot(Math.hypot(x,(z-dz)/.95)-r,Y-y)-t;
  if(kind==='gutt'){add(c.hat,join(.03,ring(s.sy+.004,s.neck*1.25,.034*k),rod([s.neck*.7,s.sy-.01,s.neck*1.2],[s.neck*1.1,s.sy-.17*k,s.chest*s.deep+.03*k],.03*k,.038*k)),84,{half:false})}
  else add(kind==='mann'?'#ddd0b2':LINEN,ring(s.sy-.004*k,s.neck*1.22,.022*k),48);
  // arms: a sleeve that widens, a cuff and a mitten with a thumb
  for(const e of[1,-1]){const l=e>0?ARMR:ARML,a=[e*s.sx,s.sy-.075*k,0],len=(name==='nisse'?.23:name==='folk'?.36:.27)*k,ex=e*(s.sx+(name==='folk'?.045:.06)*k),hxx=e*(s.sx+(name==='folk'?.055:.085)*k),el=[ex,a[1]-len*.5,-.004],w=[hxx,a[1]-len,.035*k];
    add(c.coat,join(.03*k,rod(a,el,s.arm*1.12,s.arm*.98),rod(el,[w[0],w[1]+.02*k,w[2]],s.arm*.98,s.wrist*.98)),74,{limb:l,half:false});
    const h=[w[0]+e*.004,w[1]-s.hand*1.0,w[2]+.01];
    add(kind==='gutt'&&name==='nisse'?c.hat:c.skin,join(.02*k,egg(h[0],h[1],h[2],s.hand*.78,s.hand*1.08,s.hand*.88),rod([h[0]-e*s.hand*.2,h[1]+s.hand*.2,h[2]+s.hand*.6],[h[0]-e*s.hand*.45,h[1]-s.hand*.25,h[2]+s.hand*1.05],s.hand*.3,s.hand*.27)),46,{limb:l,half:false});
    if(name!=='folk')add(kind==='mann'?'#ddd0b2':LINEN,lathe([[s.wrist*1.13,w[1]-.016*k],[s.wrist*1.1,w[1]+.016*k]],{x:w[0],z:w[2],round:.009*k}),40,{limb:l,half:false})}
  // head
  const h={limb:HEAD},ny=hy-H*.08,fz=H*.96;
  const skull=name==='folk'?join(.05*k,egg(0,hy+H*.1,-H*.04,hx,H,H*1.02),egg(0,hy-H*.48,H*.16,hx*.66,H*.6,H*.68)):name==='tre'?egg(0,hy,0,H,H*1.04,H)
    :join(.08*k,egg(0,hy+H*.08,0,hx,H*.98,H*.96),egg(0,hy-H*.38,H*.08,hx*.86,H*.62,H*.84));
  const head=join(.014,skull,egg(0,ny-H*.04,fz+s.nose*.25,s.nose*(name==='folk'?.72:.95),s.nose*(name==='folk'?1.25:.88),s.nose),...(name==='tre'?[]:[pair(egg(hx*.98,hy-H*.04,-H*.02,H*.14,H*.23,H*.16))]));
  add(c.skin,join(.03*k,head,rod([0,s.cy-.05*k,0],[0,s.cy+H*.2,-.005],s.neck*.82)),name==='tre'?150:200,h);
  const ox=hx*.4,oy=hy+H*(.12+s.ey),oz=t=>{let z=H*1.3;while(z>0&&skull(ox,t,z)>0)z-=.001;return z};
  for(const e of[1,-1]){add(INK,egg(e*ox,oy,oz(oy)-.001,s.eye*.82,s.eye*1.28,s.eye*.6),28,{limb:HEAD,half:false});
    const by=oy+s.eye*(kid?2.5:2.35);if(name!=='tre')add(kid?c.hair:mixc(c.hair,'#000',.12),rod([e*(ox-s.eye*1.1),by-.001,oz(by)],[e*(ox+s.eye*1.3),by+(she?.003:-.002),oz(by)-H*.09],s.eye*(she||kid?.33:.46)),10,{limb:HEAD,half:false})}
  if(s.blush)add(mixc(c.skin,'#d9604a',.42),both(.004,grow(skull,.006),pair(ball(hx*.62,hy-H*.2,H*.72,H*.2))),40,h);
  if(!(kind==='mann'))add('#a4493a',both(.002,grow(skull,.009),join(.004,...[-2,-1,0,1,2].map(i=>ball(i*H*.075,hy-H*(.42-.022*i*i),H*.86,H*(name==='folk'?.035:.042))))),20,h);
  // hair
  const face=(yy,w=1)=>egg(0,yy,H*.95,hx*.8*w,H*.86,H*.8),cap0=grow(skull,H*.1);
  if(kind==='mann'){
    add(c.hair,cut(.015,both(.01,cap0,(x,y)=>hy-H*.32-y),face(hy-H*.12)),96,h);
    const brow=hy+H*.42;
    if(name==='nisse'||name==='eventyr'){ // a soft cap that hangs over
      const t=name==='nisse'?1.25:.85;add('#a4513f',join(.07*k,lathe([[hx*1.13,brow],[hx*1.06,brow+H*.42],[hx*.62,brow+H*.42+H*.42*t]],{round:.02}),rod([0,brow+H*.7,-.01],[H*.35*t,brow+H*(.78+.5*t),-H*.3*t],H*.42,H*.2),rod([H*.35*t,brow+H*(.78+.5*t),-H*.3*t],[H*.95*t,brow+H*(.3+.3*t),-H*.45*t],H*.2,H*.1)),130,{limb:HEAD,half:false});
      add('#8a3f31',lathe([[hx*1.2,brow-.012],[hx*1.2,brow+H*.2]],{round:.022}),60,h);if(name==='nisse')add(LINEN,ball(H*1.02*t,brow+H*(.2+.28*t),-H*.45*t,H*.2),36,{limb:HEAD,half:false})}
    else if(name==='tre'){add(c.hat,lathe([[H*1.75,brow],[H*1.75,brow+.008],[H*.98,brow+.03],[H*.8,brow+H*.72]],{round:.012}),110,h);add('#a4513f',lathe([[H*1.02,brow+.02],[H*.98,brow+.055]],{round:.012}),50,h)}
    else{const t=-.1;add(c.hat,(x,y,z)=>{const r=Math.atan2(x,z);return join(.02,lathe([[H*2.05,brow],[H*2.05,brow+.004]],{round:.009,tilt:t}),lathe([[H*1.02,brow],[H*1.0,brow+H*.4],[H*.72,brow+H*.85]],{round:.012,tilt:t}))(x,y-.018*Math.cos(2*r)*ss(H,H*2,Math.hypot(x,z)),z)},130,h);add('#7c3f34',lathe([[H*1.13,brow+.014],[H*1.12,brow+.045]],{round:.01,tilt:t}),44,h)}
    // a beard is what lies outside the chin
    const bl=name==='nisse'?1.5:name==='folk'?.6:.85;
    add(c.hair,join(.05*k,cut(.012,both(.01,grow(skull,H*.13),(x,y,z)=>Math.max(y-(hy-H*.2),-z-H*.05)),egg(0,hy-H*.1,H*1.0,hx*.52,H*.3,H*.5)),rod([0,hy-H*.72,H*.62],[0,hy-H*(.85+bl*.5),H*(.62+(name==='folk'?0:.12))],H*.44,H*.12)),110,h);
    add(c.hair,pair(rod([H*.05,ny-H*.27,fz+.004],[H*.36,ny-H*.4,fz-H*.1],H*.1,H*.045)),30,h);
  }
  if(kind==='kvinne'){
    if(name==='folk'||name==='eventyr'){ // parted hair and a bun
      add(c.hair,join(.03*k,cut(.012,both(.012,cap0,(x,y)=>hy-H*.55-y),join(.02,face(hy-H*.24,.98),pair(egg(hx*.2,hy+H*.12,H*.98,hx*.52,H*.4,H*.34)))),ball(0,hy+H*(name==='folk'?.35:.62),-H*(name==='folk'?1.12:.92),H*.42)),170,h);
      add(c.hat,both(.004,grow(skull,H*.19),(x,y,z)=>Math.abs((y-hy-H*.36)*.9-z*.42)-H*.1),70,h)}
    else{ // a kerchief with a knot
      add(c.hair,both(.008,cut(.012,grow(skull,H*.07),face(hy-H*.2)),(x,y,z)=>-z+H*.1),50,h);
      add(c.hat,join(.03,cut(.015,both(.012,grow(skull,H*.17),(x,y)=>hy-H*.72-y),egg(0,hy-H*.2,H*1.05,hx*.88,H*.86,H*.92)),rod([0,hy-H*.5,-H*.95],[0,hy-H*1.0,-H*1.5],H*.3,H*.14)),170,h);
      add(c.hat,join(.012,ball(0,hy-H*.93,H*.86,H*.14),pair(rod([H*.05,hy-H*.95,H*.86],[H*.34,hy-H*1.16,H*.9],H*.08,H*.11))),40,h)}
  }
  if(kind==='gutt'){
    const locks=[[.1,1.05,.45,.62,1.0,1.12],[-.2,1.05,.45,-.42,.82,1.18],[.5,.95,.2,1.15,.85,.72],[-.55,.95,.2,-1.15,.8,.6],[0,1.15,-.05,.25,1.62,.1],[-.1,1.1,-.35,-.35,1.5,-.6],[.4,.9,-.5,.85,1.05,-1.0]];
    add(c.hair,join(.022*k,cut(.012,both(.012,cap0,(x,y)=>hy-H*.42-y),face(hy-H*.1,1.02)),...locks.map(q=>rod([q[0]*hx,hy+q[1]*H*.86,q[2]*H],[q[3]*hx,hy+q[4]*H*.86,q[5]*H],H*.24,H*.07))),name==='tre'?130:180,{limb:HEAD,half:false})}
  if(kind==='jente'){
    if(name==='nisse'){ // a hood with a point
      add(c.hat,join(.05,cut(.015,both(.012,grow(skull,H*.18),(x,y)=>hy-H*.95-y),egg(0,hy-H*.1,H*1.05,hx*.84,H*.84,H*.9)),rod([0,hy+H*.7,-H*.35],[0,hy+H*1.35,-H*.95],H*.5,H*.1),lathe([[s.chest*1.25,s.sy-.12*k],[s.neck*1.4,s.sy+.01]],{round:.016,deep:.92})),200,h);
      add(c.hair,both(.006,grow(skull,H*.09),(x,y,z)=>Math.max(hy+H*.34-y,-z)),40,h)}
    else{add(c.hair,cut(.012,both(.012,cap0,(x,y)=>hy-H*.5-y),face(hy-H*.24,1.0)),120,h);
      const bx=hx*1.12;add(c.hair,pair(join(.02,ball(bx,hy-H*.3,-H*.12,H*.24),ball(bx*1.1,hy-H*.62,-H*.06,H*.22),ball(bx*1.12,hy-H*.92,0,H*.19),rod([bx*1.1,hy-H*1.2,.01],[bx*1.13,hy-H*1.42,.02],H*.13,H*.04))),110,h);
      add(c.hat,pair(ball(bx*1.1,hy-H*1.1,.008,H*.145)),36,h);
      add(c.hat,both(.004,grow(skull,H*.19),(x,y,z)=>Math.abs((y-hy-H*.36)*.9-z*.42)-H*.1),70,h)}
  }
  return{parts:P,top:hy+H,piv:{[LEGR]:[s.leg*1.25,s.L,0],[LEGL]:[-s.leg*1.25,s.L,0],[HEAD]:[0,s.cy,0],[ARMR]:[s.sx,s.sy-.075*k,0],[ARML]:[-s.sx,s.sy-.075*k,0]}}
}
function mixc(a,b,t){const n=q=>{q=q.length===4?'#'+[...q.slice(1)].map(c=>c+c).join(''):q;return[1,3,5].map(i=>parseInt(q.slice(i,i+2),16))};const A=n(a),B=n(b);return'#'+A.map((v,i)=>Math.round(mix(v,B[i],t)).toString(16).padStart(2,'0')).join('')}
const HORSES={
 eventyr:{L:.42,r:.235,l:.33,neck:[.98,.62],nr:[.17,.115],head:.36,hr:[.135,.088],leg:.058,hoof:.075,coat:'#a8744c',mane:'#4c3527',muz:'#d6b08c',leg2:'#8f6040',cloth:'#a4513f',feather:0,eye:.022},
 tre:{L:.36,r:.2,l:.32,neck:[.98,.5],nr:[.15,.105],head:.32,hr:[.11,.082],leg:.056,hoof:.062,coat:'#c9955c',mane:'#8e4334',muz:'#ecd9b0',leg2:'#c9955c',cloth:'#5f86a3',feather:0,eye:.019,toy:1},
 folk:{L:.55,r:.215,l:.4,neck:[1.2,.74],nr:[.16,.085],head:.42,hr:[.105,.06],leg:.046,hoof:.055,coat:'#8a5638',mane:'#2f2520',muz:'#5b4034',leg2:'#3f3029',cloth:'#5d7a6a',feather:0,eye:.016},
 nisse:{L:.33,r:.275,l:.32,neck:[.88,.58],nr:[.215,.15],head:.36,hr:[.165,.115],leg:.075,hoof:.095,coat:'#d9bd8b',mane:'#f1e6cc',muz:'#8b7663',leg2:'#cbab78',cloth:'#a4513f',feather:1,eye:.022,fjord:1},
};
function horse(name){
  const h=HORSES[name],P=[],y=h.L+h.r*.86,add=(paint,sdf,n,o={})=>P.push({paint,sdf,n,limb:BODY,half:true,...o});
  const poll=[0,h.neck[0],h.neck[1]],a=.62,tip=[0,poll[1]-Math.sin(a)*h.head*.86,poll[2]+Math.cos(a)*h.head*.86],lz=h.l*.86,lx=h.r*.52;
  const legs=[];for(const[z,ids]of[[lz,[FR,FL]],[-lz,[BR,BL]]]){const back=z<0,t=h.leg,kz=z+(h.toy?0:back?-.03:.012),hy=h.L*.5;
    legs.push(join(.05,rod([lx,h.L+.06,z*(back?.92:.9)],[lx,hy,kz],t*(h.toy?1.3:back?2:1.7),t*1.05),rod([lx,hy,kz],[lx,.07,z+(back&&!h.toy?-.012:0)],t*1.02,t*.88)))}
  const trunk=join(.12,egg(0,y+.01,h.l*.62,h.r*.94,h.r*1.05,h.r*1.1),egg(0,y-.015,0,h.r*.98,h.r*.98,h.l*1.05),egg(0,y+.02,-h.l*.66,h.r*.98,h.r*1.04,h.r*1.08)),
   neck=rod([0,y+h.r*.32,h.l*.82],[0,poll[1]-.02,poll[2]-.02],h.nr[0]*1.12,h.nr[1]),
   skull=join(.05,rod(poll,tip,h.hr[0],h.hr[1]),egg(0,poll[1]-h.head*.2,poll[2]+h.head*.08,h.hr[0]*.92,h.hr[0]*1.12,h.hr[0]*1.1)),
   ears=pair(rod([h.hr[0]*.5,poll[1]+h.hr[0]*.72,poll[2]-.02],[h.hr[0]*.68,poll[1]+h.hr[0]*1.75,poll[2]+.0],h.hr[0]*.3,h.hr[0]*.07)),
   coat=join(.07,trunk,neck,pair(join(.02,...legs))),all=join(.03,join(.06,coat,skull),ears);
  // the head and the legs turn with a soft border to the trunk
  const headAt=[0,y+h.r*.5,h.l*.8],rig=(x,Y,z)=>{const up2=ss(0,.3,(Y-headAt[1])*.7+(z-headAt[2])*.7);if(up2>0&&Y>y)return[HEAD,up2];const w=1-ss(h.L*.62,h.L*1.12,Y);return[z>0?(x>0?FR:FL):(x>0?BR:BL),w]};
  add(h.coat,all,700,{rig,fine:88,tint:p=>p[1]<h.L*.46&&p[2]<h.l*1.3?h.leg2:Math.hypot(p[0],p[1]-tip[1]+.01,p[2]-tip[2]-.02)<h.hr[1]*1.5?h.muz:h.coat});
  for(const x of[lx,-lx])for(const z of[lz,-lz]){const id=z>0?(x>0?FR:FL):(x>0?BR:BL),zz=z+(z<0&&!h.toy?-.012:0);
    add(h.toy?'#8e4334':'#3b2d25',lathe([[h.hoof,.006],[h.hoof*.8,h.hoof*.95]],{x,z:zz+.012,round:.008}),34,{limb:id,half:false});
    if(h.feather)add(h.mane,lathe([[h.hoof*1.24,h.hoof*.42],[h.leg*1.12,h.hoof*2]],{x,z:zz,round:.012,fold:.012,n:6}),50,{limb:id,half:false})}
  // muzzle, blaze, eyes, nostrils
  const H={limb:HEAD};
  if(name!=='nisse')add('#f1e6cc',both(.004,grow(skull,.012),rod([0,poll[1]+.05,poll[2]+h.hr[0]*1.02],[0,tip[1]+h.hr[1]*.95,tip[2]+.02],h.hr[0]*.36,h.hr[0]*.22)),50,H);
  const eb=[poll[1]-h.head*.1,poll[2]+h.head*.2];let ex=.3;while(ex>0&&skull(ex,...eb)>0)ex-=.001;
  for(const e of[1,-1]){add(INK,egg(e*ex,eb[0],eb[1],h.eye*.7,h.eye*1.25,h.eye*1.05),28,{limb:HEAD,half:false})}
  add(INK,pair(egg(h.hr[1]*.52,tip[1]+.012,tip[2]+h.hr[1]*.78,.009,.014,.01)),14,H);
  // mane along the crest
  const A=[0,y+h.r*1.15,h.l*.42],crest=t=>[0,mix(A[1],poll[1]+h.hr[0]*.8,t),mix(A[2],poll[2]-h.nr[1]*.75,t)-Math.sin(t*3.1)*.03];
  if(h.fjord){ // cut short, and dark along the middle
    const n=9,mk=(r,o)=>join(.03,...Array.from({length:n},(_,i)=>{const t=i/(n-1),c=crest(t);return ball(0,c[1]+o*.7+Math.sin(t*3.1)*.045,c[2]-o*.6,r)}));
    add(h.mane,both(.01,mk(.085,.03),x=>Math.abs(x)-.042),120,H);add('#4c3b30',both(.006,mk(.085,.052),x=>Math.abs(x)-.016),70,H);
    add(h.mane,join(.03,pair(rod([.03,poll[1]+h.hr[0]*.95,poll[2]+.0],[.05,poll[1]-h.hr[0]*.05,poll[2]+h.hr[0]*1.02],.05,.02)),rod([0,poll[1]+h.hr[0]*.95,poll[2]],[0,poll[1]-h.hr[0]*.25,poll[2]+h.hr[0]*1.12],.055,.02)),60,H)}
  else{const n=h.toy?7:8,fall=h.toy?.09:name==='folk'?.17:.19;
    add(h.mane,join(.028,...Array.from({length:n},(_,i)=>{const t=i/(n-1),c=crest(t),w=h.nr[0]*mix(1.15,.95,t);return h.toy?ball(0,c[1]+.005,c[2],.052):join(.03,ball(0,c[1],c[2],.05),rod([.02,c[1],c[2]],[w,c[1]-fall*(1+.25*Math.sin(i*2.3)),c[2]+.035],.05,.018))})),h.toy?110:210,{limb:HEAD,half:!!h.toy,rig:(x,Y,z)=>[HEAD,ss(0,.3,(Y-headAt[1])*.7+(z-headAt[2])*.7)]});
    add(h.mane,rod([0,poll[1]+h.hr[0]*.95,poll[2]-.01],[.02,poll[1]+h.hr[0]*.1,poll[2]+h.hr[0]*1.05],.045,.016),30,{limb:HEAD,half:false})}
  // tail
  const tz=-h.l*.66-h.r*1.02,ty=y+h.r*.5,tl=h.L*(h.toy?.75:1.05);
  add(h.mane,join(.04,rod([0,ty,tz+.03],[0,ty-tl*.2,tz-.07],.032,.055),rod([0,ty-tl*.2,tz-.07],[0,ty-tl*.72,tz-.085],.055,h.fjord?.085:.07),rod([0,ty-tl*.72,tz-.085],[0,ty-tl*1.12,tz-.05],h.fjord?.085:.065,.014)),84,{limb:TAIL});
  // blanket and saddle, cut out of the body itself
  add(h.cloth,both(.008,grow(trunk,.03),(x,Y,z)=>Math.max(Math.abs(z+.02)-h.l*.52,y-h.r*.18-Y)),120);
  add('#ecd9a8',both(.004,grow(trunk,.037),(x,Y,z)=>Math.max(Math.abs(Math.abs(z+.02)-h.l*.44)-.016,y-h.r*.2-Y)),110);
  if(!h.toy)add('#6a4630',join(.04,egg(0,y+h.r*1.08,-.02,h.r*.6,.055,h.l*.38),egg(0,y+h.r*1.24,-.02-h.l*.3,h.r*.42,.045,.04),ball(0,y+h.r*1.28,h.l*.28,.036)),80);
  // halter
  const hd=(t,w)=>both(.003,grow(skull,.016),(x,Y,z)=>Math.abs((Y-mix(poll[1],tip[1],t))*-Math.sin(a)+(z-mix(poll[2],tip[2],t))*Math.cos(a))-w);
  add('#7a4a35',hd(.62,.014),70,H);
  return{parts:P,top:poll[1]+h.hr[0]*1.7,piv:{[HEAD]:headAt,[TAIL]:[0,ty,tz+.03],...Object.fromEntries([[FR,lx,lz],[FL,-lx,lz],[BR,lx,-lz],[BL,-lx,-lz]].map(([i,x,z])=>[i,[x,h.L*.98,z]]))}}
}
const only=process.argv[2]?.split(','),LEVELS=[.45,.85,1.6],out={};
for(const name of Object.keys(STYLES)){if(only&&!only.includes(name))continue;out[name]={};
  for(const kind of['mann','kvinne','gutt','jente','hest']){
    const m=kind==='hest'?horse(name):person(name,kind),levels=LEVELS.map(()=>({p:[],c:[],r:[],w:[]})),paints=[];
    m.parts.forEach((q,pi)=>{const dense=net(q.sdf,q.half,q.fine??(q.n>100?60:34));if(!dense.idx.length){console.log('EMPTY',name,kind,pi,q.paint);return}
      const same=m.parts.filter((o,i)=>i!==pi&&(o.limb===q.limb)&&!q.rig&&!o.rig);
      const no=c=>{const i=paints.indexOf(c);return i<0?paints.push(c)-1:i};
      LEVELS.forEach((f,li)=>{const o=levels[li];
        for(const t of facets(dense,Math.max(q.n<20?8:16,q.n*(kind==='hest'?.92:.9)*f),q.half)){
          const mid=[0,1,2].map(a=>(t[0][a]+t[1][a]+t[2][a])/3);
          if(same.some(s=>[...t,mid].every(v=>s.sdf(...v)<-.005)))continue; // never seen
          o.c.push(no(q.tint?q.tint(mid):q.paint));for(const v of t){o.p.push(...v.map(a=>Math.round(a*8000)));const[id,w]=q.rig?q.rig(...v):[q.limb,1];o.r.push(id);o.w.push(Math.round(w*255))}}})});
    const b=(A,x)=>Buffer.from(new A(x).buffer).toString('base64');
    out[name][kind]={top:+m.top.toFixed(3),piv:m.piv,paints,levels:levels.map(o=>({n:o.c.length,p:b(Int16Array,o.p),c:b(Uint8Array,o.c),r:b(Uint8Array,o.r),w:b(Uint8Array,o.w)}))};
    console.log(name,kind,levels.map(o=>o.c.length).join('/'),'top',m.top.toFixed(2))}}
writeFileSync(new URL(`./out-${only?.join('-')??'all'}.json`,import.meta.url),JSON.stringify(out));
