import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
{
const $ = id => document.getElementById(id);
const stage = $('snow-stage');
if (!stage) throw new Error('Snow stage missing');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); }
catch (e) { stage.remove(); throw e; }
const DPR = Math.min(window.devicePixelRatio || 1, 2);
renderer.setPixelRatio(DPR);
stage.appendChild(renderer.domElement);
const gl = renderer.getContext();
const hwMaxPt = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1] || 64;

const scene = new THREE.Scene();
const FOV = 55, TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 100);

const bgU = {
  uRes: { value: new THREE.Vector2() }, uTime: { value: 0 }, uPar: { value: new THREE.Vector2() },
  uWindOff: { value: 0 }, uSnow: { value: 0.6 }, uLampOn: { value: 1 },
  uLampHead: { value: new THREE.Vector2() }, uLampBase: { value: new THREE.Vector2() }, uLampScale: { value: 0.15 }
};
const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: bgU, depthTest: false, depthWrite: false,
  vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
precision highp float;
uniform vec2 uRes, uPar, uLampHead, uLampBase;
uniform float uTime, uWindOff, uSnow, uLampOn, uLampScale;
float h11(float n){ return fract(sin(n*0.1731)*43758.5453); }
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<5;i++){ v+=a*noise(p); p=p*2.03+17.1; a*=0.5; } return v; }
float sdBox(vec2 p, vec2 c, vec2 h){ vec2 d=abs(p-c)-h; return length(max(d,0.0))+min(max(d.x,d.y),0.0); }

const vec3 skyTop  = vec3(0.022,0.036,0.072);
const vec3 fogC    = vec3(0.150,0.192,0.270);
const vec3 snowLit = vec3(0.520,0.590,0.720);
const vec3 treeDk  = vec3(0.012,0.024,0.034);
const vec3 warm    = vec3(1.000,0.700,0.400);

vec3 pines(vec2 p, float sc, float seed, float base, float dens){
  vec2 q = p*sc;
  float aa = sc*1.2/uRes.y;
  float gnd = base*sc + (noise(vec2(q.x*0.18, seed))-0.5)*0.9;
  float tree = 0.0, cap = 0.0;
  for(int k=-2;k<=2;k++){
    float c = floor(q.x)+float(k);
    if(h11(c*3.71+seed*11.0) > dens) continue;
    float r  = h11(c*12.97+seed*1.3);
    float cx = c+0.5+(r-0.5)*0.7;
    float ht = 1.8+2.6*h11(c*7.31+seed*3.1);
    float gy = base*sc + (noise(vec2(cx*0.18, seed))-0.5)*0.9;
    float y  = (q.y-gy)/ht;
    if(y < -0.05 || y > 1.0) continue;
    float yy = max(y, 0.0);
    float tiers = 8.0+floor(r*6.0);
    float side = sign(q.x-cx);
    float t = fract((1.0-yy)*tiers + side*0.18*noise(vec2(c, yy*3.0)));
    float dx = abs(q.x-cx);
    float jag = (fbm(vec2(q.y*7.0 + side*3.1, c*1.7))-0.5)*0.34*(1.0-yy*0.6)
              + (noise(vec2(q.y*30.0, c+side))-0.5)*0.10;
    float droop = 1.0 - 0.10*smoothstep(0.0, 1.0, dx/(0.3*ht+0.01));
    float w = (1.0-yy)*0.29*ht*(0.55+0.45*pow(t, 0.7)) + 0.02 + jag*(0.4+0.6*(1.0-yy));
    float m = (1.0-smoothstep(w-aa, w+aa, dx))*smoothstep(0.02, 0.05, y*droop);
    float trunk = (1.0-smoothstep(0.035-aa, 0.035+aa, dx))*step(y, 0.06);
    m = max(m, trunk);
    tree = max(tree, m);
    float edge = smoothstep(w*0.35, w, dx);
    float patchy = smoothstep(0.42, 0.7, noise(q*vec2(10.0, 22.0)+c*3.0));
    cap = max(cap, m*step(0.05,y)*smoothstep(0.30,0.0,t)*mix(0.35, 1.0, edge)*patchy);
  }
  float g = 1.0-smoothstep(-aa, aa, q.y-gnd);
  return vec3(tree, cap, g);
}

void layer(inout vec3 col, vec2 p, float sc, float seed, float base, float dens, float fogAmt, float capK){
  vec3 L = pines(p, sc, seed, base, dens);
  vec3 tc = mix(treeDk, fogC, fogAmt);
  vec3 sc2 = mix(snowLit*0.92, fogC, fogAmt*0.85);
  col = mix(col, sc2, L.z);
  col = mix(col, tc, L.x);
  col = mix(col, sc2*0.95, L.y*capK);
}

void mist(inout vec3 col, vec2 p, float base, float k, float amt){
  float m = fbm(vec2(p.x*1.6 - uWindOff*k, p.y*7.0 + uTime*0.02));
  float band = exp(-max(p.y-base, 0.0)*14.0) * smoothstep(base-0.12, base, p.y);
  col = mix(col, fogC*1.18, clamp(m*band*amt, 0.0, 1.0));
}

void main(){
  vec2 p = (gl_FragCoord.xy - 0.5*uRes)/uRes.y;

  vec3 col = mix(fogC*1.05, skyTop, smoothstep(-0.05, 0.55, p.y));
  float cl = fbm(vec2(p.x*1.4 + uWindOff*0.003, p.y*3.2 + uTime*0.006));
  col *= 0.80 + 0.42*cl;
  vec2 moon = vec2(-0.38 - uPar.x*0.0006, 0.30);
  float dm = length(p - moon);
  col += vec3(0.40,0.47,0.60)*(0.30*exp(-dm*5.5) + 0.10*exp(-dm*1.6));
  col += vec3(0.55,0.60,0.70)*0.22*(1.0-smoothstep(0.028, 0.040, dm))*(0.6+0.4*cl);

  vec2 pm = p + uPar*0.0015;
  float ridge = 0.025 + 0.15*fbm(vec2(pm.x*1.3 + 4.0, 1.7)) - 0.06;
  float mMask = 1.0 - smoothstep(-1.0/uRes.y, 1.0/uRes.y, pm.y - ridge);
  float streak = fbm(vec2(pm.x*9.0, pm.y*26.0 + pm.x*6.0));
  vec3 mc = mix(vec3(0.33,0.39,0.50)*(0.75+0.35*streak), fogC, 0.62);
  col = mix(col, mc, mMask);
  mist(col, pm, -0.01, 0.002, 0.65);

  layer(col, p + uPar*0.005, 34.0, 1.0, -0.03, 0.95, 0.80, 0.25);
  mist(col, p, -0.035, 0.004, 0.55);
  layer(col, p + uPar*0.014, 16.0, 2.0, -0.075, 0.85, 0.56, 0.55);
  mist(col, p, -0.08, 0.008, 0.45);
  layer(col, p + uPar*0.038, 9.5, 3.0, -0.125, 0.5, 0.34, 0.7);
  mist(col, p, -0.13, 0.015, 0.35);

  vec2 pg = p + uPar*max(-p.y, 0.02)/(1.7*2.0*0.5206);
  float gy = -0.17 - (pg.y-p.y) + 0.014*sin(pg.x*3.0+1.0) + (noise(vec2(pg.x*2.2, 3.0))-0.5)*0.035;
  float gMask = 1.0 - smoothstep(-1.2/uRes.y, 1.2/uRes.y, p.y - gy);
  float depth = gy - p.y;
  float drift = noise(vec2(pg.x*3.5/(depth+0.08), depth*30.0));
  vec3 gc = snowLit*(0.70 + 0.30*smoothstep(-0.5, gy, p.y))*(0.88 + 0.18*drift);
  gc = mix(gc, fogC*1.2, 0.35*smoothstep(0.12, 0.0, depth));

  vec2 lp = (p - uLampBase)/uLampScale;
  float pool = exp(-(lp.x*lp.x + (lp.y/0.24)*(lp.y/0.24))/5.0) * uLampOn;
  gc += warm*pool*0.55;
  float hs = h21(floor(gl_FragCoord.xy/1.5));
  float tw = pow(max(0.0, sin(uTime*1.7 + hs*90.0 + uPar.x*40.0)), 24.0);
  gc += vec3(0.9,0.95,1.0)*step(0.985, hs)*tw*(0.35 + 1.8*pool)*smoothstep(0.0, 0.02, depth);
  col = mix(col, gc, gMask);

  float m2p = 1.0/(uRes.y*uLampScale);
  float aa = 1.2*m2p;
  vec2 lc = (p - uLampHead)/uLampScale;
  float baseY = (uLampBase.y - uLampHead.y)/uLampScale;
  float dark = 0.0;
  dark = max(dark, 1.0-smoothstep(-aa, aa, sdBox(lc, vec2(0.0, (baseY-0.21)*0.5), vec2(0.032, abs(baseY+0.21)*0.5))));
  dark = max(dark, 1.0-smoothstep(-aa, aa, sdBox(lc, vec2(0.0, baseY+0.2), vec2(0.065, 0.2))));
  dark = max(dark, 1.0-smoothstep(-aa, aa, sdBox(lc, vec2(0.0, -0.27), vec2(0.055, 0.05))));
  dark = max(dark, 1.0-smoothstep(-aa, aa, sdBox(lc, vec2(0.0, -0.195), vec2(0.15, 0.022))));
  dark = max(dark, 1.0-smoothstep(-aa, aa, sdBox(lc, vec2(0.0, 0.135), vec2(0.16, 0.018))));
  float frame = 1.0-smoothstep(-aa, aa, sdBox(lc, vec2(0.0, -0.03), vec2(0.13, 0.155)));
  float glass = 1.0-smoothstep(-aa, aa, sdBox(lc, vec2(0.0, -0.03), vec2(0.105, 0.14)));
  float mull  = 1.0-smoothstep(-aa, aa, abs(lc.x)-0.008);
  float ry = (lc.y-0.15)/0.17;
  float hw = 0.20*(1.0-ry) + 0.012;
  float roof = (1.0-smoothstep(hw-aa, hw+aa, abs(lc.x))) * step(0.0, ry) * step(ry, 1.0);
  float snowCap = roof * smoothstep(0.045, 0.0, hw - abs(lc.x) + 0.02*(ry-0.5));
  snowCap = max(snowCap, (1.0-smoothstep(-aa, aa, length(lc-vec2(0.0,0.33))-0.03)));
  vec3 lampDark = vec3(0.02,0.022,0.03);
  col = mix(col, lampDark, max(dark, max(frame, roof)));
  vec3 glassC = mix(vec3(0.05,0.05,0.06), vec3(1.6,1.18,0.72), uLampOn);
  col = mix(col, glassC*(0.85+0.15*(1.0-abs(lc.x)/0.105)), glass*(1.0-mull*0.85));
  col = mix(col, snowLit*1.25 + warm*0.18*uLampOn, snowCap*0.95);
  col = mix(col, snowLit*1.1, (1.0-smoothstep(-aa, aa, sdBox(lc, vec2(0.0, 0.158), vec2(0.165, 0.008))))*0.8);

  float d = length(lc - vec2(0.0, -0.03));
  float glow = 0.85*exp(-d*d*9.0) + 0.30*exp(-d*1.6) + (0.10 + 0.10*uSnow)/(1.0 + d*d*0.35);
  col += warm*glow*uLampOn*(1.0 - glass*0.6);

  col = mix(col, fogC*1.25, 0.06 + 0.07*uSnow);

  col = pow(max(col, 0.0), vec3(0.95));
  col += (h21(gl_FragCoord.xy + fract(uTime*7.3)*311.0) - 0.5)*0.022;
  gl_FragColor = vec4(col, 1.0);
}`
}));
bg.frustumCulled = false; bg.renderOrder = -1;
scene.add(bg);

const MAX = 42000;
const seed = new Float32Array(MAX * 4), prop = new Float32Array(MAX * 4);
const NEAR = 0.45, FAR = 42;
for (let i = 0; i < MAX; i++) {
  const r = Math.random();
  const z = Math.random() < 0.07
    ? NEAR + Math.pow(Math.random(), 0.8) * 5.5
    : NEAR + (FAR - NEAR) * Math.cbrt(r);
  seed.set([Math.random(), Math.random(), z, Math.random()], i * 4);
  const s = Math.random();
  prop.set([
    0.0028 + 0.0085 * s * s,
    0.65 + 0.7 * Math.random(),
    0.04 + 0.32 * Math.random() * Math.random(),
    0.5 + 1.4 * Math.random()
  ], i * 4);
}
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
geo.setAttribute('aProp', new THREE.BufferAttribute(prop, 4));

const snowU = {
  uTime: { value: 0 }, uFall: { value: 0 }, uWindOff: { value: 0 }, uTan: { value: TAN }, uAspect: { value: 1 },
  uFocus: { value: 5 }, uAperture: { value: 18 }, uPxScale: { value: 1000 }, uMaxPt: { value: 160 },
  uGround: { value: -1.7 }, uLamp: { value: new THREE.Vector3() }, uLampOn: { value: 1 }
};
const snow = new THREE.Points(geo, new THREE.ShaderMaterial({
  uniforms: snowU, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `
attribute vec4 aSeed; attribute vec4 aProp;
uniform float uTime, uFall, uWindOff, uTan, uAspect, uFocus, uAperture, uPxScale, uMaxPt, uGround, uLampOn;
uniform vec3 uLamp;
varying float vAlpha; varying float vBlur; varying vec3 vCol; varying float vSeed;
void main(){
  float z = aSeed.z;
  float h = z*uTan*1.2 + 0.55;
  float w = z*uTan*uAspect*1.2 + 0.55;
  float yN = fract(aSeed.y - uFall*aProp.y/(2.0*h));
  float xN = fract(aSeed.x + uWindOff*(0.75 + 0.5*aSeed.w)/(2.0*w));
  vec3 pos = vec3((xN*2.0-1.0)*w, (yN*2.0-1.0)*h, -z);
  float t = uTime, f = aProp.w, A = aProp.z;
  pos.x += sin(t*f + aSeed.w*40.0)*A + sin(t*0.37*f + aSeed.y*20.0)*A*0.6;
  pos.z += cos(t*f*0.8 + aSeed.w*30.0)*A*0.6;
  pos.y += sin(t*f*0.6 + aSeed.x*30.0)*A*0.3;
  float zz = -pos.z;

  float base = aProp.x*uPxScale/zz;
  float coc = uAperture*abs(zz - uFocus)/zz * (zz > uFocus ? 0.45 : 1.0);
  float d = clamp(max(max(base, coc), 1.5), 1.5, uMaxPt);
  float energy = (base*base + 0.35)/(d*d);
  vAlpha = clamp(energy*1.7, 0.0, 1.0);
  vAlpha = max(vAlpha, 0.05*smoothstep(18.0, 90.0, d));
  vAlpha *= mix(1.0, 0.42, smoothstep(8.0, 40.0, zz));
  vAlpha *= smoothstep(uGround - 0.02, uGround + 0.3, pos.y);
  vBlur = clamp((d - base)/d, 0.0, 1.0);

  vec3 dv = pos - uLamp; dv.y *= 0.75;
  float L = uLampOn*(3.2/(1.0 + dot(dv,dv)*0.9) + 0.35*exp(-dot(dv,dv)*0.04));
  vCol = vec3(0.80,0.86,1.0)*(0.62 + 0.45*aSeed.w) + vec3(1.0,0.72,0.42)*L;
  vSeed = aSeed.w;
  gl_PointSize = d;
  gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
}`,
  fragmentShader: `
precision highp float;
varying float vAlpha; varying float vBlur; varying vec3 vCol; varying float vSeed;
void main(){
  vec2 c = gl_PointCoord*2.0 - 1.0;
  float r = length(c);
  float ang = atan(c.y, c.x);
  r *= 1.0 + 0.12*(1.0 - vBlur)*sin(6.0*ang + vSeed*6.283)*smoothstep(0.2, 0.9, r);
  float crisp = exp(-r*r*3.4)*(1.0 - smoothstep(0.85, 1.0, r));
  float disc = (1.0 - smoothstep(0.84, 1.0, r))*(0.78 + 0.32*smoothstep(0.5, 0.95, r));
  float a = mix(crisp, disc, smoothstep(0.2, 0.65, vBlur)) * vAlpha;
  if(a < 0.002) discard;
  gl_FragColor = vec4(vCol, a);
}`
}));
snow.frustumCulled = false;
scene.add(snow);

const focusDist = v => 0.9 * Math.pow(30 / 0.9, v);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
let focusValue = 0.42;
let windBase = 0.18;
let lampOn = true;
let fastWind = false;
const lampBtn = $('snowLamp'), fastBtn = $('snowFast'), windEl = $('snowWind'), windOut = $('snowWindOut');
const setLamp = on => { lampOn = on; if (lampBtn) lampBtn.setAttribute('aria-pressed', String(on)); };
const syncWind = () => {
  if (!windOut || !windEl) return;
  const w = +windEl.value * (fastWind ? 2.2 : 1);
  windOut.textContent = Math.abs(w) < 0.06 ? 'Still' : (w < 0 ? '← ' : '') + Math.round(Math.abs(w) * 30) + ' km/h' + (w > 0 ? ' →' : '');
};
const setFast = on => { fastWind = on; if (fastBtn) fastBtn.setAttribute('aria-pressed', String(on)); syncWind(); };
lampBtn?.addEventListener('click', () => setLamp(!lampOn));
fastBtn?.addEventListener('click', () => setFast(!fastWind));
windEl?.addEventListener('input', () => { windBase = +windEl.value; syncWind(); });
syncWind();
addEventListener('wheel', e => { focusValue = clamp(focusValue - e.deltaY * 0.0006, 0, 1); }, { passive: true });
addEventListener('keydown', e => {
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  if (e.key === 'l' || e.key === 'L') setLamp(!lampOn);
  if (e.key === 'f' || e.key === 'F') setFast(!fastWind);
});

let tmx = 0, tmy = 0, mx = 0, my = 0, pointerIn = false;
addEventListener('pointermove', e => {
  tmx = (e.clientX / innerWidth) * 2 - 1;
  tmy = -((e.clientY / innerHeight) * 2 - 1);
  pointerIn = true;
});
document.addEventListener('pointerleave', () => { pointerIn = false; });

const lampWorld = new THREE.Vector3(2.6, 1.15, -6.2);
const lampFoot = new THREE.Vector3(2.6, -1.7, -6.2);
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  const bh = h * DPR;
  bgU.uRes.value.set(w * DPR, bh);
  snowU.uAspect.value = w / h;
  snowU.uPxScale.value = bh / (2 * TAN);
  snowU.uAperture.value = 0.018 * bh;
  snowU.uMaxPt.value = Math.min(hwMaxPt, 170 * DPR);
  const halfW = -lampWorld.z * TAN * (w / h);
  const lx = Math.min(2.6, halfW * 0.6);
  lampWorld.x = lx; lampFoot.x = lx;
}
addEventListener('resize', resize);
resize();

const v = new THREE.Vector3(), v2 = new THREE.Vector3();
const toP = (vec, out) => { vec.project(camera); out.set(vec.x * 0.5 * camera.aspect, vec.y * 0.5); return out; };
let last = performance.now(), t = 0, fall = 0, windOff = 0, wind = 0, focusCur = focusDist(focusValue), lampK = 1, snowK = 0.62;
const speed = reduce ? 0.45 : 1;

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05) * speed; last = now;
  t += dt;
  const k = Math.min(1, dt * 2.2);
  if (!pointerIn) { tmx *= 0.98; tmy *= 0.98; }
  mx += (tmx - mx) * k; my += (tmy - my) * k;

  snowK += (0.62 - snowK) * Math.min(1, dt * 1.5);
  const base = windBase * (fastWind ? 2.2 : 1) * 8.3;
  const gust = Math.sin(t * 0.21) * 0.6 + Math.sin(t * 0.53 + 1.3) * 0.3 + Math.sin(t * 1.7 + 4) * 0.1;
  const target = base + mx * 2.6 + gust * (0.5 + Math.abs(base) * 0.25 + snowK * 0.6);
  wind += (target - wind) * Math.min(1, dt * 1.1);
  windOff += wind * dt;
  fall += dt * (0.8 + 0.5 * snowK) * (fastWind ? 1.35 : 1);
  focusCur += (focusDist(focusValue) - focusCur) * Math.min(1, dt * 3);
  lampK += ((lampOn ? 1 : 0) - lampK) * Math.min(1, dt * (lampOn ? 6 : 3));

  camera.position.set(mx * 0.22, my * 0.1, 0);
  camera.updateMatrixWorld();

  geo.setDrawRange(0, Math.floor(MAX * (0.12 + 0.88 * snowK)));
  snowU.uTime.value = t; snowU.uFall.value = fall; snowU.uWindOff.value = windOff;
  snowU.uFocus.value = focusCur; snowU.uLampOn.value = lampK; snowU.uLamp.value.copy(lampWorld);

  bgU.uTime.value = t; bgU.uWindOff.value = windOff; bgU.uSnow.value = snowK; bgU.uLampOn.value = lampK;
  bgU.uPar.value.set(camera.position.x, camera.position.y);
  toP(v.copy(lampWorld), bgU.uLampHead.value);
  toP(v.copy(lampFoot), bgU.uLampBase.value);
  const p0 = toP(v.copy(lampWorld), new THREE.Vector2());
  const p1 = toP(v2.copy(lampWorld).add(new THREE.Vector3(1, 0, 0)), new THREE.Vector2());
  bgU.uLampScale.value = p1.x - p0.x;

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
}
const $ = id => document.getElementById(id);
const panel = $('snowControls');
const showBtn = $('snowShow');
const closeBtn = $('snowClose');
const stage = $('snow-stage');
const veil = document.querySelector('.snow-veil');

const syncShow = () => {
  const sceneOn = document.documentElement.dataset.snow !== 'off';
  const panelOn = document.documentElement.dataset.snowPanel !== 'off';
  const show = !sceneOn || (sceneOn && !panelOn);
  if (showBtn) { showBtn.hidden = !show; showBtn.style.display = show ? 'inline-flex' : 'none'; }
};
const setScene = (on, emit) => {
  const v = !!on;
  document.documentElement.dataset.snow = v ? 'on' : 'off';
  if (stage) stage.style.display = v ? '' : 'none';
  if (veil) veil.style.display = v ? '' : 'none';
  if (!v) { if (panel) { panel.hidden = true; panel.style.display = 'none'; } }
  else { const p = (localStorage.getItem('scan2dine:snowPanel') || 'on') !== 'off'; setPanel(p); }
  try { localStorage.setItem('scan2dine:snow', v ? 'on' : 'off'); } catch {}
  syncShow();
  if (emit) window.dispatchEvent(new CustomEvent('scan2dine:snow', { detail: { on: v } }));
};
const setPanel = (on) => {
  const v = !!on;
  document.documentElement.dataset.snowPanel = v ? 'on' : 'off';
  if (panel) { panel.hidden = !v; panel.style.display = v ? '' : 'none'; }
  try { localStorage.setItem('scan2dine:snowPanel', v ? 'on' : 'off'); } catch {}
  syncShow();
};

let savedScene = 'on';
try { savedScene = localStorage.getItem('scan2dine:snow') || 'on'; } catch {}
setScene(savedScene !== 'off', false);

closeBtn?.addEventListener('click', () => setPanel(false));
showBtn?.addEventListener('click', () => {
  const sceneOn = document.documentElement.dataset.snow !== 'off';
  if (!sceneOn) { try { localStorage.setItem('scan2dine:snowPanel', 'on'); } catch {} setScene(true, true); }
  else { setPanel(true); }
});
window.addEventListener('scan2dine:snow', e => {
  if (e?.detail && typeof e.detail.on === 'boolean') setScene(e.detail.on, false);
});
