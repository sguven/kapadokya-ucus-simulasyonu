import * as T from '../vendor/three.module.min.js';
import { SIZE, SEG, RUNWAY, grid, height, noise, smooth } from './terrain.js';

export const SUN = new T.Vector3(0.72, 0.36, 0.42).normalize();
const HORIZON = new T.Color('#f3cfae');

function rng(seed) { return () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296; }

const GLSL_NOISE = `
float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}`;

// Rose-valley strata on slopes, vineyard and wheat parcels on level ground.
function groundMaterial() {
  const m = new T.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;varying vec3 vN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;vN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;varying vec3 vN;${GLSL_NOISE}`)
      .replace('#include <color_fragment>', `
      vec2 p=vW.xz; if(abs(p.x)<14.9&&abs(p.y)<749.9) discard; // the runway deck fills this hole
      float dist=length(vW-cameraPosition);
      float near=1.-smoothstep(90.,800.,dist);
      float big=n2(p/420.), mid=n2(p/60.), fine=n2(p/3.5);
      float slope=1.-normalize(vN).y;
      vec2 q=p+vec2(n2(p/300.)*90.,n2(p/300.+7.)*90.);
      vec2 cell=floor(q/vec2(170.,110.)), in_=fract(q/vec2(170.,110.));
      float id=h2(cell);
      vec3 soil=mix(vec3(.62,.49,.34),vec3(.72,.60,.42),mid);
      vec3 parcel=id<.3?vec3(.45,.47,.25):id<.55?vec3(.76,.63,.36):id<.72?vec3(.56,.41,.28):soil;
      float rows=.5+.5*sin((id<.5?q.x:q.y)*1.1);
      parcel*=1.-near*.22*rows*step(id,.72);
      float hedge=step(.025,in_.x)*step(.035,in_.y);
      vec3 flat_=mix(soil*.8,parcel,hedge);
      flat_=mix(soil,flat_,smoothstep(.3,.5,big));
      float y=vW.y+mid*7.+big*12.;
      float band=.5+.5*sin(y*.42), b2=.5+.5*sin(y*.17+1.);
      vec3 rock=mix(vec3(.84,.63,.50),vec3(.93,.83,.68),band);
      rock=mix(rock,vec3(.76,.48,.39),b2*.55);
      vec3 g=mix(flat_,rock,smoothstep(.006,.05,slope+(mid-.5)*.012));
      g*=.9+.2*mix(.5,fine,near);
      diffuseColor.rgb=pow(g,vec3(1.9));`);
  };
  return m;
}

function terrainMesh() {
  const geo = new T.PlaneGeometry(SIZE, SIZE, SEG, SEG).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, grid[i]);
  geo.computeVertexNormals();
  const mat = groundMaterial();
  const mesh = new T.Mesh(geo, mat); mesh.receiveShadow = true;
  const far = new T.Mesh(new T.PlaneGeometry(120000, 120000).rotateX(-Math.PI / 2), mat);
  far.position.y = -6;
  const g = new T.Group(); g.add(mesh, far); return g;
}

function sky() {
  const m = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: SUN }, hz: { value: HORIZON } },
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 sun;uniform vec3 hz;void main(){vec3 v=normalize(d);float y=max(v.y,0.);
      vec3 top=vec3(.055,.16,.38),mid=vec3(.33,.48,.66);
      vec3 c=mix(hz,mid,smoothstep(0.,.28,y));c=mix(c,top,smoothstep(.2,.95,y));
      float s=max(dot(v,sun),0.);c+=vec3(1.,.62,.3)*(pow(s,8.)*.22+pow(s,90.)*.35);
      c=mix(c,vec3(1.6,1.4,1.1),smoothstep(.9994,.9997,s));
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
  const s = new T.Mesh(new T.SphereGeometry(40000, 32, 20), m); s.frustumCulled = false; s.renderOrder = -2; return s;
}

// Mount Erciyes, the snow-capped volcano on the region's skyline.
function erciyes() {
  const geo = new T.ConeGeometry(9500, 3000, 96, 28, true), p = geo.attributes.position, col = [];
  const snow = new T.Color('#fbf1ea'), rock = new T.Color('#8f8ba0'), c = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const t = (p.getY(i) + 1500) / 3000, a = Math.atan2(p.getZ(i), p.getX(i));
    const r = Math.pow(1 - t, 1.5) * 9500 + 240, n = noise(Math.cos(a) * 5 + 20, Math.sin(a) * 5 + t * 5 + 20);
    const rr = r * (.8 + n * .4);
    p.setXYZ(i, Math.cos(a) * rr, t * 3000 * (.93 + noise(a * 3 + 30, 4) * .1), Math.sin(a) * rr);
    c.copy(rock).lerp(snow, smooth(.42, .6, t + (noise(a * 9 + 40, t * 8) - .5) * .35));
    c.lerp(HORIZON, .62 - t * .34); col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  const m = new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, fog: false }));
  m.position.set(15500, -60, -25000); return m;
}

function runway() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 4096;
  const x = c.getContext('2d'), L = RUNWAY.half * 2, py = 4096 / L, px = 256 / RUNWAY.width;
  x.fillStyle = '#77716c'; x.fillRect(0, 0, 256, 4096);
  const r = rng(5);
  for (let i = 0; i < 5000; i++) { x.fillStyle = `rgba(${r() < .5 ? '0,0,0' : '255,240,220'},.05)`; x.fillRect(r() * 256, r() * 4096, 3 + r() * 16, 4 + r() * 40); }
  x.fillStyle = '#efe9dc';
  x.fillRect(5, 0, 4, 4096); x.fillRect(247, 0, 4, 4096);
  for (let m = 110; m < L - 110; m += 50) x.fillRect(124, m * py, 8, 28 * py);
  for (const end of [0, 1]) {
    x.save(); if (end) { x.translate(256, 4096); x.rotate(Math.PI); }
    for (let k = 0; k < 8; k++) x.fillRect(22 + k * 28 + (k > 3 ? 4 : 0), 8 * py, 12, 28 * py);
    for (const s of [-1, 1]) {
      x.fillRect(128 + s * 6.5 * px - 14, 260 * py, 28, 40 * py);
      x.fillStyle = 'rgba(20,18,20,.35)'; x.fillRect(128 + s * 2 * px - 14, 240 * py, 28, 190 * py); x.fillStyle = '#efe9dc';
    }
    // Numbers are stretched along the runway, as on real pavement.
    x.translate(128, 62 * py); x.rotate(Math.PI); x.scale(1, py / px); x.font = '700 92px B612, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(end ? '36' : '18', 0, 0); x.restore();
  }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 16;
  const g = new T.Group();
  const deck = new T.Mesh(new T.PlaneGeometry(RUNWAY.width, L).rotateX(-Math.PI / 2),
    new T.MeshLambertMaterial({ map: t, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  deck.position.y = .06; deck.receiveShadow = true; g.add(deck);
  const lights = new T.InstancedMesh(new T.SphereGeometry(.28, 6, 5), new T.MeshBasicMaterial({ color: 0xffffff }), 2 * 26 + 2 * 12);
  const M = new T.Matrix4(); let n = 0; const col = new T.Color();
  for (const s of [-1, 1]) for (let i = 0; i < 26; i++) { M.makeTranslation(s * 16.5, .35, -750 + i * 60); lights.setMatrixAt(n, M); lights.setColorAt(n++, col.set('#fff3cf')); }
  for (const s of [-1, 1]) for (let i = 0; i < 12; i++) { M.makeTranslation(-13.75 + i * 2.5, .35, s * 752); lights.setMatrixAt(n, M); lights.setColorAt(n++, col.set(s > 0 ? '#3ee08a' : '#ff4a3a')); }
  g.add(lights);
  // Fixed-size dots keep the runway findable from far away.
  const pts = []; for (const s of [-1, 1]) for (let i = 0; i < 26; i++) pts.push(s * 16.5, .8, -750 + i * 60);
  const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  g.add(new T.Points(pg, new T.PointsMaterial({ color: '#fff6d8', size: 2.5, sizeAttenuation: false, fog: false }))); return g;
}

function airfield() {
  const g = new T.Group(), lam = c => new T.MeshLambertMaterial({ color: c });
  const box = (w, h, d, c, x, y, z) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), lam(c)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const apron = new T.Mesh(new T.PlaneGeometry(120, 190).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ color: '#7b756e', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  apron.position.set(95, .04, 420); apron.receiveShadow = true; g.add(apron);
  const link = new T.Mesh(new T.PlaneGeometry(24, 16).rotateX(-Math.PI / 2), apron.material); link.position.set(26, .04, 480); g.add(link);
  for (let i = 0; i < 3; i++) {
    const z = 360 + i * 48;
    box(30, 7, 36, '#d9c4a3', 130, 3.5, z); box(.4, 6, 26, '#2f4a56', 114.9, 3, z);
    const roof = new T.Mesh(new T.CylinderGeometry(18.6, 18.6, 31, 20, 1, false, -.95, 1.9), lam('#a5482f'));
    roof.rotation.z = Math.PI / 2; roof.rotation.y = 0; roof.scale.set(1, 1, 1); roof.position.set(130, -4, z); roof.rotation.x = 0;
    roof.geometry.rotateY(Math.PI / 2 * 0); roof.castShadow = true;
    // Barrel roof: axis along x, arc facing up.
    roof.rotation.set(0, 0, 0); roof.geometry = new T.CylinderGeometry(18.6, 18.6, 31, 20, 1, false, Math.PI / 2 - .97, 1.94).rotateZ(Math.PI / 2);
    g.add(roof);
  }
  box(7, 15, 7, '#e5d6bb', 75, 7.5, 300); box(10, 4, 10, '#2f4a56', 75, 17, 300); box(11, .8, 11, '#a5482f', 75, 19.3, 300);
  // Windsock
  const pole = new T.Mesh(new T.CylinderGeometry(.12, .12, 7), lam('#efe9dc')); pole.position.set(-40, 3.5, 560); g.add(pole);
  const sock = new T.Mesh(new T.CylinderGeometry(.7, .35, 4, 10, 1, true), new T.MeshLambertMaterial({ color: '#e2572b', side: T.DoubleSide }));
  sock.position.set(-39.4, 5, 560); sock.rotation.z = .25; g.add(sock);
  return g;
}

function instanced(geo, mat, items, shadow = true) {
  const m = new T.InstancedMesh(geo, mat, items.length), M = new T.Matrix4(), Q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0);
  items.forEach((o, i) => {
    M.compose(new T.Vector3(o.x, o.y, o.z), Q.setFromAxisAngle(Y, o.r || 0), new T.Vector3(o.sx, o.sy, o.sz ?? o.sx)); m.setMatrixAt(i, M);
    if (o.c) m.setColorAt(i, o.c);
  });
  m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; return m;
}

const lathe = pts => new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), 9);

function chimneys(solids) {
  const r = rng(42), body = [], caps = [], gates = [[-1150, -4000], [-2350, -4250], [-3450, -3600], [-3950, -2450], [-3950, -1150], [-3750, 150], [-3300, 1400], [-2700, 2600]];
  for (let k = 0; k < 46; k++) {
    let cx, cz;
    if (k < 24) { const g = gates[k % 8]; cx = g[0] + (r() - .5) * 900; cz = g[1] + (r() - .5) * 900; }
    else { cx = (r() - .5) * 15000; cz = (r() - .5) * 15000; }
    if (Math.abs(cx) < 1000 && Math.abs(cz) < 5500) continue;
    for (let i = 0; i < 26; i++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * 190, x = cx + Math.cos(a) * d * 1.6, z = cz + Math.sin(a) * d, y = height(x, z);
      const h = 12 + r() * r() * 34, w = h * (.17 + r() * .1), rot = r() * 6;
      const c = new T.Color().setHSL(.065 + r() * .025, .42 + r() * .16, .5 + r() * .12);
      body.push({ x, y: y - 2, z, sx: w, sy: h, r: rot, c });
      if (r() < .7) caps.push({ x: x + w * .06, y: y - 2 + h * .93, z, sx: w * .62, sy: h * .16, r: rot, c: new T.Color('#6f5548').offsetHSL(0, 0, r() * .08) });
      solids.push({ x, z, r: w * .7 + 1, top: y + h * 1.06 });
    }
  }
  const g = new T.Group(), mat = new T.MeshLambertMaterial({ flatShading: true });
  g.add(instanced(lathe([[1.25, 0], [1, .12], [.78, .4], [.52, .72], [.34, .95], [0, 1]]), mat, body));
  g.add(instanced(lathe([[.5, 0], [1, .12], [.86, .45], [.3, .85], [0, 1]]), mat, caps));
  return g;
}

function village(solids) {
  // A castle rock with stone houses stepping down its foot.
  const g = new T.Group(), r = rng(9), cx = 2300, cz = -1500, base = height(cx, cz);
  const rock = new T.Mesh(lathe([[125, -20], [96, 14], [66, 38], [47, 66], [31, 84], [12, 97], [0, 99]]), new T.MeshLambertMaterial({ color: '#d8b48d', flatShading: true }));
  const p = rock.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { const s = .85 + noise(p.getX(i) / 30 + 50, p.getY(i) / 22 + p.getZ(i) / 30 + 50) * .4; p.setX(i, p.getX(i) * s); p.setZ(i, p.getZ(i) * s); }
  rock.geometry.computeVertexNormals(); rock.position.set(cx, base, cz); rock.castShadow = true; g.add(rock);
  solids.push({ x: cx, z: cz, r: 48, top: base + 98 });
  const houses = [], roofs = [], tones = ['#ead9bc', '#dcc29b', '#e6cfae', '#cfae85'];
  for (let i = 0; i < 190; i++) {
    const a = r() * 6.28, d = 105 + r() * 260, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, w = 8 + r() * 7, h = 5 + r() * 6, rot = Math.round(a * 4) / 4;
    houses.push({ x, y: height(x, z) + h / 2 - 2, z, sx: w, sy: h + 3, sz: 8 + r() * 5, r: rot, c: new T.Color(tones[i % 4]) });
    if (r() < .4) roofs.push({ x, y: height(x, z) + h - .4, z, sx: w * 1.06, sy: .7, sz: 10, r: rot, c: new T.Color('#a5563c') });
  }
  const mat = new T.MeshLambertMaterial();
  g.add(instanced(new T.BoxGeometry(1, 1, 1), mat, houses), instanced(new T.BoxGeometry(1, 1, 1), mat, roofs)); return g;
}

function trees() {
  const r = rng(77), tall = [], round = [];
  for (let i = 0; i < 5200; i++) {
    const near = i < 2600, x = (r() - .5) * (near ? 5200 : 15000), z = (r() - .5) * (near ? 7000 : 15000);
    if (Math.abs(x) < 60 && Math.abs(z) < 1900) continue;
    if (x > 0 && x < 190 && z > 260 && z < 560) continue;
    if (noise(x / 260 + 60, z / 260 + 60) < .5) continue;
    const s = 3 + r() * 4, y = height(x, z), c = new T.Color().setHSL(.18 + r() * .08, .3, .24 + r() * .1);
    if (r() < .3) tall.push({ x, y: y + s * 1.7, z, sx: s * .36, sy: s * 3.6, c }); else round.push({ x, y: y + s * .4, z, sx: s * .6, sy: s * .55, c });
  }
  const g = new T.Group(), mat = new T.MeshLambertMaterial({ flatShading: true });
  g.add(instanced(new T.ConeGeometry(1, 1, 6), mat, tall), instanced(new T.IcosahedronGeometry(1, 0), mat, round)); return g;
}

const LIVERY = [['#c8372d', '#f6e7c8'], ['#f2b705', '#1f5673'], ['#1f5673', '#f6e7c8'], ['#e2742b', '#7b2d3b'], ['#2f7d6d', '#f2d06b'], ['#f6e7c8', '#b8455a']];
function balloonGeometry([a, b]) {
  const pts = [[1.1, -9.5], [2.2, -8], [5, -4.6], [7.7, -.5], [8.8, 3], [8.4, 6], [6.6, 8.7], [3.6, 10.4], [0, 11]];
  const geo = new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), 24).toNonIndexed(), p = geo.attributes.position, col = [];
  const A = new T.Color(a), B = new T.Color(b);
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3, y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const g = Math.floor((Math.atan2(z, x) + Math.PI) / (Math.PI * 2) * 12), c = (g % 2 === 0) !== (y > 1 && y < 4.4) ? A : B;
    for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3)); return geo;
}

class Balloons {
  constructor(path) {
    this.group = new T.Group(); this.list = []; const r = rng(1234);
    const distPath = (x, z) => { let m = 1e9; for (let i = 0; i < path.length - 1; i++) { const a = path[i], b = path[i + 1], dx = b.x - a.x, dz = b.z - a.z, t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz))); m = Math.min(m, Math.hypot(a.x + dx * t - x, a.z + dz * t - z)); } return m; };
    while (this.list.length < 66) {
      const p = path[1 + Math.floor(r() * (path.length - 4))], wide = r() < .25;
      const x = wide ? (r() - .5) * 11000 : p.x + (r() - .5) * 1900, z = wide ? (r() - .5) * 11000 : p.z + (r() - .5) * 1900;
      if (distPath(x, z) < 110 || (Math.abs(x) < 550 && Math.abs(z) < 6000)) continue;
      this.list.push({ x, z, y: height(x, z) + 45 + r() * r() * 330, phase: r() * 6.28, s: .9 + r() * .5, k: this.list.length % LIVERY.length });
    }
    // A few drift beside the field so the first view already has them.
    for (const [x, z, h] of [[-360, -250, 150], [-620, -700, 230], [430, -900, 190], [-480, 330, 95], [620, -300, 260], [-900, -1500, 200]])
      this.list.push({ x, z, y: height(x, z) + h, phase: x, s: 1.15, k: Math.abs(x / 10 | 0) % LIVERY.length });
    const cloth = new T.MeshLambertMaterial({ vertexColors: true, emissive: '#5a2a10', emissiveIntensity: .5 });
    this.meshes = LIVERY.map((l, k) => { const m = new T.InstancedMesh(balloonGeometry(l), cloth, this.list.filter(b => b.k === k).length); m.castShadow = true; m.frustumCulled = false; this.group.add(m); return m; });
    this.baskets = new T.InstancedMesh(new T.BoxGeometry(2.4, 1.5, 1.8), new T.MeshLambertMaterial({ color: '#6d4527' }), this.list.length); this.baskets.frustumCulled = false; this.group.add(this.baskets);
    this.M = new T.Matrix4();
  }
  update(t) {
    const n = LIVERY.map(() => 0), M = this.M;
    this.list.forEach((b, i) => {
      b.cy = b.y + Math.sin(t * .11 + b.phase) * 9;
      M.makeRotationY(b.phase + t * .02).scale(new T.Vector3(b.s, b.s, b.s)).setPosition(b.x, b.cy, b.z); this.meshes[b.k].setMatrixAt(n[b.k]++, M);
      M.makeScale(b.s, b.s, b.s).setPosition(b.x, b.cy - 12.5 * b.s, b.z); this.baskets.setMatrixAt(i, M);
    });
    for (const m of [...this.meshes, this.baskets]) m.instanceMatrix.needsUpdate = true;
  }
  hit(p) { return this.list.some(b => Math.hypot(b.x - p.x, b.z - p.z) < 10.5 * b.s && p.y > b.cy - 14 * b.s && p.y < b.cy + 12 * b.s); }
}

function clouds() {
  const r = rng(31), items = [];
  for (let k = 0; k < 26; k++) {
    const x = (r() - .5) * 26000, z = (r() - .5) * 26000, y = 1500 + r() * 500, w = 1 + r();
    for (let i = 0; i < 9; i++) { const s = (90 + r() * 130) * w; items.push({ x: x + (r() - .5) * 640 * w, y: y + r() * 50, z: z + (r() - .5) * 260 * w, sx: s, sy: s * .36, sz: s * .8, r: r() * 6 }); }
  }
  const m = instanced(new T.IcosahedronGeometry(1, 2), new T.MeshLambertMaterial({ color: '#fff3e6', emissive: '#c79f95', emissiveIntensity: .45, transparent: true, opacity: .8 }), items, false);
  m.receiveShadow = false; return m;
}

export class World {
  constructor(scene, gates) {
    this.solids = [];
    scene.fog = new T.Fog(HORIZON, 1800, 17000);
    this.sky = sky(); scene.add(this.sky, terrainMesh(), erciyes(), runway(), airfield(), chimneys(this.solids), village(this.solids), trees(), clouds());
    this.balloons = new Balloons([{ x: 0, z: 700 }, ...gates]); scene.add(this.balloons.group);
    scene.add(new T.HemisphereLight('#b9cdea', '#b08a68', 1.5));
    const sun = this.sun = new T.DirectionalLight('#ffd9a8', 3.1);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .4;
    Object.assign(sun.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 10, far: 1900 });
    scene.add(sun, sun.target);
    // PAPI: two white and two red lights mean a 3 degree glide path.
    this.papi = [0, 1, 2, 3].map(i => { const m = new T.Mesh(new T.SphereGeometry(1.1, 10, 8), new T.MeshBasicMaterial({ fog: false })); m.position.set(-26 - i * 7, 1.2, 490); scene.add(m); return m; });
  }
  update(t, plane, camera) {
    this.sky.position.copy(camera.position);
    this.sun.target.position.copy(plane); this.sun.position.copy(plane).addScaledVector(SUN, 900);
    this.balloons.update(t);
    const ang = Math.atan2(plane.y - 1, Math.max(1, plane.z - 490)) * 57.3;
    this.papi.forEach((m, i) => { m.material.color.set(ang > [3.5, 3.17, 2.83, 2.5][3 - i] ? '#ffffff' : '#ff2a1a'); m.scale.setScalar(Math.max(1, camera.position.distanceTo(m.position) / 900)); });
  }
  collide(p) {
    if (this.balloons.hit(p)) return 'Bir balona çarptın.';
    for (const s of this.solids) if (p.y < s.top && Math.hypot(s.x - p.x, s.z - p.z) < s.r + 2.5) return 'Kayalara çarptın.';
    return null;
  }
}
