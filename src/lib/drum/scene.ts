/**
 * 추첨기를 WebGL2 로 그린다. 외부 라이브러리 없이 유리구, 받침대, 공 45개, 받침 여섯 칸을 만든다.
 * 공은 삼각형이 아니라 화면 점마다 구를 계산해서 그리므로 아무리 커도 테두리가 매끈하다.
 * 좌표는 physics.ts 와 같다(통 안쪽 반지름 1, y 위, z 앞).
 */
import { ballColor } from '../ballColor.ts';
import { facingTurn, type Quat, type Vec3 } from './physics.ts';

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
export const CHUTE: Vec3 = [0, -1.33, 0.62];

const MAX_BALLS = 45;
const FLOOR = -1.74;
/** 강조색(--accent) 계열의 도장. 빛을 받으면 앱 아이콘의 보라와 같아 보인다. */
const PAINT: Vec3 = [0.115, 0.075, 0.62];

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

/** 사진 스튜디오처럼 큰 조명 상자 셋을 둔 방. 반짝이는 것은 전부 이것을 비춘다. */
const STUDIO = `
uniform vec3 uEye;
uniform float uDark;
const vec3 KEY=vec3(-.46,.74,.49);
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
float box(vec3 d,vec3 n,vec3 u,vec2 half_,float soft){float k=dot(d,n);if(k<=0.)return 0.;vec3 r=cross(u,n);vec2 p=vec2(dot(d,r),dot(d,u))/k;vec2 e=smoothstep(half_+soft,half_-soft,abs(p));return e.x*e.y;}
vec3 studio(vec3 d,float rough){
  float s=.05+rough*.9;
  float up=d.y*.5+.5;
  vec3 c=mix(vec3(.10,.105,.13),vec3(.52,.55,.62),smoothstep(.0,1.,up))*mix(1.,.62,uDark);
  c+=vec3(1.,.975,.94)*5.2*box(d,normalize(vec3(-.52,.70,.50)),normalize(vec3(.1,.55,-.72)),vec2(.42,.34),s)/(1.+rough*2.6);
  c+=vec3(.86,.92,1.)*2.3*box(d,normalize(vec3(.93,.16,.34)),vec3(0,1,0),vec2(.12,.85),s)/(1.+rough*2.);
  c+=vec3(.90,.92,1.)*1.6*box(d,normalize(vec3(-.6,.25,-.76)),vec3(0,1,0),vec2(.35,.6),s*1.4);
  return c;
}
vec3 amb(vec3 n){return mix(vec3(.30,.30,.33),vec3(.78,.80,.86),n.y*.5+.5)*mix(1.,.80,uDark);}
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
  float ndl=max(dot(N,KEY),0.),wrap=pow(max(dot(N,KEY)*.62+.38,0.),1.4);
  vec3 c=base*(amb(N)*.62*mix(.20,1.,ao)+vec3(1.,.98,.95)*wrap*.74*sh)+base*bleed*.34;
  // 플라스틱 속에서 번지는 빛: 그늘 경계의 색을 진하게
  c+=base*base*.16*(1.-ndl)*mix(.3,1.,ao);
  vec3 r=reflect(V,N);float F=fres(max(dot(-V,N),0.),.045);vec3 seen=studio(r,.06);
  // 옆 공이 표면에 비친다
  float near=1e3;for(int i=0;i<uCount;i++){if(i==vI)continue;vec3 v=uBall[i].xyz-P;float k=dot(v,r);if(k<=0.||k>1.2)continue;float d2=dot(v,v)-k*k,rr=uBall[i].w*uBall[i].w;if(d2<rr&&k<near){near=k;vec3 h=normalize(r*(k-sqrt(rr-d2))-v);seen=uTint[i]*(amb(h)*.5+.5*max(dot(h,KEY),0.));}}
  c+=seen*F*mix(.35,1.,ao);
  o=vec4(film(c)*cov,cov);}`;

const SOLID_VS = `${HEAD}
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in float aM;
uniform mat4 uVP;out vec3 vP;out vec3 vN;flat out int vM;void main(){vP=aP;vN=aN;vM=int(aM+.5);gl_Position=uVP*vec4(aP,1.);}`;

// 재질: 0 흰 도장, 1 금속, 2 받침 윗면, 3 받침 옆면
const SOLID_FS = `${HEAD}${STUDIO}${CROWD}
in vec3 vP;in vec3 vN;flat in int vM;uniform float uTray;uniform vec3 uPaint;out vec4 o;
void main(){vec3 N=normalize(vN),V=normalize(vP-uEye);vec3 base=uPaint;float ro=.16,f0=.05,metal=0.,ao=1.,hole=0.;
  if(vM==1){base=vec3(.80,.81,.84);metal=1.;ro=.10;}
  if(vM==0&&N.z>0.){ // 공이 나오는 구멍
    vec2 q=(vP.xy-vec2(${CHUTE[0].toFixed(3)},${CHUTE[1].toFixed(3)}));q.y*=.88;float d=length(q)-.20;float w=fwidth(d);
    float ring=smoothstep(w,-w,abs(d-.022)-.022);hole=smoothstep(w,-w,d);
    if(ring>0.){vec2 g=normalize(q+1e-5);float s=clamp((d-.022)/.022,-1.,1.);vec3 T=normalize(vec3(g,0.)-N*dot(vec3(g,0.),N));N=normalize(mix(N,normalize(N*sqrt(1.-s*s*.9)+T*s),ring));base=mix(base,vec3(.80,.81,.84),ring);metal=ring;}
  }
  if(vM==2){ // 여섯 칸의 오목한 자리
    float R=${(TRAY_R * 0.8).toFixed(4)};for(int i=0;i<6;i++){vec2 c=vec2((float(i)-2.5)*.43,${TRAY_Z.toFixed(3)});float d=length(vP.xz-c);if(d<R){vec3 S=vec3(c.x,${TRAY_TOP.toFixed(3)}+R*.55,c.y);float Q=R*1.14;vec3 e=vP-S;float b=dot(e,V),k=-b+sqrt(max(0.,b*b-dot(e,e)+Q*Q));vec3 H=vP+V*k;N=normalize(S-H);ao*=mix(.42,.95,smoothstep(-R*.6,0.,H.y-vP.y))*mix(.75,1.,smoothstep(R,R*.86,d)+.0);}else{float l=smoothstep(R+.028,R,d);vec2 g=normalize(vP.xz-c);N=normalize(N-vec3(g.x,0.,g.y)*l*.55);}}
  }
  float a,sh;vec3 bleed;crowd(vP+N*.004,N,-1,a,sh,bleed);ao*=a;if(vM<2)sh=mix(1.,sh,.3);
  // 유리구와 받침대가 서로 드리우는 그늘
  if(vM==0)ao*=mix(.45,1.,smoothstep(-.94,-1.16,vP.y));
  if(vM>=2)ao*=mix(.62,1.,smoothstep(.84,1.12,length(vP.xz)));
  ao*=mix(.72,1.,smoothstep(${FLOOR.toFixed(2)},${(FLOOR + 0.16).toFixed(2)},vP.y));
  float wrap=pow(max(dot(N,KEY)*.62+.38,0.),1.4);
  vec3 c=base*(amb(N)*.66*mix(.15,1.,ao)+vec3(1.,.98,.95)*wrap*.70*sh)*(1.-metal)+base*bleed*.30*(1.-metal);
  float F=mix(fres(max(dot(-V,N),0.),f0),.86,metal);vec3 r=reflect(V,N);
  c+=studio(r,ro)*mix(vec3(1.),base,metal)*F*mix(.25,1.,ao);
  c=mix(c,mix(vec3(.10,.10,.13),vec3(.012,.012,.02),smoothstep(-.16,.10,vP.y-(${CHUTE[1].toFixed(3)}))),hole);
  o=vec4(film(c),1.);}`;

const GLASS_VS = `${HEAD}
layout(location=0) in vec2 aQ;uniform mat4 uVP;uniform vec3 uEye;out vec3 vW;
void main(){vec3 f=normalize(uEye),r=normalize(cross(vec3(0,1,0),f)),u=cross(f,r);vW=(r*aQ.x+u*aQ.y)*1.12;gl_Position=uVP*vec4(vW,1.);}`;

const GLASS_FS = `${HEAD}${STUDIO}
in vec3 vW;uniform mat4 uVP;uniform float uBack;out vec4 o;const float R=1.045;
void main(){vec3 V=normalize(vW-uEye);float b=dot(-uEye,V),miss=length(-uEye-V*b),e=fwidth(miss),cov=clamp((R-miss)/e+.5,0.,1.);if(cov<=0.)discard;
  float h=sqrt(max(0.,R*R-miss*miss));vec3 P=uEye+V*(b+(uBack>.5?h:-h)),N=normalize(P);if(P.y<-.87)discard;
  vec4 cp=uVP*vec4(P,1.);gl_FragDepth=cp.z/cp.w*.5+.5;
  float g=miss/R,edge=smoothstep(.80,1.,g),rim=smoothstep(.955,.995,g);
  vec3 tint,shine;float a;
  if(uBack>.5){shine=studio(reflect(V,-N),.10)*.010*mix(.6,1.,uDark);tint=mix(vec3(.74,.78,.90),vec3(.20,.22,.30),uDark);a=mix(.16,.22,uDark)+edge*.12;}
  else{float F=fres(max(dot(-V,N),0.),.036);shine=studio(reflect(V,N),.02)*F*mix(.42,.34,uDark);
    // 두꺼운 가장자리는 배경이 휘어 비쳐 어둡고, 맨 끝은 밝은 선이 된다
    tint=mix(vec3(.46,.51,.66),vec3(.30,.33,.44),uDark);a=edge*edge*mix(.42,.40,uDark);tint=mix(tint,mix(vec3(.62,.67,.80),vec3(.62,.66,.80),uDark),rim);a=mix(a,.62,rim*.8);}
  vec3 add=pow(clamp(shine,0.,1.),vec3(1./1.7));vec3 c=tint*a+add*(1.-a*.4);a=clamp(a+max(add.r,max(add.g,add.b))*mix(.8,.35,uDark),0.,1.);c=min(c,vec3(a+add*uDark));
  o=vec4(c,a)*cov;}`;

const SHADE_VS = `${HEAD}
layout(location=0) in vec2 aQ;uniform mat4 uVP;uniform float uTray;out vec2 vX;
void main(){vX=vec2(aQ.x*2.1,aQ.y*1.5+.45);gl_Position=uVP*vec4(vX.x,${FLOOR.toFixed(2)},vX.y,1.);}`;
const SHADE_FS = `${HEAD}
in vec2 vX;uniform float uTray;uniform float uDark;out vec4 o;
float pill(vec2 p,vec2 h,float r){vec2 q=abs(p)-h;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
void main(){float a=smoothstep(.55,-.12,length(vX*vec2(1.,1.12))-.88)*.62;
  if(uTray>.5)a=max(a,smoothstep(.17,-.08,pill(vX-vec2(0.,${TRAY_Z.toFixed(2)}),vec2(1.08,.02),.25))*.62);
  o=vec4(0.,0.,0.,a*a*mix(.62,1.25,uDark));}`;

/* ── 입체 ───────────────────────────────────────────────── */

interface Mesh {
  data: number[];
  index: number[];
}

/** 세로 단면을 축 둘레로 돌려 만든 입체. 점: [반지름, 높이] */
function lathe(mesh: Mesh, points: [number, number][], material: number, seg = 96): void {
  // 단면을 부드럽게 잇는다 (Catmull-Rom)
  const at = (i: number) => points[Math.min(points.length - 1, Math.max(0, i))];
  const line: [number, number][] = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    for (let k = 0; k < 8; k += 1) {
      const t = k / 8;
      const mix = (c: 0 | 1) => {
        const [a, b, d, e] = [at(i - 1)[c], at(i)[c], at(i + 1)[c], at(i + 2)[c]];
        return 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t);
      };
      line.push([Math.max(0, mix(0)), mix(1)]);
    }
  }
  line.push(points[points.length - 1]);
  const first = mesh.data.length / 7;
  line.forEach(([r, y], i) => {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    // 위에서 아래로 훑으므로 바깥쪽은 (−dy, dr)
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nr = -(b[1] - a[1]) / l;
    const ny = (b[0] - a[0]) / l;
    for (let s = 0; s <= seg; s += 1) {
      const t = (s / seg) * Math.PI * 2;
      mesh.data.push(Math.sin(t) * r, y, Math.cos(t) * r, Math.sin(t) * nr, ny, Math.cos(t) * nr, material);
    }
  });
  for (let i = 0; i < line.length - 1; i += 1) {
    for (let s = 0; s < seg; s += 1) {
      const a = first + i * (seg + 1) + s;
      const b = a + seg + 1;
      mesh.index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
}

/** 양 끝이 둥근 받침 */
function pill(mesh: Mesh): void {
  const half = 2.5 * 0.43;
  const rad = 0.27;
  const seg = 40;
  const outline: [number, number, number, number][] = [];
  for (const side of [1, -1]) {
    for (let i = 0; i <= seg; i += 1) {
      const a = (i / seg) * Math.PI;
      const nx = Math.sin(a) * side;
      const nz = Math.cos(a) * side;
      outline.push([half * side, 0, nx, nz]);
    }
  }
  const n = outline.length;
  const bevel = 0.05;
  const rows: [number, number, number, number][] = []; // 안으로 들어온 만큼, 높이, 법선(바깥, 위)
  for (let i = 0; i <= 8; i += 1) {
    const a = (i / 8) * (Math.PI / 2);
    rows.push([bevel * (1 - Math.sin(a)), TRAY_TOP - bevel * (1 - Math.cos(a)), Math.sin(a), Math.cos(a)]);
  }
  rows.push([0, FLOOR + 0.02, 1, 0], [0.02, FLOOR, 0.7, -0.7]);
  const first = mesh.data.length / 7;
  for (const [inset, y, out, up] of rows) {
    for (const [ox, , nx, nz] of outline) {
      mesh.data.push(ox + nx * (rad - inset), y, TRAY_Z + nz * (rad - inset), nx * out, up, nz * out, 3);
    }
  }
  for (let r = 0; r < rows.length - 1; r += 1) {
    for (let i = 0; i < n; i += 1) {
      const a = first + r * n + i;
      const a2 = first + r * n + ((i + 1) % n);
      mesh.index.push(a, a + n, a2, a2, a + n, a2 + n);
    }
  }
  const top = mesh.data.length / 7;
  mesh.data.push(0, TRAY_TOP, TRAY_Z, 0, 1, 0, 2);
  for (const [ox, , nx, nz] of outline) mesh.data.push(ox + nx * (rad - bevel), TRAY_TOP, TRAY_Z + nz * (rad - bevel), 0, 1, 0, 2);
  for (let i = 0; i < n; i += 1) mesh.index.push(top, top + 1 + i, top + 1 + ((i + 1) % n));
}

function machineMesh(tray: boolean): Mesh {
  const mesh: Mesh = { data: [], index: [] };
  // 뚜껑 손잡이와 뚜껑
  lathe(mesh, [[0, 1.215], [0.05, 1.208], [0.085, 1.175], [0.075, 1.135], [0.06, 1.115]], 1, 48);
  lathe(mesh, [[0.02, 1.125], [0.14, 1.115], [0.25, 1.085], [0.325, 1.035], [0.335, 1.005], [0.31, 0.99]], 0, 64);
  // 유리를 받치는 금속 테
  lathe(mesh, [[0.5, -0.875], [0.585, -0.852], [0.65, -0.872], [0.668, -0.915], [0.65, -0.955], [0.6, -0.972]], 1);
  // 몸통
  lathe(mesh, [[0.6, -0.965], [0.645, -0.985], [0.67, -1.04], [0.69, -1.16], [0.725, -1.32], [0.775, -1.48], [0.84, -1.6], [0.87, -1.66], [0.872, -1.7], [0.85, -1.735], [0.8, -1.74]], 0);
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

/* ── 장면 ───────────────────────────────────────────────── */

const linear = (hex: string): Vec3 => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as Vec3;

export function createDrumScene(canvas: HTMLCanvasElement, view: SceneView): DrumScene | null {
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
  [[0, 3, 0], [1, 3, 12], [2, 1, 24]].forEach(([at, size, offset]) => {
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, 28, offset);
  });
  buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(solid.index), gl.STATIC_DRAW);
  gl.bindVertexArray(null);

  const sheet = gl.createTexture();
  trash.push(() => gl.deleteTexture(sheet));
  let last: SceneFrame | null = null;
  let gone = false;
  const upload = () => {
    if (gone || gl.isContextLost()) return;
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

  const spots = new Float32Array(MAX_BALLS * 4);
  const tints = new Float32Array(MAX_BALLS * 3);

  function draw(frame: SceneFrame): void {
    if (!gl || gone || gl.isContextLost()) return;
    last = frame;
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

    const use = (p: ReturnType<typeof program>) => {
      gl.useProgram(p.p);
      gl.uniformMatrix4fv(p.at('uVP'), false, cam.vp);
      gl.uniform3fv(p.at('uEye'), cam.eye);
      gl.uniform1f(p.at('uDark'), dark);
      gl.uniform1f(p.at('uTray'), view === 'main' ? 1 : 0);
      gl.uniform4fv(p.at('uBall[0]'), spots);
      gl.uniform3fv(p.at('uTint[0]'), tints);
      gl.uniform1i(p.at('uCount'), order.length);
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
    gl.uniform3fv(solidP.at('uPaint'), PAINT);
    gl.bindVertexArray(solidA);
    gl.drawElements(gl.TRIANGLES, solid.index.length, gl.UNSIGNED_INT, 0);

    use(ballP);
    gl.uniform1i(ballP.at('uNum'), 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sheet);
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
