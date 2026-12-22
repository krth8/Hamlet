import { C, N, S } from '../core/grid';
import { NEAR } from '../core/wild';
/** Noise and terrain lookups shared by the shaders */
export const NOISE = `uniform sampler2D uG;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float fb(vec2 p){return vn(p)*.5+vn(p*2.03+7.)*.27+vn(p*4.1+3.)*.15+vn(p*8.3)*.08;}
uniform highp sampler2D uH;uniform sampler2D uM;
float hAt(vec2 w){vec2 u=clamp((w+${(S / 2).toFixed(1)})/${C.toFixed(6)},vec2(0),vec2(${N - 1}.-.001));ivec2 i=ivec2(u);vec2 f=u-vec2(i);return mix(mix(texelFetch(uH,i,0).r,texelFetch(uH,i+ivec2(1,0),0).r,f.x),mix(texelFetch(uH,i+ivec2(0,1),0).r,texelFetch(uH,i+ivec2(1),0).r,f.x),f.y);}
uniform highp sampler2D uW;
// three grids stacked in one texture, each three times coarser than the last, on the same corners as the land around the start area
float wAt(vec2 w){float r=max(abs(w.x),abs(w.y)),s=r<${NEAR}.?1.:r<${NEAR * 3}.?3.:9.;int o=s<2.?0:s<4.?${NEAR * 2 + 1}:${NEAR * 4 + 2};
 vec2 u=clamp(w/s+${NEAR}.,vec2(0.),vec2(${NEAR * 2}.-.001));ivec2 i=ivec2(u);vec2 f=u-vec2(i);i.y+=o;return mix(mix(texelFetch(uW,i,0).r,texelFetch(uW,i+ivec2(1,0),0).r,f.x),mix(texelFetch(uW,i+ivec2(0,1),0).r,texelFetch(uW,i+ivec2(1),0).r,f.x),f.y);}
vec4 mAt(vec2 w){return texture2D(uM,((w+${(S / 2).toFixed(1)})/${C.toFixed(6)}+.5)/${N}.);}
vec3 grassC(vec2 p){float a=fb(p*.16),b=fb(p*.7+20.);vec3 c=mix(vec3(.105,.21,.035),vec3(.27,.36,.065),smoothstep(.3,.7,a));c=mix(c,vec3(.42,.38,.12),smoothstep(.56,.8,b)*.45);return c*(.8+.4*b);}
`;
