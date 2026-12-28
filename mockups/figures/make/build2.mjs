import { writeFileSync } from 'node:fs';
import { ball,egg,rod,join,cut,both,grow,pair,box,lathe,net,facets,ss,mix,clamp } from './sdf.mjs';
const INK='#241c1c',[BODY,LEGR,LEGL,HEAD,ARMR,ARML,TAIL,FR,FL,BR,BL]=Array(11).keys();
const slab=(f,a,b)=>both(.001,f,(x,y)=>Math.max(a-y,y-b));
const zig=(n,a,b)=>(x,y,z)=>{const t=(Math.atan2(x,z)/Math.PI/2+1)*n%1;return(y-mix(a,b,Math.abs(t*2-1)))*.75};
const kit=()=>{const P=[];return{P,add:(paint,sdf,n,o={})=>P.push({paint,sdf,n,limb:BODY,half:true,...o})}};
const surf=(f,x,y,from=.6)=>{let z=from;while(z>-.6&&f(x,y,z)>0)z-=.0015;return z};
/** a box that is another size at the top than at the foot */
const wedge=(X,y0,y1,Z,w0,w1,d0,d1,r=.012)=>{const c=(a,h,b)=>[X+a*(h?w1:w0),h?y1:y0,Z+b*(h?d1:d0)],F=[[[-1,0,1],[1,0,1],[1,1,1],[-1,1,1]],[[1,0,-1],[-1,0,-1],[-1,1,-1],[1,1,-1]],[[1,0,1],[1,0,-1],[1,1,-1],[1,1,1]],[[-1,0,-1],[-1,0,1],[-1,1,1],[-1,1,-1]],[[-1,1,1],[1,1,1],[1,1,-1],[-1,1,-1]],[[-1,0,-1],[1,0,-1],[1,0,1],[-1,0,1]]];return Object.assign((x,y,z)=>{const t=clamp((y-y0)/(y1-y0),0,1),w=mix(w0,w1,t),d=mix(d0,d1,t),a=Math.abs(x-X)-w+r,b=Math.abs(y-(y0+y1)/2)-(y1-y0)/2+r,c=Math.abs(z-Z)-d+r;return(Math.hypot(Math.max(a,0),Math.max(b,0),Math.max(c,0))+Math.min(Math.max(a,b,c),0)-r)*.9},{mesh:F.flatMap(q=>{const p=q.map(v=>c(...v));return[[p[0],p[1],p[2]],[p[0],p[2],p[3]]]}),band:(a,b,g)=>{const u=(a-y0)/(y1-y0),v=(b-y0)/(y1-y0);return wedge(X,a,b,Z,mix(w0,w1,u)+g,mix(w0,w1,v)+g,mix(d0,d1,u)+g,mix(d0,d1,v)+g)}})};
const cube=(x,y,z,w,h,d)=>wedge(x,y-h,y+h,z,w,w,d,d);
/** a flat shape seen from the side, [z, y], this wide */
const plank=(pts,w,r=.02)=>(x,y,z)=>{let d=1e9,s=1;for(let i=0,j=pts.length-1;i<pts.length;j=i++){const[ax,ay]=pts[i],[bx,by]=pts[j],ex=bx-ax,ey=by-ay,wx=z-ax,wy=y-ay,t=clamp((wx*ex+wy*ey)/(ex*ex+ey*ey),0,1);d=Math.min(d,(wx-ex*t)**2+(wy-ey*t)**2);const a=y>=ay,b=y<by,c=ex*wy>ey*wx;if((a&&b&&c)||(!a&&!b&&!c))s=-s}const q=s*Math.sqrt(d),v=Math.abs(x)-w;return Math.hypot(Math.max(q+r,0),Math.max(v+r,0))+Math.min(Math.max(q+r,v+r),0)-r};
/** as a lathe, but drawn out along z */
const drape=(pts,seg,o)=>{const f=lathe(pts,o);return(x,y,z)=>f(x,y,Math.sign(z)*Math.max(Math.abs(z)-seg,0)+(o.z??0)*0)};
const M={};

// ---------------------------------------------------------------- cloaks
M.kapper=kind=>{const{P,add}=kit(),kid=kind==='gutt'||kind==='jente',k=kid?.66:1,[C,T,L]={mann:['#27466b','#e3b04b','#16293f'],kvinne:['#b5322f','#f0d9a8','#6d1b22'],gutt:['#e09a26','#7a2f2a','#8a5610'],jente:['#23877b','#f3c9b0','#0f4a45']}[kind];
 const p={mann:[[.3,.02],[.25,.3],[.2,.62],[.215,.82],[.17,1.02],[.07,1.22]],kvinne:[[.37,.02],[.27,.34],[.17,.68],[.185,.84],[.165,1.0],[.09,1.1]],gutt:[[.36,.02],[.3,.25],[.23,.55],[.255,.8],[.2,1.04],[.1,1.16]],jente:[[.33,.02],[.26,.3],[.2,.6],[.24,.82],[.2,1.04],[.08,1.18]]}[kind].map(([r,y])=>[r*k,y*k]);
 const fy={mann:.88,kvinne:.88,gutt:.84,jente:.85}[kind]*k,R=kid?.17*k*1.1:.125,tip={mann:rod([0,1.14*k,-.02],[0,1.5,-.2],.1,.012),kvinne:ball(0,1.0,-.03,.15),gutt:pair(rod([.09*k,1.08*k,-.01],[.26*k,1.42*k,-.02],.09*k,.02)),jente:join(.08,rod([0,1.1*k,0],[.04,1.5*k,-.14],.11*k,.07*k),rod([.04,1.5*k,-.14],[.24,1.3*k,-.3],.07*k,.022))}[kind];
 const cloak=join(.09*k,lathe(p,{fold:.022*k,n:kid?7:9,round:.012,deep:.9}),tip),open=egg(0,fy,.24*k,R*.92,R*1.08,.2*k),C2=cut(.012,cloak,open),half=kind!=='jente';
 add(C,C2,kid?260:300,{half,fine:84,tint:q=>open(...q)<.008?L:C});
 const fc=egg(0,fy-.005,.06*k,R*.98,R*1.1,.115*k);add('#eec4a2',fc,70);add('#dba083',egg(0,fy-R*.12,.175*k,R*.13,R*.15,.02*k),16);
 for(const e of[1,-1])add(INK,egg(e*R*.38,fy+R*.14,surf(fc,R*.38,fy+R*.14),R*.11,R*.19,.012),24,{half:false});
 add(T,both(.002,grow(cloak,.016),zig(kid?8:11,.05*k,.17*k)),420,{half:false,fine:90});
 if(kind==='mann')add('#e9e2d2',join(.05,rod([0,fy-.1,.15],[0,.42,.27],.1,.015),pair(rod([.02,fy-.05,.16],[.09,fy-.09,.15],.03,.014))),90);
 if(kind==='kvinne'){for(const e of[1,-1]){for(let i=0;i<6;i++)add('#e2a64a',ball(e*(.085+.008*i),fy-.14-i*.062,.165+i*.012,.04-.002*i),18,{half:false});add(T,ball(e*.13,fy-.52,.245,.026),14,{half:false})}
  add(T,both(.002,grow(cloak,.018),(x,y,z)=>Math.max(Math.abs(Math.hypot(x,(y-fy)*.86)-R*1.02)-.02,.02-z)),110)}
 if(kind==='gutt')for(const e of[1,-1])add(T,ball(e*.28*k,1.45*k,-.02,.05*k),24,{half:false});
 if(kind==='jente')add(T,ball(.25,1.27*k,-.31,.06),30,{half:false});
 if(kind!=='kvinne')add('#e3b04b',lathe([[.045*k,-.008],[.045*k,.008]],{round:.006}),0);
 P.pop&&P.at(-1).n===0&&P.pop();
 return{parts:P,top:1.4*k,piv:{}}};
M.kapper.hest=()=>{const{P,add}=kit(),C='#6b3f7d',T='#f0c35a';
 const cloth=join(.1,drape([[.25,.16],[.225,.45],[.2,.72],[.1,.9]],.27,{fold:.02,n:12,round:.014}),rod([0,.76,.28],[0,1.16,.52],.17,.125),rod([0,1.18,.5],[0,1.06,.72],.125,.1)),ears=pair(rod([.07,1.24,.48],[.1,1.42,.47],.04,.008));
 add(C,join(.03,cut(.01,cloth,pair(ball(.13,1.16,.6,.045))),ears),420,{fine:90});
 add(T,both(.002,grow(cloth,.016),(x,y,z)=>{const t=Math.abs(((z*6+20)%1)*2-1);return Math.max((y-mix(.2,.33,Math.abs(z)<.3?t:Math.abs((Math.atan2(x,z)*2.4+20)%1*2-1)))*.75)}),330,{half:false,fine:90});
 add('#d9cbb4',join(.03,rod([0,1.1,.62],[0,.99,.86],.085,.068)),70);add(INK,pair(egg(.045,1.0,.915,.012,.018,.012)),16);
 for(const e of[1,-1]){add(INK,egg(e*.118,1.165,.61,.015,.03,.024),24,{half:false});add(T,box(e*.0,1.27,.6,.0,.0,.0,0),0);P.pop();for(const z of[.36,-.36])add('#d9cbb4',lathe([[.075,.006],[.058,.1],[.05,.3]],{x:e*.12,z,round:.008}),34,{half:false,limb:z>0?(e>0?FR:FL):(e>0?BR:BL)})}
 add('#d9cbb4',join(.04,rod([0,.8,-.44],[0,.6,-.6],.04,.07),rod([0,.6,-.6],[0,.2,-.56],.07,.015)),70,{limb:TAIL});
 add(T,both(.002,grow(cloth,.02),(x,y,z)=>Math.abs((y-1.02)*.5+(z-.42)*.87)-.022),70);
 return{parts:P,top:1.4,piv:{[TAIL]:[0,.8,-.44],[FR]:[.12,.5,.36],[FL]:[-.12,.5,.36],[BR]:[.12,.5,-.36],[BL]:[-.12,.5,-.36]}}};

// ---------------------------------------------------------------- long legs
M.langbein=kind=>{const{P,add}=kit(),A={mann:{L:.86,sy:1.3,sx:.2,arm:.62},kvinne:{L:.8,sy:1.28,sx:.1,arm:.56},gutt:{L:.52,sy:.8,sx:.1,arm:.42},jente:{L:.5,sy:.76,sx:.075,arm:.36}}[kind],skin='#f2cfb8',kid=kind==='gutt'||kind==='jente';
 const c={mann:['#35304a','#c9962f','#201b2b'],kvinne:['#2f5d50','#d98d84','#1f2f2b'],gutt:['#c9962f','#6d7f8c','#3a3346'],jente:['#cf6f63','#f0e3c8','#4a2f33']}[kind];
 for(const e of[1,-1]){const x=e*(kid?.05:.062),l=e>0?LEGR:LEGL,leg=join(.01,rod([x,A.L+.03,0],[x,.05,0],.03,.017));
  if(kind==='jente'||kind==='gutt'){const n=8;for(let i=0;i<n;i++)add(i%2?c[1]:c[2],slab(grow(leg,.004),A.L*i/n,A.L*(i+1)/n+.004),18,{limb:l,half:false})}
  else add(kind==='mann'?'#8b8474':'#e9ddc6',leg,72,{limb:l,half:false});
  add(c[2],cut(.006,join(.03,egg(x,.03,.04,.034,.035,.07),rod([x,.025,.08],[x+e*.01,.035,.19],.028,.006)),(a,y)=>y-.003),50,{limb:l,half:false})}
 let coat,ny,hr;
 if(kind==='mann'){coat=join(.04,lathe([[.12,.7],[.105,.9],[.17,1.16],[.235,1.29],[.06,1.36]],{deep:.6,round:.012}),(x,y,z)=>1);add(c[0],coat,130);
  for(const e of[1,-1])add(c[0],join(.02,rod([e*.07,.86,-.05],[e*.12,.42,-.13],.055,.012)),40,{half:false});
  add('#e9ddc6',both(.003,grow(coat,.012),(x,y,z)=>Math.max(Math.abs(x)-(y-.98)*.28,-z,.98-y)),40);add('#a83a34',join(.01,ball(0,1.31,.135,.026),pair(rod([.01,1.31,.135],[.08,1.31,.13],.012,.034))),40);ny=1.36;hr=.082}
 if(kind==='kvinne'){coat=join(.02,lathe([[.4,.16],[.36,.3],[.2,.62],[.058,.86]],{fold:.03,n:10,round:.012}),lathe([[.058,.84],[.075,.98],[.115,1.2],[.09,1.28],[.03,1.32]],{deep:.75,round:.01}));add(c[0],coat,300,{fine:84});
  add(c[1],both(.002,grow(coat,.014),zig(10,.42,.26)),0);P.pop();add(c[1],slab(grow(coat,.026),.165,.215),200,{half:false,fine:90});add(c[1],slab(grow(coat,.026),.255,.285),180,{half:false,fine:90});add(c[1],slab(grow(coat,.014),.85,.9),36);ny=1.32;hr=.078}
 if(kind==='gutt'){coat=join(.03,lathe([[.115,.48],[.14,.55],[.12,.74],[.05,.83]],{round:.014,deep:.85}));add(c[0],coat,90);for(const y of[.55,.63,.71])add('#8a3f3a',slab(grow(coat,.011),y-.013,y+.013),44);ny=.83;hr=.085}
 if(kind==='jente'){coat=lathe([[.26,.36],[.05,.76],[.03,.8]],{fold:.018,n:7,round:.012});add(c[0],coat,130);add(c[1],lathe([[.12,.7],[.04,.8]],{round:.008}),44);ny=.8;hr=.08}
 // thin arms that hang down to the knees, and large hands
 for(const e of[1,-1]){const l=e>0?ARMR:ARML,y=A.sy-.05,a=[e*A.sx,y,0],b=[e*(A.sx+(kind==='mann'?.1:.075)),y-A.arm*.48,-.03],d=[e*(A.sx+(kind==='kvinne'?.17:.085)),y-A.arm,.05];
  add(c[0],join(.01,rod(a,b,kind==='mann'?.04:.03,.022),rod(b,d,.022,.024)),60,{limb:l,half:false});add(skin,join(.02,egg(d[0],d[1]-.045,d[2]+.008,.022,.05,.03),rod([d[0],d[1]-.03,d[2]+.02],[d[0]-e*.01,d[1]-.07,d[2]+.055],.01,.008)),40,{limb:l,half:false})}
 // a small head far up, all nose
 const H={limb:HEAD},nk=kid?.06:kind==='kvinne'?.17:.07,hy=ny+nk+hr*1.1,skull=egg(0,hy,0,hr*.86,hr*1.28,hr*.95);
 add(skin,join(.02,skull,rod([0,ny-.04,0],[0,hy,0],hr*.32),pair(egg(hr*.86,hy-.005,-.01,.012,.03,.018))),120,H);
 add(kind==='mann'?'#d9705f':'#e8a08c',join(.01,rod([0,hy+hr*.25,hr*.8],[0,hy-hr*.25,hr*(kind==='mann'?2.1:1.55)],hr*.16,hr*(kind==='mann'?.36:.2))),44,H);
 for(const e of[1,-1])add(INK,egg(e*hr*.36,hy+hr*.38,surf(skull,hr*.36,hy+hr*.38),.0085,.0125,.007),20,{limb:HEAD,half:false});
 if(kind==='mann'){add(INK,pair(join(.01,rod([.01,hy-hr*.52,hr*.98],[.075,hy-hr*.62,hr*.85],.02,.016),rod([.075,hy-hr*.62,hr*.85],[.135,hy-hr*.2,hr*.7],.016,.004))),60,H);
  add(c[2],lathe([[.135,hy+hr*.75],[.135,hy+hr*.8]],{round:.008,tilt:-.08}),54,H);add(c[2],lathe([[.076,hy+hr*.8],[.07,hy+hr*2.4],[.092,hy+hr*3.9]],{round:.008,tilt:-.08}),50,H);add(c[1],lathe([[.081,hy+hr*.95],[.08,hy+hr*1.35]],{round:.008,tilt:-.08}),40,H)}
 if(kind==='kvinne'){add('#7b3426',join(.03,cut(.008,both(.01,grow(skull,.018),(x,y)=>hy-hr*.4-y),egg(0,hy-hr*.1,hr*1.1,hr*.7,hr*1.05,hr*.8)),ball(0,hy+hr*1.5,-.02,.065),ball(0,hy+hr*2.5,-.03,.05),ball(0,hy+hr*3.25,-.035,.032)),150,H);add(c[1],pair(ball(hr*.95,hy-hr*.62,0,.015)),20,H)}
 if(kind==='gutt'){add(c[1],join(.03,egg(.02,hy+hr*1.15,-.01,hr*1.75,hr*.62,hr*1.6),egg(0,hy+hr*.8,hr*1.25,hr*.9,hr*.18,hr*.6)),70,{limb:HEAD,half:false});add('#9a5a2c',both(.006,grow(skull,.012),(x,y,z)=>Math.max(z-.01,hy-hr*.2-y)),40,H)}
 if(kind==='jente'){add('#3a2320',join(.03,cut(.008,both(.01,grow(skull,.02),(x,y)=>hy-hr*.5-y),egg(0,hy-hr*.1,hr*1.15,hr*.75,hr*.95,hr*.8)),pair(rod([hr*.6,hy+hr*.6,-.02],[hr*2.9,hy+hr*1.3,-.05],.045,.075))),130,H);add(c[0],pair(ball(hr*1.25,hy+hr*.8,-.03,.04)),30,H)}
 return{parts:P,top:hy+hr*2,piv:{[LEGR]:[.06,A.L,0],[LEGL]:[-.06,A.L,0],[ARMR]:[A.sx,A.sy-.05,0],[ARML]:[-A.sx,A.sy-.05,0],[HEAD]:[0,ny,0]}}};
M.langbein.hest=()=>{const{P,add}=kit(),C='#76818f',D='#262530',y=1.18,trunk=join(.1,egg(0,y+.02,.22,.17,.24,.2),egg(0,y+.05,-.02,.11,.12,.26),egg(0,y+.03,-.26,.14,.17,.15)),poll=[0,1.86,.52];
 const legs=(z,b)=>pair(join(.02,rod([.085,y-.06,z],[.085,.62,z+(b?-.06:.02)],b?.075:.055,.03),rod([.085,.62,z+(b?-.06:.02)],[.085,.05,z],.031,.018)));
 const at=[0,y+.12,.28],rig=(x,Y,z)=>Y>y+.1&&z>.15?[HEAD,ss(0,.35,Y-at[1])]:[z>0?(x>0?FR:FL):(x>0?BR:BL),1-ss(.8,1.12,Y)];
 add(C,join(.05,join(.06,trunk,legs(.26,0),legs(-.28,1)),join(.06,rod([0,y+.08,.28],[0,1.6,.52],.115,.06),rod([0,1.6,.52],poll,.06,.055)),join(.02,rod(poll,[0,1.56,.8],.062,.032),pair(rod([.03,1.9,.5],[.045,2.03,.48],.016,.004)))),620,{rig,fine:110,tint:p=>p[1]<.42?D:p[2]>.72&&p[1]>1.4?D:C});
 for(const x of[.085,-.085])for(const z of[.26,-.28])add(D,lathe([[.042,.005],[.026,.075]],{x,z:z+.01,round:.005}),26,{limb:z>0?(x>0?FR:FL):(x>0?BR:BL),half:false});
 for(let i=0;i<9;i++){const t=i/8,q=[0,mix(y+.24,1.9,t),mix(.22,.46,t)-.01+Math.sin(t*3)*.05];add(D,rod(q,[0,q[1]+.07,q[2]-.12],.024,.004),16,{limb:HEAD,half:false,rig:(x,Y)=>[HEAD,ss(0,.35,Y-at[1])]})}
 for(const e of[1,-1])add(INK,egg(e*.05,1.8,.6,.009,.02,.016),20,{limb:HEAD,half:false});
 add(D,join(.03,rod([0,y+.12,-.38],[0,y+.16,-.52],.02,.03),rod([0,y+.16,-.52],[0,.42,-.6],.035,.01)),60,{limb:TAIL});
 add('#a83a34',both(.003,grow(trunk,.02),(x,Y,z)=>Math.max(Math.abs(z)-.12,y-.08-Y)),70);add('#c9962f',both(.003,grow(trunk,.026),(x,Y,z)=>Math.max(Math.abs(Math.abs(z)-.1)-.012,y-.09-Y)),60);
 return{parts:P,top:2,piv:{[HEAD]:at,[TAIL]:[0,y+.12,-.38],...Object.fromEntries([[FR,.085,.26],[FL,-.085,.26],[BR,.085,-.28],[BL,-.085,-.28]].map(([i,x,z])=>[i,[x,1.05,z]]))}}};

// ---------------------------------------------------------------- beans
M.bonner=kind=>{const{P,add}=kit(),kid=kind==='gutt'||kind==='jente',k=kid?.68:1,[C,F,X]={mann:['#4f9d8c','#ffe0c2','#7c5236'],kvinne:['#8a78c9','#ffe3cf','#e2483d'],gutt:['#f3b53f','#ffe0c2','#5da24a'],jente:['#ee7f9b','#ffe6d4','#fff3d6']}[kind],sm={smooth:true};
 const w=kind==='mann'?1.1:1,b=join(.24*k,egg(0,.27*k,0,.27*k*w,.24*k,.245*k*w),egg(0,.62*k,0,.215*k*w,.23*k,.2*k*w));
 add(C,b,320,sm);const fy=.63*k;
 add(F,both(.012,grow(b,.008),egg(0,fy,.25*k,.175*k*w,.165*k,.2*k)),130,sm);
 const e1=(x,y)=>surf(grow(b,.008),x,y),smile=(c,w2,y0)=>add(c,join(.012*k,...[-2,-1,0,1,2].map(i=>ball(i*w2*k,fy+(y0+.006*i*i)*k,e1(i*w2*k,fy+(y0+.006*i*i)*k),.0085*k))),60,{...sm,fine:44});
 for(const e of[1,-1]){const x=e*.09*k,y=fy+.02*k;add(INK,egg(x,y,e1(x,y),.03*k,.043*k,.016*k),50,{half:false,...sm});add('#ffffff',ball(x+.009*k,y+.016*k,e1(x,y)+.013*k,.0095*k),16,{half:false,...sm});
  add('#ff9d8d',egg(e*.138*k,fy-.045*k,e1(e*.138*k,fy-.045*k)-.006,.03*k,.02*k,.014*k),24,{half:false,...sm});
  const l=e>0?LEGR:LEGL,a=e>0?ARMR:ARML;add(X==='#fff3d6'?'#c9546f':'#6b4a3a',cut(.006,join(.03*k,rod([e*.11*k,.14*k,0],[e*.11*k,.05*k,.01],.06*k),egg(e*.115*k,.035*k,.035*k,.07*k,.05*k,.095*k)),(q,y)=>y-.003),70,{limb:l,half:false,...sm});
  add(C,rod([e*.2*k*w,.45*k,0],[e*.335*k*w,.32*k,.05*k],.055*k,.06*k),70,{limb:a,half:false,...sm});add(F,ball(e*.36*k*w,.295*k,.06*k,.052*k),40,{limb:a,half:false,...sm})}
 if(kind==='mann'){add(X,join(.012,pair(join(.02,rod([.018,fy-.06,e1(0,fy-.06)+.004],[.085,fy-.085,e1(.085,fy-.085)+.004],.026,.024),rod([.085,fy-.085,e1(.085,fy-.085)+.004],[.15,fy-.045,e1(.15,fy-.045)+.004],.024,.005)))),80,sm); // an acorn's cap
  add('#8a5a34',(q=>(x,y,z)=>q(x,y,z)-.006*Math.sin(x*70)*Math.sin(z*70))(join(.02,cut(.02,egg(0,.79,-.01,.255,.15,.24),(x,y)=>y-.77),lathe([[.25,.765],[.25,.78]],{round:.016}))),150,sm);add('#5a3a22',rod([0,.92,-.01],[.03,1.03,-.03],.024,.03),30,{half:false,...sm})}
 if(kind==='kvinne'){const cap=join(.03,cut(.03,egg(0,.76,0,.36,.25,.36),(x,y)=>y-.78));add(X,cap,170,sm);add('#f7e6cf',lathe([[.33,.765],[.2,.78]],{round:.012}),60,sm);for(const[a,t,r]of[[.3,.35,.06],[1.5,.55,.05],[2.8,.4,.065],[4.1,.6,.045],[5.2,.42,.058],[.9,1.15,.05],[3.6,1.2,.05]]){const x=Math.sin(a)*.36*Math.cos(t),z=Math.cos(a)*.36*Math.cos(t),y=.76+.25*Math.sin(t);add('#fff6e6',both(.004,grow(cap,.014),ball(x,y,z,r)),44,{half:false,...sm})}
  smile('#b5322f',.016,-.09)}
 if(kind==='gutt'){add(X,join(.012,rod([0,.82*k,0],[.01,1.0*k,0],.016,.012),(x,y,z)=>{const f=(s,l)=>{const a=(x-s*.09*l)*.86+s*(y-1.04*k)*.5,b2=-(x-s*.09*l)*s*.5+(y-1.04*k)*.86;return egg(0,0,0,.09*l,.02,.05*l)(a,b2,z)};return Math.min(f(1,1),f(-1,.8))}),110,{half:false,...sm});add(INK,both(.003,grow(b,.013),egg(0,fy-.07*k,.2,.032*k,.026*k,.1)),24,sm)}
 if(kind==='jente'){const petals=Array.from({length:9},(_,i)=>{const a=i/9*Math.PI*2;return egg(Math.sin(a)*.2*k,fy+Math.cos(a)*.2*k,.085*k,.075*k,.075*k,.03*k)});add(X,join(.01,...petals),240,sm);add(C,both(.004,grow(b,.02),egg(0,fy,.25*k,.19*k,.18*k,.17*k)),0);P.pop();smile('#c9546f',.014,-.085)}
 return{parts:P,top:(kid?1:1)*k,piv:{[LEGR]:[.11*k,.17*k,0],[LEGL]:[-.11*k,.17*k,0],[ARMR]:[.2*k,.45*k,0],[ARML]:[-.2*k,.45*k,0]}}};
M.bonner.hest=()=>{const{P,add}=kit(),C='#d98e5f',sm={smooth:true},b=join(.26,egg(0,.42,-.12,.29,.27,.4),egg(0,.68,.32,.22,.25,.22)),sn=egg(0,.6,.56,.175,.145,.13);
 add(C,join(.03,b,pair(egg(.13,.94,.3,.045,.09,.03))),420,{...sm,fine:80});add('#ffe3cf',sn,120,sm);add('#a8604a',pair(egg(.065,.63,.677,.02,.03,.014)),30,sm);add('#a8604a',both(.003,grow(sn,.006),(x,y,z)=>Math.max(Math.abs(y-.535-x*x*3)-.009,Math.abs(x)-.085,-z)),36,sm);
 for(const e of[1,-1]){const z=surf((a,q,c)=>b(a,q,c),e*.13,.79);add(INK,egg(e*.13,.79,z,.028,.042,.018),50,{half:false,...sm});add('#ffffff',ball(e*.13+.009,.806,z+.014,.0095),16,{half:false,...sm});
  for(const z2 of[.17,-.36]){const l=z2>0?(e>0?FR:FL):(e>0?BR:BL);add(C,rod([e*.16,.26,z2],[e*.16,.08,z2],.09,.085),60,{limb:l,half:false,...sm});add('#7c4a38',lathe([[.092,.01],[.092,.075]],{x:e*.16,z:z2,round:.016}),44,{limb:l,half:false,...sm})}}
 const cr='#fff0d2';add(cr,join(.03,ball(0,.95,.36,.095),ball(.05,.9,.45,.065),ball(-.045,.98,.24,.09),ball(0,.92,.13,.1),ball(.02,.82,.03,.095)),170,{half:false,...sm});
 add(cr,join(.04,ball(0,.55,-.53,.09),ball(0,.48,-.62,.1),ball(0,.37,-.64,.07)),90,{...sm,limb:TAIL});
 for(const[x,y,z,r]of[[.24,.5,-.2,.07],[.2,.6,-.32,.05],[-.26,.45,-.05,.06],[-.22,.56,-.3,.07],[.26,.4,-.02,.045]])add('#f2bb8f',both(.004,grow(b,.007),ball(x,y,z,r)),24,{half:false,...sm});
 return{parts:P,top:1.1,piv:{[TAIL]:[0,.55,-.5],[FR]:[.16,.28,.17],[FL]:[-.16,.28,.17],[BR]:[.16,.28,-.36],[BL]:[-.16,.28,-.36]}}};

// ---------------------------------------------------------------- blocks, painted
M.klosser=kind=>{const{P,add}=kit(),RED='#c43a2a',BLU='#24507a',YEL='#eab43a',WHT='#f4ead6',GRN='#3f7a4e',WD='#dfae79',K='#2a2422',kid=kind==='gutt'||kind==='jente';
 const eyes=(y,x,z,s)=>{for(const e of[1,-1])add(K,cube(e*x,y,z,s*.8,s*1.1,.008,.002),12,{limb:HEAD,half:false})};
 const legs=(x,h,w,d,c)=>{for(const e of[1,-1]){const l=e>0?LEGR:LEGL;add(c,wedge(e*x,.07,h,0,w,w,d,d,.004),12,{limb:l,half:false});add(K,wedge(e*x,.0,.085,.025,w*1.12,w*1.08,d*1.45,d*1.25,.004),12,{limb:l,half:false})}};
 const arms=(x,y,len,w,c,hand=WD)=>{for(const e of[1,-1]){const l=e>0?ARMR:ARML;add(c,wedge(e*x,y-len,y,0,w*1.05,w*.95,w*1.2,w*1.1,.004),14,{limb:l,half:false});add(hand,cube(e*x,y-len-w*.7,.012,w*.92,w*.85,w*1.05,.004),12,{limb:l,half:false})}};
 let piv={},top;
 if(kind==='mann'){legs(.095,.28,.072,.08,BLU);const t=wedge(0,.25,.74,0,.17,.3,.125,.16,.006);add(RED,t,20);add(WHT,wedge(0,.33,.39,0,.187,.2,.142,.146,.003),14);add(YEL,cube(0,.36,.145,.045,.045,.012,.003),12);
  for(const e of[1,-1])add(YEL,both(.001,grow(t,.008),(x,y,z)=>Math.max(Math.abs(x*e-.13-(y-.6)*.25)-.022,-z,.39-y)),40,{half:false});
  arms(.362,.72,.36,.07,RED);add(WD,wedge(0,.7,1.0,.02,.125,.13,.125,.125,.006),16,{limb:HEAD});add('#7b4322',wedge(0,.5,.86,.115,.085,.15,.045,.075,.006),18,{limb:HEAD});add('#7b4322',wedge(0,.72,1.0,-.07,.142,.142,.08,.08,.004),14,{limb:HEAD});add(WD,cube(0,.885,.165,.028,.045,.035,.004),12,{limb:HEAD});eyes(.93,.065,.149,.017);
  add(K,wedge(0,.98,1.03,.0,.21,.21,.21,.21,.004),14,{limb:HEAD});add(K,wedge(0,1.02,1.17,.0,.135,.115,.135,.115,.004),14,{limb:HEAD});add(RED,wedge(0,1.025,1.07,.0,.142,.14,.142,.14,.003),14,{limb:HEAD});piv={y:.27,x:.095,ay:.7,ax:.36,hy:.72};top=1.1}
 if(kind==='kvinne'){const d=wedge(0,.0,.6,0,.31,.12,.26,.1,.006);add(BLU,d,20);for(const[y,h,c]of[[.03,.022,YEL],[.1,.034,WHT],[.17,.02,RED]])add(c,d.band(y-h,y+h,.01),22);
  for(let i=-2;i<=2;i++)add(RED,both(.001,grow(d,.014),(x,y,z)=>Math.max(Math.abs(x-i*.105)+Math.abs(y-.1)-.036,-z)),30,{half:false});
  add(WHT,wedge(0,.56,.78,0,.115,.165,.095,.11,.006),16);add(RED,both(.001,grow(wedge(0,.56,.78,0,.115,.165,.095,.11,.006),.01),(x,y,z)=>Math.max(.06-Math.abs(x),y-.79)),60);add(YEL,wedge(0,.575,.615,0,.13,.133,.112,.113,.003),14);arms(.225,.76,.34,.052,WHT);
  add(WD,wedge(0,.78,1.04,.01,.1,.12,.11,.115,.006),16,{limb:HEAD});add(YEL,cut(.002,box(0,.93,-.02,.16,.17,.13,.004),box(0,.86,.14,.095,.15,.13)),130,{limb:HEAD});for(const e of[1,-1])add(YEL,cube(e*.185,.83,-.01,.055,.065,.07),14,{limb:HEAD,half:false});add(WD,cube(0,.9,.13,.018,.03,.022,.003),12,{limb:HEAD});eyes(.945,.048,.126,.014);add(RED,cube(0,.845,.12,.026,.01,.008,.002),12,{limb:HEAD});piv={y:.2,x:.1,ay:.74,ax:.22,hy:.78};top=1.05}
 if(kind==='gutt'){legs(.055,.15,.045,.05,K);const t=wedge(0,.14,.38,0,.11,.13,.085,.095,.006);add(GRN,t,18);add(YEL,t.band(.17,.2,.008),16);add(YEL,t.band(.23,.26,.008),16);arms(.17,.37,.17,.038,GRN);
  add(WD,cube(0,.55,.01,.17,.165,.16,.006),18,{limb:HEAD});add(RED,wedge(0,.64,.77,-.005,.186,.165,.178,.155,.006),16,{limb:HEAD});add(RED,cube(0,.665,.215,.15,.014,.07,.004),12,{limb:HEAD});add(WD,cube(0,.525,.18,.024,.032,.024,.003),12,{limb:HEAD});eyes(.575,.08,.171,.022);piv={y:.15,x:.055,ay:.36,ax:.16,hy:.39};top=.78}
 if(kind==='jente'){const d=wedge(0,.0,.37,0,.2,.09,.17,.08,.006);add(YEL,d,18);add(RED,d.band(.03,.075,.01),20);add(GRN,d.band(.11,.135,.01),18);arms(.145,.36,.17,.034,WHT);
  add(WD,cube(0,.53,.01,.155,.155,.15,.006),18,{limb:HEAD});add('#a3451f',cut(.002,box(0,.56,-.015,.178,.165,.165,.004),box(0,.49,.16,.125,.15,.12)),130,{limb:HEAD});
  for(const e of[1,-1])for(let i=0;i<3;i++)add(i===2?RED:'#a3451f',cube(e*(.212+i*.07),.55-i*.012,-.01,.036-(i===2?.006:0),.036,.036,.004),12,{limb:HEAD,half:false});add(WD,cube(0,.51,.168,.018,.024,.018,.003),12,{limb:HEAD});eyes(.55,.068,.161,.02);add(RED,cube(0,.455,.162,.03,.01,.006,.002),12,{limb:HEAD});piv={y:.1,x:.06,ay:.35,ax:.14,hy:.38};top=.75}
 return{parts:P,top,piv:{[LEGR]:[piv.x,piv.y,0],[LEGL]:[-piv.x,piv.y,0],[ARMR]:[piv.ax,piv.ay,0],[ARML]:[-piv.ax,piv.ay,0],[HEAD]:[0,piv.hy,0]}}};
M.klosser.hest=()=>{const{P,add}=kit(),RED='#c43a2a',BLU='#24507a',YEL='#eab43a',WHT='#f4ead6',GRN='#3f7a4e',K='#2a2422';
 const body=plank([[-.4,.38],[-.2,.4],[.18,.4],[.36,.36],[.44,.62],[.44,.86],[.6,.8],[.7,.72],[.76,.82],[.62,1.06],[.46,1.24],[.42,1.33],[.34,1.24],[.18,1.1],[.08,.86],[-.1,.78],[-.36,.82],[-.47,.7],[-.48,.5]],.17,.03);
 add(RED,body,150);for(const e of[1,-1])for(const z of[.27,-.36]){const l=z>0?(e>0?FR:FL):(e>0?BR:BL);add(RED,wedge(e*.1,.1,.5,z,.062,.068,.075,.1,.006),16,{limb:l,half:false});add(K,wedge(e*.1,0,.11,z+.01,.072,.066,.088,.08,.004),12,{limb:l,half:false})}
 const paint=(c,r,f,n)=>add(c,both(.001,grow(body,r),f),n*2.6,{fine:120});
 paint(BLU,.012,(x,y,z)=>Math.max(Math.abs(z+.12)-.17+(.78-y)*.18,.5-y),44);paint(YEL,.018,(x,y,z)=>Math.max(Math.abs(Math.abs(z+.12)-.15+(.78-y)*.18)-.016,.5-y),50);
 for(const[z,y,r,c]of[[-.12,.63,.075,WHT],[.3,.68,.06,YEL],[-.38,.64,.05,YEL]]){paint(c,.022,(a,b,q)=>{const t=Math.atan2(b-y,q-z);return Math.hypot(b-y,q-z)-r*(.72+.28*Math.cos(t*6))},70);paint(c===WHT?RED:GRN,.027,(a,b,q)=>Math.hypot(b-y,q-z)-r*.3,14)}
 paint(YEL,.016,(x,y,z)=>Math.abs((z-.6)*.9+(y-.93)*-.35)-.02+(y<.7||z<.45?1:0),30);
 for(let i=0;i<5;i++){const t=i/4,z=mix(.1,.36,t),y=mix(.92,1.27,t);add(K,cube(0,y,z-.02,.05,.06,.045,.006),14,{half:true})}
 for(const e of[1,-1]){add(WHT,cube(e*.172,1.07,.52,.006,.034,.034,.002),12,{half:false});add(K,cube(e*.18,1.07,.525,.006,.018,.018,.002),12,{half:false})}
 add(K,wedge(0,.26,.74,-.52,.05,.05,.05,.04,.006),16,{limb:TAIL});
 return{parts:P,top:1.3,piv:{[TAIL]:[0,.72,-.48],[FR]:[.1,.45,.27],[FL]:[-.1,.45,.27],[BR]:[.1,.45,-.36],[BL]:[-.1,.45,-.36]}}};

// ---------------------------------------------------------------- animals in clothes
M.dyr=kind=>{const{P,add}=kit(),H={limb:HEAD};
 const A={mann:{f:'#55555c',b:.24,L:.17,by:.42,sy:.68,cl:'#476b3c',cl2:'#d9a441',hy:.86,foot:.075},kvinne:{f:'#d86f2b',b:.17,L:.2,by:.42,sy:.72,cl:'#2f5f80',cl2:'#f1e2c4',hy:.9,foot:.055},gutt:{f:'#b08a63',b:.125,L:.14,by:.27,sy:.42,cl:'#b8402f',cl2:'#f1e2c4',hy:.55,foot:.06},jente:{f:'#a9adb8',b:.125,L:.07,by:.2,sy:.35,cl:'#e2b23f',cl2:'#ffffff',hy:.46,foot:.045}}[kind];
 const kid=kind==='gutt'||kind==='jente',t=kid?.6:1,dark=kind==='kvinne'?'#3a2a28':kind==='mann'?'#2c2b30':A.f;
 for(const e of[1,-1]){const l=e>0?LEGR:LEGL,a=e>0?ARMR:ARML,x=e*A.b*.48;
  add(dark,cut(.006,join(.03,rod([x,A.L+.03,0],[x,.05,-.005],.055*t+.01,.04*t+.005),egg(x,.035,A.foot*.7,A.foot*.8,.045,A.foot*(kind==='gutt'?2:1.5))),(q,y)=>y-.003),56,{limb:l,half:false});
  const s=[e*A.b*.78,A.sy-.07*t,0],w=[e*(A.b+.09*t),A.sy-.31*t,.07*t];add(kind==='mann'?'#e9dcc0':A.cl,rod(s,[mix(s[0],w[0],.8),mix(s[1],w[1],.8),w[2]*.6],.056*t+.004,.05*t+.004),44,{limb:a,half:false});add(dark,join(.01,egg(w[0],w[1],w[2],.046*t+.006,.055*t+.004,.05*t+.006)),36,{limb:a,half:false})}
 const long=kind==='kvinne'||kind==='jente',body=long?lathe([[A.b*1.5,A.L*.5],[A.b*1.15,A.by*.75],[A.b*.86,A.by+.06*t],[A.b*.85,A.sy-.1*t],[A.b*.4,A.sy]],{fold:.015*t,n:7,round:.012}):join(.06,egg(0,A.by,0,A.b,A.by-A.L+.05,A.b*.92),ball(0,A.sy-.1*t,0,A.b*.68));
 add(kind==='mann'?'#e9dcc0':A.cl,body,150);
 if(kind==='mann'){add(A.cl,both(.004,grow(body,.018),(x,y,z)=>Math.max(z>0?.035+(y-.36)*.22-Math.abs(x):-1,A.L+.05-y,y-.66)),120);for(const y of[.36,.45])add(A.cl2,ball(.055,y,.235,.016),14,{half:false});add('#5a4334',slab(grow(body,.014),A.L-.02,A.L+.075),50);add('#b8402f',join(.01,ball(0,.69,.17,.03),pair(rod([.01,.69,.17],[.09,.7,.16],.014,.036))),44)}
 if(kind==='kvinne'){add(A.cl2,both(.004,grow(body,.016),(x,y,z)=>Math.max(Math.abs(x)-.13+(y-.2)*.12,-z,y-.49,.13-y)),70);add('#b8402f',join(.02,lathe([[.2,.6],[.09,.73]],{round:.012}),rod([0,.64,.14],[0,.55,.17],.04,.012)),70)}
 if(kind==='gutt'){add(A.cl2,slab(grow(body,.012),.24,.27),40);add('#3f6a86',join(.02,lathe([[.095,.41],[.075,.44]],{round:.018}),rod([.05,.41,.08],[.09,.27,.13],.022,.028)),60,{half:false})}
 if(kind==='jente')for(const[x,y]of[[.05,.12],[-.07,.17],[0,.2],[.09,.2],[-.02,.1]])add(A.cl2,both(.003,grow(body,.008),ball(x,y,surf(body,x,y),.03)),16,{half:false});
 // heads
 const y=A.hy;
 if(kind==='mann'){const h=join(.07,egg(0,y,-.01,.17,.15,.155),rod([0,y-.02,.09],[0,y-.065,.25],.095,.05));add('#f3efe4',join(.015,h,pair(ball(.135,y+.12,-.02,.045))),260,{limb:HEAD,tint:p=>{const x=Math.abs(p[0]);if(p[1]>y+.105&&x>.09)return'#2c2b30';return x>.034&&x<.1&&p[1]>y-.075&&p[2]>-.03||p[2]<-.06?'#2c2b30':'#f3efe4'}});add(INK,ball(0,y-.045,.297,.03),24,H);for(const e of[1,-1])add('#ffffff',ball(e*.075,y+.03,surf(h,.075,y+.03)-.003,.0125),16,{limb:HEAD,half:false});for(const e of[1,-1])add(INK,ball(e*.075,y+.03,surf(h,.075,y+.03)+.006,.008),12,{limb:HEAD,half:false});
  add('#c9a24a',lathe([[.23,y+.125],[.23,y+.13]],{round:.009}),50,H);add('#c9a24a',lathe([[.125,y+.13],[.1,y+.23]],{round:.012}),50,H)}
 if(kind==='kvinne'){const h=join(.06,egg(0,y,-.01,.15,.125,.13),rod([0,y-.02,.07],[0,y-.06,.27],.085,.022));add(A.f,join(.02,h,pair(rod([.09,y+.08,-.02],[.135,y+.25,-.03],.055,.01))),280,{limb:HEAD,tint:p=>p[1]>y+.185?'#3a2a28':p[1]<y-.028-Math.max(0,.09-Math.abs(p[0]))*.3&&p[2]>0?'#f7efe0':A.f});add(INK,ball(0,y-.05,.285,.023),24,H);for(const e of[1,-1])add(INK,egg(e*.068,y+.02,surf(h,.068,y+.02)-.002,.013,.019,.01),20,{limb:HEAD,half:false});
  add(A.f,join(.06,rod([0,.3,-.16],[.12,.34,-.4],.05,.115),rod([.12,.34,-.4],[.2,.62,-.52],.115,.1),rod([.2,.62,-.52],[.17,.84,-.5],.1,.015)),150,{limb:TAIL,half:false,tint:p=>p[1]>.66?'#f7efe0':A.f})}
 if(kind==='gutt'){const h=join(.04,egg(0,y,0,.115,.11,.115),egg(0,y-.035,.07,.075,.062,.07));add(A.f,h,130,H);for(const e of[1,-1]){const tip=e>0?[.12,y+.42,-.05]:[-.2,y+.27,.05],m=e>0?[.075,y+.25,-.04]:[-.075,y+.3,-.04];add(A.f,join(.02,rod([e*.045,y+.07,-.02],m,.032,.045),rod(m,tip,.045,.014)),50,{limb:HEAD,half:false})}
  add('#f7efe0',egg(0,y-.05,.115,.045,.032,.035),24,H);add('#c9706a',ball(0,y-.022,.148,.014),14,H);add('#ffffff',box(0,y-.083,.135,.014,.016,.006,.002),12,H);for(const e of[1,-1])add(INK,egg(e*.062,y+.02,surf(h,.062,y+.02)-.002,.015,.022,.01),22,{limb:HEAD,half:false});add('#f7efe0',ball(0,.22,-.15,.055),30,{limb:TAIL})}
 if(kind==='jente'){const h=join(.04,egg(0,y,0,.105,.1,.105),rod([0,y-.02,.06],[0,y-.04,.16],.065,.018));add(A.f,h,120,H);add(A.f,pair(egg(.125,y+.105,-.02,.095,.095,.02)),60,H);add('#eeb0ab',pair(egg(.125,y+.105,-.006,.068,.068,.015)),40,H);add('#e08a86',ball(0,y-.035,.172,.018),16,H);for(const e of[1,-1])add(INK,ball(e*.052,y+.022,surf(h,.052,y+.022)-.002,.0155),20,{limb:HEAD,half:false});add('#b8402f',pair(join(.006,ball(.0,y+.125,.02,.018),egg(.045,y+.135,.02,.034,.026,.014))),36,H);
  add('#e0a39d',join(.02,rod([0,.1,-.14],[.08,.06,-.3],.02,.016),rod([.08,.06,-.3],[.2,.12,-.4],.016,.013),rod([.2,.12,-.4],[.22,.28,-.42],.013,.006)),50,{limb:TAIL,half:false})}
 return{parts:P,top:y+.25,piv:{[LEGR]:[A.b*.48,A.L+.02,0],[LEGL]:[-A.b*.48,A.L+.02,0],[ARMR]:[A.b*.78,A.sy-.07*t,0],[ARML]:[-A.b*.78,A.sy-.07*t,0],[HEAD]:[0,A.sy,0],[TAIL]:[0,A.L+.1*t,-.14*t]}}};
M.dyr.hest=()=>{const{P,add}=kit(),C='#5b3a2a',M1='#e9c98f'; // small, with hair down to the ground
 const b=join(.12,egg(0,.5,.2,.24,.25,.24),egg(0,.48,-.02,.24,.23,.34),egg(0,.5,-.26,.24,.25,.23),rod([0,.6,.28],[0,.84,.5],.19,.15)),hd=join(.05,rod([0,.88,.5],[0,.7,.76],.135,.09));
 add(C,join(.04,b,hd,pair(rod([.09,1.0,.46],[.13,1.13,.45],.035,.01))),380,{fine:76,tint:p=>p[2]>.74?'#c9a184':C});
 const locks=[];for(let i=0;i<9;i++){const z=mix(-.42,.34,i/8),l=.13+.04*Math.sin(i*2.1);locks.push(rod([.2,.42,z],[.235,l,z+.03*Math.sin(i*3)],.06,.012))}
 add('#6b4632',pair(join(.015,...locks)),240,{fine:76});
 for(const e of[1,-1])for(const z of[.24,-.28]){const l=z>0?(e>0?FR:FL):(e>0?BR:BL);add(C,rod([e*.12,.36,z],[e*.12,.1,z],.075,.06),30,{limb:l,half:false});add(M1,lathe([[.115,.045],[.07,.2]],{x:e*.12,z,fold:.014,n:6,round:.012}),50,{limb:l,half:false});add('#2f2420',lathe([[.09,.005],[.08,.06]],{x:e*.12,z:z+.015,round:.008}),24,{limb:l,half:false})}
 const mane=[];for(let i=0;i<8;i++){const t=i/7,c=[0,mix(.78,1.03,t),mix(.12,.42,t)];for(const e of[1,-1])mane.push(rod(c,[e*.23,c[1]-.34+.05*Math.sin(i*2+e),c[2]+.07],.062,.012))}
 add(M1,join(.018,...mane),330,{half:false,fine:80,limb:HEAD});add(M1,join(.012,...[-.1,-.05,0,.05,.1].map((x,i)=>rod([x*.6,1.03,.5],[x*1.15,.79+.03*(i%2),.735],.05,.014))),120,{limb:HEAD,half:false});
 add(INK,pair(egg(.045,.7,.845,.014,.02,.01)),16,H=>0);P.at(-1).limb=HEAD;
 add(M1,join(.05,rod([0,.66,-.46],[0,.5,-.56],.05,.09),rod([0,.5,-.56],[0,.08,-.56],.09,.03)),100,{limb:TAIL});
 for(const e of[1,-1])add('#b8915a',box(e*.27,.52,-.06,.07,.1,.11,.03),30,{half:false});add('#476b3c',both(.004,grow(b,.022),(x,y,z)=>Math.max(Math.abs(z+.06)-.1,.5-y)),60);add('#d9a441',join(.02,rod([-.16,.79,-.06],[.16,.79,-.06],.06)),40);
 return{parts:P,top:1.15,piv:{[HEAD]:[0,.7,.25],[TAIL]:[0,.66,-.46],[FR]:[.12,.36,.24],[FL]:[-.12,.36,.24],[BR]:[.12,.36,-.28],[BL]:[-.12,.36,-.28]}}};

const name=process.argv[2],LEVELS=[.5,1,1.8],out={};
for(const kind of['mann','kvinne','gutt','jente','hest']){
  const m=kind==='hest'?M[name].hest():M[name](kind),levels=LEVELS.map(()=>({p:[],c:[],r:[],w:[],s:[]})),paints=[],no=c=>{const i=paints.indexOf(c);return i<0?paints.push(c)-1:i};
  m.parts.forEach((q,pi)=>{if(q.sdf.mesh){const id=no(q.paint);for(const o of levels)for(const t of q.sdf.mesh){o.c.push(id);for(const v of t){o.p.push(...v.map(a=>Math.round(a*8000)));o.r.push(q.limb);o.w.push(255)}}return}
    const dense=net(q.sdf,q.half,q.fine??(q.n>100?60:34));if(!dense.idx.length){console.log('EMPTY',name,kind,pi,q.paint);return}
    const same=m.parts.filter((o,i)=>i!==pi&&o.limb===q.limb&&!q.rig&&!o.rig);
    LEVELS.forEach((f,li)=>{const o=levels[li];for(const t of facets(dense,Math.max(Math.min(q.n,12),q.n*f),q.half)){const mid=[0,1,2].map(a=>(t[0][a]+t[1][a]+t[2][a])/3);
      if(same.some(s=>[...t,mid].every(v=>s.sdf(...v)<-.006)))continue;
      o.c.push(no(q.tint?q.tint(mid):q.paint));
      for(const v of t){o.p.push(...v.map(a=>Math.round(a*8000)));const[id,w]=q.rig?q.rig(...v):[q.limb,1];o.r.push(id);o.w.push(Math.round(w*255));
        if(q.smooth){const e=.004,F=q.sdf,g=[F(v[0]+e,v[1],v[2])-F(v[0]-e,v[1],v[2]),F(v[0],v[1]+e,v[2])-F(v[0],v[1]-e,v[2]),F(v[0],v[1],v[2]+e)-F(v[0],v[1],v[2]-e)],L=Math.hypot(...g)||1;o.s.push(...g.map(a=>Math.round(a/L*127)))}}}})});
  const b=(A,x)=>Buffer.from(new A(x).buffer).toString('base64');
  out[kind]={top:m.top,piv:m.piv,paints,levels:levels.map(o=>({n:o.c.length,p:b(Int16Array,o.p),c:b(Uint8Array,o.c),r:b(Uint8Array,o.r),w:b(Uint8Array,o.w),...(o.s.length===o.p.length?{s:b(Int8Array,o.s)}:{})}))};
  console.log(name,kind,levels.map(o=>o.c.length).join('/'))}
writeFileSync(new URL(`./out-${name}.json`,import.meta.url),JSON.stringify(out));
