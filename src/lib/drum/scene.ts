/**
 * 추첨기를 WebGL2 로 그린다. 외부 라이브러리 없이 유리구, 받침대, 공 45개, 받침 여섯 칸을 만든다.
 * 받침대의 모양과 빛은 블렌더에서 미리 계산해 둔 것이다(scripts/drum-bake.py → shape.ts, drum-*.webp).
 * 공은 삼각형이 아니라 화면 점마다 구를 계산해서 그리므로 아무리 커도 테두리가 매끈하다.
 * 좌표는 physics.ts 와 같다(통 안쪽 반지름 1, y 위, z 앞).
 */
import floorUrl from '../../assets/drum-floor.webp';
import lightUrl from '../../assets/drum-light.webp';
import studioUrl from '../../assets/drum-studio.webp';
import { ballColor } from '../ballColor.ts';
import { facingTurn, type Quat, type Vec3 } from './physics.ts';
import { SHAPE } from './shape.ts';
import type { DrumShape } from './shapeTypes.ts';

export interface SceneBall {
  id: number;
  p: Vec3;
  q: Quat;
  r: number;
}

export interface SceneFrame {
  balls: SceneBall[];
  dark: boolean;
  /** 좌우로 둘러보는 각도 (rad) */
  yaw: number;
  /** 손에 잡힌 공 */
  held: number | null;
}

export interface DrumScene {
  draw(frame: SceneFrame): void;
  /** 캔버스의 점(0~1)에서 나가는 광선 */
  ray(x: number, y: number, yaw: number): { from: Vec3; dir: Vec3 };
  dispose(): void;
}

/** 받침 공의 반지름과 자리. 통 속 공보다 조금 크게 놓아 번호가 잘 보인다. */
export const TRAY_R = 0.185;
export const TRAY_TOP = -1.63;
const TRAY_Z = 1.34;
export const slotPosition = (slot: number): Vec3 => [(slot - 2.5) * 0.43, TRAY_TOP + TRAY_R * 0.66, TRAY_Z];
/** 받침대 앞 구멍 */
export const CHUTE: Vec3 = [0, -1.315, 0.9];

const MAX_BALLS = 45;
const VIEWS = {
  // 표지: 추첨기만
  compact: { aspect: 0.82, fov: 0.394, eye: [0, 0.75, 8.6] as Vec3, at: [0, -0.32, 0] as Vec3 },
  // 추첨 화면: 앞에 받침 여섯 칸까지
  main: { aspect: 0.86, fov: 0.455, eye: [0, 1.75, 8.3] as Vec3, at: [0, -0.46, 0.2] as Vec3 },
};
export type SceneView = keyof typeof VIEWS;
export const viewAspect = (view: SceneView) => VIEWS[view].aspect;
export const eyeOf = (view: SceneView): Vec3 => VIEWS[view].eye;

/* ── 셰이더 ─────────────────────────────────────────────── */

const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;

const glsl = (v: readonly number[]) => `vec${v.length}(${v.map((x) => x.toFixed(4)).join(',')})`;
const { light: LIGHT, studio: STUDIO_MAP, chute: HOLE, well: WELL, pill: PILL, floor: GROUND } = SHAPE;
/** 둥근 물체에 닿는 빛 (구면 조화 함수) */
const sh = (name: string, k: readonly (readonly number[])[]) =>
  `vec3 ${name}(vec3 n){return max(${glsl(k[0])}+${glsl(k[1])}*n.y+${glsl(k[2])}*n.z+${glsl(k[3])}*n.x+${glsl(k[4])}*(n.x*n.y)+${glsl(k[5])}*(n.y*n.z)+${glsl(k[6])}*(3.*n.z*n.z-1.)+${glsl(k[7])}*(n.x*n.z)+${glsl(k[8])}*(n.x*n.x-n.y*n.y),0.);}`;

/** 블렌더로 찍은 사진 스튜디오. 반짝이는 것은 전부 이것을 비춘다. rough 가 클수록 흐린 단계를 읽는다. */
const STUDIO = `
uniform vec3 uEye;
uniform float uDark;
uniform sampler2D uStudio;
const vec3 KEY=${glsl(LIGHT.key)};
${sh('fromKey', LIGHT.shKey)}
${sh('fromRest', LIGHT.shRest)}
vec3 studio(vec3 d,float rough){
  float l=rough<.14?rough/.14:rough<.28?1.+(rough-.14)/.14:rough<.5?2.+(rough-.28)/.22:3.+(rough-.5)/.3;
  vec3 e=textureLod(uStudio,vec2(atan(d.x,-d.z)*.1591549+.5,.5-asin(clamp(d.y,-1.,1.))*.3183099),l).rgb;
  vec3 c=${STUDIO_MAP.lo.toFixed(4)}*exp(e*${Math.log(STUDIO_MAP.hi / STUDIO_MAP.lo).toFixed(4)});
  return c*mix(1.,mix(.35,.86,smoothstep(-.12,.12,d.y)),uDark);
}
/** 옆에 아무것도 없을 때 닿는 빛 가운데 큰 조명을 뺀 나머지 */
vec3 amb(vec3 n){return fromRest(n)*mix(1.,mix(.55,.86,n.y*.5+.5),uDark);}
vec3 film(vec3 c){c=max(c,0.);c=mix(c,1.-exp(-c*1.25),smoothstep(.55,1.6,max(c.r,max(c.g,c.b))));return pow(clamp(c,0.,1.),vec3(1./2.2));}
float fres(float c,float f0){return f0+(1.-f0)*pow(clamp(1.-c,0.,1.),5.);}
`;

/** 공끼리 가리는 그늘과 비침. 공은 위치를 다 알고 있으니 정확히 계산한다. */
const CROWD = `
uniform vec4 uBall[${MAX_BALLS}];
uniform vec3 uTint[${MAX_BALLS}];
uniform int uCount;
void crowd(vec3 P,vec3 N,int self,out float ao,out float sh,out vec3 bleed){
  ao=1.;sh=1.;bleed=vec3(0.);
  for(int i=0;i<uCount;i++){if(i==self)continue;vec3 v=uBall[i].xyz-P;float r=uBall[i].w,l2=dot(v,v);if(l2>r*r*36.)continue;
    float l=sqrt(l2),nl=dot(N,v)/l,h2=r*r/l2;
    float o=clamp(nl*.5+.5*sqrt(h2),0.,1.)*h2*smoothstep(-sqrt(h2),sqrt(h2),nl)*1.15;ao*=1.-min(o,.92);bleed+=uTint[i]*o;
    float b=dot(v,KEY);if(b>0.){float d=sqrt(max(0.,l2-b*b))-r;sh*=mix(.16,1.,smoothstep(-.10,.10+b*.12,d));}
  }}
/** 표면에 비친 공. 비치는 것이 없으면 seen 을 그대로 돌려준다 */
vec3 mirrored(vec3 P,vec3 r,int self,float reach,vec3 seen){
  float near=1e3;for(int i=0;i<uCount;i++){if(i==self)continue;vec3 v=uBall[i].xyz-P;float k=dot(v,r);if(k<=0.||k>reach)continue;float d2=dot(v,v)-k*k,rr=uBall[i].w*uBall[i].w;
    if(d2<rr&&k<near){near=k;vec3 h=normalize(r*(k-sqrt(rr-d2))-v);seen=uTint[i]*(amb(h)*.8+fromKey(h)*.7);}}
  return seen;}
`;

const BALL_VS = `${HEAD}
layout(location=0) in vec2 aQ;layout(location=1) in vec4 iP;layout(location=2) in vec4 iR;layout(location=3) in vec4 iC;
uniform mat4 uVP;uniform vec3 uEye;
out vec3 vW;flat out vec4 vP;flat out vec4 vR;flat out vec4 vC;flat out int vI;
void main(){vec3 f=normalize(uEye-iP.xyz),r=normalize(cross(vec3(0,1,0),f)),u=cross(f,r);
  vW=iP.xyz+(r*aQ.x+u*aQ.y)*iP.w*1.06+f*iP.w*.02;vP=iP;vR=iR;vC=iC;vI=gl_InstanceID;gl_Position=uVP*vec4(vW,1.);}`;

const BALL_FS = `${HEAD}${STUDIO}${CROWD}
in vec3 vW;flat in vec4 vP;flat in vec4 vR;flat in vec4 vC;flat in int vI;
uniform mat4 uVP;uniform sampler2D uNum;uniform float uGlass;out vec4 o;
vec3 back(vec4 q,vec3 v){vec3 u=-q.xyz;return v+2.*cross(u,cross(u,v)+q.w*v);}
// 여섯 방향에 찍힌 번호. physics.ts 의 PRINTS 와 같은 순서와 위쪽
vec2 printed(vec3 n,vec3 look,float solo,out float ink){vec3 a=abs(n);vec3 f,u;
  if(a.x>=a.y&&a.x>=a.z){f=vec3(sign(n.x),0,0);u=vec3(0,1,0);}else if(a.y>=a.z){f=vec3(0,sign(n.y),0);u=vec3(0,0,1);}else{f=vec3(0,0,sign(n.z));u=vec3(0,1,0);}
  vec3 r=cross(u,f);ink=mix(1.,smoothstep(.6,.8,dot(f,look)),solo);return vec2(dot(n,r),dot(n,u))/max(dot(n,f),.2);}
vec4 number(vec2 p,float id){vec2 c=vec2(p.x,-p.y)/1.52+.5;vec2 cell=vec2(mod(id-1.,8.),floor((id-1.)/8.));vec2 dx=dFdx(p)/1.52/vec2(8.,6.),dy=dFdy(p)/1.52/vec2(8.,6.);float w=max(length(dx),length(dy));if(w>.03){dx*=.03/w;dy*=.03/w;}
  vec4 t=textureGrad(uNum,(cell+clamp(c,.01,.99))/vec2(8.,6.),dx,dy);return max(abs(c.x-.5),abs(c.y-.5))>.49?vec4(0):t;}
void main(){
  vec3 V=normalize(vW-uEye),C=vP.xyz-uEye;float R=vP.w,b=dot(C,V),miss=length(C-V*b),e=fwidth(miss),cov=clamp((R-miss)/max(e,1e-6)+.5,0.,1.);if(cov<=0.)discard;
  float t=b-sqrt(max(0.,R*R-miss*miss));vec3 P=uEye+V*t,N=normalize(P-vP.xyz);
  vec4 cp=uVP*vec4(P,1.);gl_FragDepth=cp.z/cp.w*.5+.5;
  vec3 L=back(vR,N);float id=floor(vC.w),ink;vec2 uv=printed(L,back(vR,normalize(uEye-vP.xyz)),clamp((vC.w-id)*2.,0.,1.),ink);vec4 num=number(uv,id)*ink;
  float ao,sh;vec3 bleed;crowd(P+N*.002,N,vI,ao,sh,bleed);
  vec3 base=vC.rgb;base=mix(base,base*.52,num.g*.75);base=mix(base,vec3(.97),num.r);
  vec3 key=fromKey(N);
  vec3 c=base*(amb(N)*mix(.16,1.,ao)+key*sh)*1.16+base*bleed*.34;
  // 플라스틱 속에서 번지는 빛: 그늘 경계의 색을 진하게
  c+=base*base*.16*(1.-min(key.g,1.))*mix(.3,1.,ao);
  vec3 r=reflect(V,N);float F=fres(max(dot(-V,N),0.),.045);
  c+=mirrored(P,r,vI,1.2,studio(r,.05))*F*mix(.35,1.,ao);
  o=vec4(film(c)*cov,cov);}`;

const SOLID_VS = `${HEAD}
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec2 aU;layout(location=3) in float aM;
uniform mat4 uVP;out vec3 vP;out vec3 vN;out vec2 vU;flat out int vM;void main(){vP=aP;vN=aN;vU=aU;vM=int(aM+.5);gl_Position=uVP*vec4(aP,1.);}`;

// 재질: 0 도장, 1 크롬, 2 검은 고무, 3 솔질한 금속, 4 여섯 자리가 뚫린 받침 윗면, 5 구멍 안쪽
const SOLID_FS = `${HEAD}${STUDIO}${CROWD}
in vec3 vP;in vec3 vN;in vec2 vU;flat in int vM;uniform sampler2D uLight;out vec4 o;
const vec3 PAINT=${glsl(SHAPE.paint)},HOLE=${glsl(HOLE.at)},AXIS=${glsl(HOLE.axis)};
void main(){
  if(vM==0){vec3 h=vP-HOLE;if(dot(h,AXIS)>-.3&&length(cross(h,AXIS))<${HOLE.cut.toFixed(4)})discard;}
  if(vM==4){float x=vP.x/${WELL.step.toFixed(4)}+2.5;x-=clamp(floor(x+.5),0.,5.);if(length(vec2(x*${WELL.step.toFixed(4)},vP.z-${PILL.z.toFixed(4)}))<${WELL.open.toFixed(4)})discard;}
  vec3 N=normalize(vN),V=normalize(vP-uEye);if(dot(N,V)>0.)N=normalize(N-V*dot(N,V)*1.02);
  bool tray=vP.y<-1.6&&vP.z>.95;
  // 가는 모서리는 한 점 안에서 비침이 크게 바뀐다. 그만큼 흐리게 읽어야 점선처럼 깨지지 않는다
  float bend=length(fwidth(vN));
  // 블렌더가 계산한 빛: 그늘과 옆 부품에서 번진 색까지 들어 있다
  vec3 lit=pow(texture(uLight,vU).rgb,vec3(2.2))*${LIGHT.max.toFixed(2)};float open=smoothstep(.02,.42,lit.g);
  float a,sh;vec3 bleed;crowd(vP+N*.004,N,-1,a,sh,bleed);
  lit*=mix(.3,1.,a)*mix(1.,sh,tray?.55:.15)*mix(1.,.86,uDark);open*=mix(.25,1.,a);
  vec3 r=reflect(V,N);float c0=max(dot(-V,N),0.);vec3 c;
  if(vM==1||vM==3){
    float ro=min(.7,(vM==1?.045:.42)+bend*.75);vec3 seen=studio(r,ro);
    // 크롬에는 바로 곁의 보라색 몸통도 비친다
    vec3 h=vP-HOLE;float body=dot(h,h)<.1?smoothstep(.35,-.15,dot(r,AXIS)):tray?smoothstep(.30,-.1,r.y):smoothstep(.02,-.45,r.y)*step(-1.2,vP.y);
    seen=mix(seen,PAINT*(amb(r)+.35)*1.3,body*.86);
    if(vM==1&&bend<.38)seen=mix(mirrored(vP,r,-1,1.4,seen),seen,smoothstep(.10,.38,bend));
    vec3 f0=vM==1?vec3(.90,.905,.92):vec3(.27,.275,.31);
    c=seen*mix(f0,vec3(1.),pow(1.-c0,5.))*mix(.10,1.,open)+bleed*.10;
  }else if(vM==5){
    // 안으로 들어갈수록 어두워진다
    c=(vec3(.17,.14,.40)*lit*2.6+studio(r,.35)*fres(c0,.05)*open)*mix(.10,1.,smoothstep(-.34,.0,dot(vP-HOLE,AXIS)));
  }else if(vM==2){
    c=vec3(.022,.022,.028)*lit+studio(r,.45)*fres(c0,.03)*open*.5;
  }else{
    // 자동차 도장처럼 색 위에 맑은 층을 한 겹 입힌 표면
    vec3 seen=studio(r,min(.6,.055+bend*.75));if(tray)seen=mirrored(vP,r,-1,1.,seen);
    c=PAINT*lit*1.12+PAINT*bleed*.4+PAINT*studio(r,.5)*.10*open+seen*fres(c0,.045)*open;
  }
  o=vec4(film(c),1.);}`;

const GLASS_VS = `${HEAD}
layout(location=0) in vec2 aQ;uniform mat4 uVP;uniform vec3 uEye;out vec3 vW;
void main(){vec3 f=normalize(uEye),r=normalize(cross(vec3(0,1,0),f)),u=cross(f,r);vW=(r*aQ.x+u*aQ.y)*1.12;gl_Position=uVP*vec4(vW,1.);}`;

const GLASS_FS = `${HEAD}${STUDIO}
in vec3 vW;uniform mat4 uVP;uniform float uBack;out vec4 o;const float R=1.045;
void main(){vec3 V=normalize(vW-uEye);float b=dot(-uEye,V),miss=length(-uEye-V*b),e=fwidth(miss),cov=clamp((R-miss)/e+.5,0.,1.);if(cov<=0.)discard;
  float h=sqrt(max(0.,R*R-miss*miss));vec3 P=uEye+V*(b+(uBack>.5?h:-h)),N=normalize(P);if(P.y<-.87)discard;
  vec4 cp=uVP*vec4(P,1.);gl_FragDepth=cp.z/cp.w*.5+.5;
  float g=miss/R,edge=smoothstep(.84,1.,g),rim=smoothstep(.965,.995,g),low=mix(.3,1.,smoothstep(-.92,-.35,P.y));
  vec3 tint,shine;float a;
  if(uBack>.5){shine=vec3(.004)*mix(.6,1.,uDark);tint=mix(vec3(.74,.78,.90),vec3(.20,.22,.30),uDark);a=mix(.16,.22,uDark)+edge*.12;}
  else{float F=fres(max(dot(-V,N),0.),.04);
    shine=studio(reflect(V,N),.01)*F*mix(.66,.64,uDark);
    // 두꺼운 가장자리는 배경이 휘어 비쳐 어둡고, 맨 끝은 밝은 선이 된다
    tint=mix(vec3(.46,.51,.66),vec3(.30,.33,.44),uDark);a=edge*edge*mix(.36,.38,uDark)*low;tint=mix(tint,mix(vec3(.62,.67,.80),vec3(.62,.66,.80),uDark),rim);a=mix(a,.58,rim*.75);shine*=smoothstep(-.98,-.30,P.y);}
  vec3 add=pow(clamp(shine,0.,1.),vec3(1./1.7));vec3 c=tint*a+add*(1.-a*.4);a=clamp(a+max(add.r,max(add.g,add.b))*mix(.8,.35,uDark),0.,1.);c=min(c,vec3(a+add*uDark));
  o=vec4(c,a)*cov;}`;

const SHADE_VS = `${HEAD}
layout(location=0) in vec2 aQ;uniform mat4 uVP;out vec2 vX;out vec2 vG;const vec4 A=${glsl(GROUND.rect)};
void main(){vX=aQ*.5+.5;vec2 p=mix(A.xy,A.zw,vX);vG=p;gl_Position=uVP*vec4(p.x,${GROUND.y.toFixed(2)},p.y,1.);}`;
const SHADE_FS = `${HEAD}
in vec2 vX;in vec2 vG;uniform float uTray;uniform float uDark;uniform sampler2D uFloor;out vec4 o;
void main(){vec2 t=texture(uFloor,vX).rg;
  // 캔버스 끝에서 그늘이 잘려 보이지 않게 미리 사라진다
  float e=smoothstep(mix(1.36,1.64,uTray),mix(.55,1.05,uTray),abs(vG.x))*smoothstep(-1.75,-.1,vG.y)*smoothstep(mix(1.30,1.92,uTray),mix(.70,1.50,uTray),vG.y);
  float a=max(0.,(uTray>.5?t.g:t.r)-.03)*e;
  o=vec4(vec3(0.),min(a*mix(.78,.9,uDark),.9));}`;

/* ── 입체 ───────────────────────────────────────────────── */

interface Mesh {
  /** 자리 3, 법선 3, 빛 그림 자리 2, 재질 1 */
  data: number[];
  index: number[];
}
const STRIDE = 9;

/** 가로 cols, 세로 rows 로 늘어놓은 점을 면으로 잇는다 */
function weave(mesh: Mesh, first: number, rows: number, cols: number): void {
  for (let i = 0; i < rows - 1; i += 1) {
    for (let k = 0; k < cols - 1; k += 1) {
      const a = first + i * cols + k;
      mesh.index.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1);
    }
  }
}

/** 단면을 축 둘레로 돌린다. 이음매는 뒤쪽에 온다. */
function lathe(mesh: Mesh, part: DrumShape['parts'][number]): void {
  const { rows, seg, at, axis, u, mat } = part;
  const first = mesh.data.length / STRIDE;
  // 오른쪽은 늘 x 축, 앞쪽은 x × 축
  const front: Vec3 = [0, -axis[2], axis[1]];
  for (const [r, y, nr, ny, v] of rows) {
    for (let k = 0; k <= seg; k += 1) {
      const t = ((k / seg) * 2 - 1) * Math.PI;
      const [s, c] = [Math.sin(t), Math.cos(t)];
      for (let i = 0; i < 3; i += 1) mesh.data.push(at[i] + axis[i] * y + ((i === 0 ? s : 0) + front[i] * c) * r);
      for (let i = 0; i < 3; i += 1) mesh.data.push(axis[i] * ny + ((i === 0 ? s : 0) + front[i] * c) * nr);
      mesh.data.push(u[0] + ((u[1] - u[0]) * k) / seg, v, mat);
    }
  }
  weave(mesh, first, rows.length, seg + 1);
}

/** 양 끝이 둥근 받침 */
function pill(mesh: Mesh): void {
  const { half, seg, z, y: top, rows, sideU, u, top: box, foot } = SHAPE.pill;
  const outline: Vec3[] = [];
  for (const side of [1, -1]) {
    for (let i = 0; i <= seg; i += 1) {
      const a = (i / seg) * Math.PI;
      outline.push([half * side, Math.sin(a) * side, Math.cos(a) * side]);
    }
  }
  const loop = [...outline, outline[0]];
  let first = mesh.data.length / STRIDE;
  for (const [r, y, out, up, v] of rows) {
    loop.forEach(([ox, nx, nz], i) => mesh.data.push(ox + nx * r, y, z + nz * r, nx * out, up, nz * out, sideU[0] + (sideU[1] - sideU[0]) * u[i], v, 0));
  }
  weave(mesh, first, rows.length, loop.length);

  first = mesh.data.length / STRIDE;
  for (const y of [foot[1], foot[2]]) for (const [ox, nx, nz] of loop) mesh.data.push(ox + nx * foot[0], y, z + nz * foot[0], nx, 0, nz, box[0], box[1], 2);
  weave(mesh, first, 2, loop.length);

  first = mesh.data.length / STRIDE;
  const r = rows[0][0];
  const flat = (x: number, d: number) =>
    mesh.data.push(x, top, z + d, 0, 1, 0, box[0] + (box[2] - box[0]) * (x / (2 * (half + SHAPE.pill.rad)) + 0.5), box[1] + (box[3] - box[1]) * (d / (2 * SHAPE.pill.rad) + 0.5), 4);
  flat(0, 0);
  for (const [ox, nx, nz] of loop) flat(ox + nx * r, nz * r);
  for (let i = 1; i < loop.length; i += 1) mesh.index.push(first, first + i, first + i + 1);
}

function machineMesh(tray: boolean): Mesh {
  const mesh: Mesh = { data: [], index: [] };
  for (const part of SHAPE.parts) if (tray || !part.tray) lathe(mesh, part);
  if (tray) pill(mesh);
  return mesh;
}

/* ── 행렬 ───────────────────────────────────────────────── */

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function camera(view: SceneView, yaw: number) {
  const { eye: e, at, fov, aspect } = VIEWS[view];
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  const eye: Vec3 = [e[0] * c + e[2] * s, e[1], e[2] * c - e[0] * s];
  const f = unit(sub(at, eye));
  const r = unit(cross(f, [0, 1, 0]));
  const u = cross(r, f);
  const tan = Math.tan(fov / 2);
  const [n, z] = [4, 14];
  const [sx, sy, a, b] = [1 / (tan * aspect), 1 / tan, (z + n) / (n - z), (2 * z * n) / (n - z)];
  const row = (v: Vec3, k: number) => [v[0] * k, v[1] * k, v[2] * k, -dot(v, eye) * k];
  const [x, y, d] = [row(r, sx), row(u, sy), row(f, -1)];
  const vp = new Float32Array(16);
  for (let i = 0; i < 4; i += 1) {
    vp[i * 4] = x[i];
    vp[i * 4 + 1] = y[i];
    vp[i * 4 + 2] = d[i] * a + (i === 3 ? b : 0);
    vp[i * 4 + 3] = -d[i];
  }
  return { eye, f, r, u, tan, aspect, vp };
}

/* ── 번호 그림판 ────────────────────────────────────────── */

const FONT = "'Pretendard Variable', Pretendard, -apple-system, BlinkMacSystemFont, system-ui, sans-serif";

/** 빨강: 흰 숫자, 초록: 숫자 둘레의 옅은 그늘 (노랑과 회색 위에서도 읽히게) */
function numberSheet(): HTMLCanvasElement {
  const cell = 192;
  const canvas = document.createElement('canvas');
  canvas.width = cell * 8;
  canvas.height = cell * 6;
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  g.fillStyle = '#000';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.globalCompositeOperation = 'lighter';
  g.lineJoin = 'round';
  for (let n = 1; n <= 45; n += 1) {
    const x = ((n - 1) % 8) * cell + cell / 2;
    const y = Math.floor((n - 1) / 8) * cell + cell / 2 + 38;
    g.font = `800 ${n > 9 ? 106 : 116}px ${FONT}`;
    const spot = () => {
      g.fillText(String(n), x, y);
      // 뒤집혀 보여도 헷갈리지 않게 실제 공처럼 밑줄을 긋는다
      if (n === 6 || n === 9) g.fillRect(x - 26, y + 14, 52, 9);
    };
    g.save();
    g.shadowColor = '#0f0';
    g.shadowBlur = 16;
    g.fillStyle = '#0f0';
    spot();
    g.restore();
    g.fillStyle = '#f00';
    spot();
  }
  return canvas;
}

/* ── 블렌더가 만든 그림 ─────────────────────────────────── */

const pictures = new Map<string, Promise<HTMLImageElement | null>>();
/** 한 번 받은 그림은 다시 쓴다. 못 받으면 null: 그늘과 비침만 단순해지고 추첨기는 그대로 돈다. */
function picture(url: string): Promise<HTMLImageElement | null> {
  let job = pictures.get(url);
  if (!job) {
    const img = new Image();
    img.src = url;
    job = img.decode().then(
      () => img,
      () => {
        pictures.delete(url);
        return null;
      },
    );
    pictures.set(url, job);
  }
  return job;
}

/* ── 장면 ───────────────────────────────────────────────── */

const linear = (hex: string): Vec3 => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as Vec3;

/** 그림을 다 받으면 onReady 를 부른다. 그 전에는 아무것도 그리지 않는다. */
export function createDrumScene(canvas: HTMLCanvasElement, view: SceneView, onReady?: () => void): DrumScene | null {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' });
  if (!gl || gl.isContextLost()) return null;

  const trash: (() => void)[] = [];
  const program = (vs: string, fs: string) => {
    const p = gl.createProgram() as WebGLProgram;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const sh = gl.createShader(type) as WebGLShader;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(sh) ?? 'shader');
      gl.attachShader(p, sh);
      gl.deleteShader(sh);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
    trash.push(() => gl.deleteProgram(p));
    const cache = new Map<string, WebGLUniformLocation | null>();
    return {
      p,
      at(name: string) {
        if (!cache.has(name)) cache.set(name, gl.getUniformLocation(p, name));
        return cache.get(name) ?? null;
      },
    };
  };
  const buffer = (target: number, data: BufferSource | number, usage: number) => {
    const b = gl.createBuffer();
    gl.bindBuffer(target, b);
    if (typeof data === 'number') gl.bufferData(target, data, usage);
    else gl.bufferData(target, data, usage);
    trash.push(() => gl.deleteBuffer(b));
    return b;
  };
  const vertexArray = () => {
    const a = gl.createVertexArray();
    gl.bindVertexArray(a);
    trash.push(() => gl.deleteVertexArray(a));
    return a;
  };

  const ballP = program(BALL_VS, BALL_FS);
  const solidP = program(SOLID_VS, SOLID_FS);
  const glassP = program(GLASS_VS, GLASS_FS);
  const shadeP = program(SHADE_VS, SHADE_FS);

  const ballA = vertexArray();
  const quad = buffer(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const inst = new Float32Array(MAX_BALLS * 12);
  const instB = buffer(gl.ARRAY_BUFFER, inst.byteLength, gl.DYNAMIC_DRAW);
  for (let i = 0; i < 3; i += 1) {
    gl.enableVertexAttribArray(i + 1);
    gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, 48, i * 16);
    gl.vertexAttribDivisor(i + 1, 1);
  }
  const quadA = vertexArray();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const solid = machineMesh(view === 'main');
  const solidA = vertexArray();
  buffer(gl.ARRAY_BUFFER, new Float32Array(solid.data), gl.STATIC_DRAW);
  [[0, 3, 0], [1, 3, 12], [2, 2, 24], [3, 1, 32]].forEach(([at, size, offset]) => {
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, STRIDE * 4, offset);
  });
  buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(solid.index), gl.STATIC_DRAW);
  gl.bindVertexArray(null);

  const sheet = gl.createTexture();
  trash.push(() => gl.deleteTexture(sheet));
  let last: SceneFrame | null = null;
  let gone = false;
  const upload = () => {
    if (gone || gl.isContextLost()) return;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sheet);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, numberSheet());
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    if (aniso) gl.texParameteri(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  };
  upload();
  // 글꼴이 늦게 도착하면 번호를 그 글꼴로 다시 찍는다
  void document.fonts?.load(`800 100px 'Pretendard Variable'`, '0123456789').then((faces) => {
    if (!faces.length || gone) return;
    upload();
    if (last) draw(last);
  }).catch(() => undefined);

  /** 그림 하나를 올린다. boxes 는 [왼쪽, 위, 너비, 높이] 이고 여럿이면 흐린 단계들이다. */
  const load = async (url: string, plain: number, boxes: readonly (readonly number[])[] | null) => {
    const tex = gl.createTexture();
    trash.push(() => gl.deleteTexture(tex));
    const img = await picture(url);
    if (gone || gl.isContextLost()) return tex;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (!img) {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([plain, plain, plain, 255]));
      return tex;
    }
    if (!boxes) {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      return tex;
    }
    const cell = document.createElement('canvas');
    const g = cell.getContext('2d');
    boxes.forEach(([x, y, w, h], level) => {
      cell.width = w;
      cell.height = h;
      g?.drawImage(img, x, y, w, h, 0, 0, w, h);
      gl.texImage2D(gl.TEXTURE_2D, level, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cell);
    });
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, boxes.length - 1);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    return tex;
  };
  let y = 0;
  const steps = SHAPE.studio.levels.map(([w, h]) => {
    y += h;
    return [0, y - h, w, h];
  });
  let maps: (WebGLTexture | null)[] | null = null;
  void Promise.all([load(lightUrl, 130, null), load(studioUrl, 110, steps), load(floorUrl, 0, null)]).then((all) => {
    if (gone || gl.isContextLost()) return;
    maps = all;
    if (last) draw(last);
    onReady?.();
  });

  const spots = new Float32Array(MAX_BALLS * 4);
  const tints = new Float32Array(MAX_BALLS * 3);

  function draw(frame: SceneFrame): void {
    if (!gl || gone || gl.isContextLost()) return;
    last = frame;
    if (!maps) return;
    const cam = camera(view, frame.yaw);
    const dark = frame.dark ? 1 : 0;
    // 뒤에서 앞으로 그려야 매끈한 테두리가 뒤 공 위에 자연스럽게 섞인다
    const order = frame.balls.map((b) => ({ b, z: dot(sub(b.p, cam.eye), cam.f) })).sort((a, b) => b.z - a.z).slice(-MAX_BALLS);
    order.forEach(({ b }, i) => {
      const c = linear(ballColor(b.id));
      const r = b.id === frame.held ? b.r * 1.08 : b.r;
      // 번호가 앞으로 바로 선 만큼(0~1) 옆면 번호를 지운다
      const lean = Math.hypot(...facingTurn(b.q, unit(sub(cam.eye, b.p))));
      const solo = Math.min(1, Math.max(0, (0.6 - lean) / 0.3));
      inst.set([...b.p, r, ...b.q, ...c, b.id + solo * 0.49], i * 12);
      spots.set([...b.p, r], i * 4);
      tints.set(c, i * 3);
    });

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST);
    [sheet, ...maps].forEach((tex, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, tex);
    });

    const use = (p: ReturnType<typeof program>) => {
      gl.useProgram(p.p);
      gl.uniformMatrix4fv(p.at('uVP'), false, cam.vp);
      gl.uniform3fv(p.at('uEye'), cam.eye);
      gl.uniform1f(p.at('uDark'), dark);
      gl.uniform1f(p.at('uTray'), view === 'main' ? 1 : 0);
      gl.uniform4fv(p.at('uBall[0]'), spots);
      gl.uniform3fv(p.at('uTint[0]'), tints);
      gl.uniform1i(p.at('uCount'), order.length);
      ['uNum', 'uLight', 'uStudio', 'uFloor'].forEach((name, i) => gl.uniform1i(p.at(name), i));
    };

    gl.depthMask(false);
    gl.bindVertexArray(quadA);
    use(shadeP);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    use(glassP);
    gl.uniform1f(glassP.at('uBack'), 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.depthMask(true);
    use(solidP);
    gl.bindVertexArray(solidA);
    gl.enable(gl.CULL_FACE);
    gl.drawElements(gl.TRIANGLES, solid.index.length, gl.UNSIGNED_INT, 0);
    gl.disable(gl.CULL_FACE);

    use(ballP);
    gl.bindVertexArray(ballA);
    gl.bindBuffer(gl.ARRAY_BUFFER, instB);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, order.length);

    gl.depthMask(false);
    use(glassP);
    gl.uniform1f(glassP.at('uBack'), 0);
    gl.bindVertexArray(quadA);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.depthMask(true);
    gl.bindVertexArray(null);
  }

  return {
    draw,
    ray(x, y, yaw) {
      const cam = camera(view, yaw);
      const [a, b] = [(x * 2 - 1) * cam.tan * cam.aspect, (1 - y * 2) * cam.tan];
      return { from: cam.eye, dir: unit([cam.f[0] + cam.r[0] * a + cam.u[0] * b, cam.f[1] + cam.r[1] * a + cam.u[1] * b, cam.f[2] + cam.r[2] * a + cam.u[2] * b]) };
    },
    dispose() {
      gone = true;
      trash.forEach((f) => f());
      // 화면을 오갈 때마다 새로 만들므로 바로 놓아준다 (브라우저가 허용하는 개수가 적다)
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
