import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createExam, font } from './exam.js';
import helmet from '../models/helmet.glb';

const $ = s => document.querySelector(s), V = (x, y, z) => new THREE.Vector3(x, y, z);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

// ── 배치(예시 값, 단위 m). 응시자는 -Z(칠판)를 본다 ──
const COLS = [-2.1, -0.7, 0.7, 2.1, 3.5, 4.9], ROWS = [-1.6, -0.2, 1.2, 2.6];
const DESK = { w: .66, d: .5, h: .72 }, SIDE = -.365, RAIL = 2.5;
const FOCUS = 1 * ROWS.length + 2; // 자세히 보는 좌석
const RACK = V(-3.4, 0, -2.8), TOP = .72, PORT = .07; // PORT: 분배기로 나가는 단자의 x
let cols = 4; // 지금 보이는 열 수(2~6). 좌석은 열 순서라 앞에서부터 잘라 보여 준다
const seats = COLS.flatMap(x => ROWS.map(z => V(x, 0, z)));

const renderer = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; // 장면이 바뀔 때만 그림자를 다시 그린다
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#dfe5e7');
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
scene.environmentIntensity = .55;
const camera = new THREE.PerspectiveCamera(38, 1, .03, 80);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = !calm; controls.maxPolarAngle = Math.PI * .495;

const room = new THREE.Group(), device = new THREE.Group();
device.position.set(60, 0, 0);
scene.add(room, device);
const sun = new THREE.DirectionalLight('#fff6ea', 2.1);
sun.position.set(-4, 7, 5); sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.0004; sun.shadow.normalBias = .015;
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 7, bottom: -7, near: .5, far: 20 });
const key = new THREE.DirectionalLight('#ffffff', 1.5); key.position.set(58, 3, 4); key.target = device;
scene.add(sun, key);

const mat = (color, roughness = .75, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const M = {
  floor: mat('#b9c3c6', .9), wall: mat('#eceeed', .95), board: mat('#f8f9f8', .5), wood: mat('#cdb593', .7),
  steel: mat('#77838a', .45, .5), dark: mat('#2b353b', .6), panel: mat('#14191c', .97), white: mat('#eef0ee', .45),
  paper: mat('#fbfbf7', .95), copper: mat('#b8673b', .4, .6), cable: mat('#b8673b', .55), lead: mat('#2b353b', .6),
  cloth: mat('#8b9aa3', .95), skin: mat('#c9b7a9', .85), cover: mat('#545f65', .85), led: new THREE.MeshBasicMaterial({ color: '#55c48a' }),
};
const rbox = (w, h, d, r = .008) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
// 윗면이 평평하고 옆면이 곧은 상자. 위에서 본 모서리만 둥글다(바닥이 y=0)
function slab(w, h, r, edge = .0015) {
  const a = w / 2 - edge, q = r - edge, s = new THREE.Shape();
  s.moveTo(-a + q, -a); s.lineTo(a - q, -a); s.absarc(a - q, -a + q, q, -Math.PI / 2, 0); s.lineTo(a, a - q); s.absarc(a - q, a - q, q, 0, Math.PI / 2);
  s.lineTo(-a + q, a); s.absarc(-a + q, a - q, q, Math.PI / 2, Math.PI); s.lineTo(-a, -a + q); s.absarc(-a + q, -a + q, q, Math.PI, Math.PI * 1.5);
  return new THREE.ExtrudeGeometry(s, { depth: h - edge * 2, bevelThickness: edge, bevelSize: edge, bevelSegments: 2, curveSegments: 16 }).rotateX(-Math.PI / 2).translate(0, edge, 0);
}
const at = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1));
function add(parent, geo, m, matrix) {
  const o = new THREE.Mesh(geo, m); o.applyMatrix4(matrix); o.castShadow = o.receiveShadow = true; parent.add(o); return o;
}
// 모든 좌석에 같은 부품을 한 번에 놓는다
const wearers = [], perSeat = [];
function each(geo, m, local, worn = false) {
  const o = new THREE.InstancedMesh(geo, m, seats.length);
  seats.forEach((s, i) => o.setMatrixAt(i, new THREE.Matrix4().makeTranslation(s).multiply(local)));
  o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.count = cols * ROWS.length; perSeat.push(o); room.add(o);
  if (worn) { const own = new THREE.Matrix4(); o.getMatrixAt(FOCUS, own); wearers.push([o, own]); }
  return o;
}
const limb = (a, b, r, m, worn) => {
  const d = b.clone().sub(a), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize());
  return each(new THREE.CapsuleGeometry(r, d.length(), 6, 14), m, new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5), q, V(1, 1, 1)), worn);
};

// ── 공용 부품: put(형상, 재질, 위치)으로 시험실과 기기 장면에 똑같이 놓는다 ──
const UNIT = .26, TOPS = [-.055, 0, .055]; // 분배기 길이, 윗면 포트 위치
const END = at(UNIT / 2, 0, 0, 0, 0, -Math.PI / 2).multiply(at(0, 0, 0, 0, Math.PI / 2)), topPort = i => at(TOPS[i], .0225, 0);
// 전원·데이터 겸용 USB-C 포트. 모든 기기가 같은 모양을 쓴다(220V 콘센트가 아님). +Y가 꽂는 방향
const oval = (r, len, h) => new THREE.CapsuleGeometry(r, len, 8, 20).rotateZ(Math.PI / 2).scale(1, h / r, 1); // 납작한 타원 단자
function port(put, m) {
  put(oval(.0062, .013, .0014), M.steel, m.clone()); put(oval(.0048, .013, .0022), M.panel, m.clone()); put(rbox(.012, .0056, .0018, .0005), M.copper, m.clone());
}
function plug(put, m) {
  put(oval(.0042, .0125, .009), M.steel, m.clone().multiply(at(0, -.004, 0)));
  put(rbox(.032, .034, .022, .005), M.dark, m.clone().multiply(at(0, .019, 0))); put(rbox(.034, .005, .024, .002), M.copper, m.clone().multiply(at(0, .009, 0)));
}
// 분배기: 케이블 1개(-X)와 같은 포트 4개(+X 끝 1, 윗면 3)
function unit(put, m) {
  const on = (g, c, l) => put(g, c, m.clone().multiply(l));
  on(rbox(UNIT, .045, .06, .01), M.white, at(0, 0, 0));
  for (const l of [END, topPort(0), topPort(1), topPort(2)]) port(put, m.clone().multiply(l));
  on(new THREE.CylinderGeometry(.0125, .015, .032, 18), M.dark, at(-UNIT / 2 - .012, 0, 0, 0, 0, Math.PI / 2));
  on(new THREE.SphereGeometry(.0045, 10, 8), M.led, at(-.107, .022, 0));
}
// 전원·분배 장치: 앞면 포트 2개, 오른쪽 220V 입력, 뒤쪽 미니PC 연결
function powerBox(put, m) {
  const on = (g, c, l) => put(g, c, m.clone().multiply(l));
  on(rbox(.22, .05, .13, .012), M.dark, at(0, 0, 0));
  for (const x of [-.03, .03]) port(put, m.clone().multiply(at(x, .001, .065, Math.PI / 2)));
  on(new THREE.CylinderGeometry(.012, .012, .03, 16), M.dark, at(.122, .001, 0, 0, 0, Math.PI / 2));
  on(new THREE.SphereGeometry(.0035, 10, 8), M.led, at(-.085, .004, .065));
}
// 무광 패널: 두께 4mm. 뒷면 가운데 날개를 펼치면 받침이 되고, 접으면 뒷면과 평평해져 그대로 쌓인다
const PANEL = at(0, .856, -.155, -.38), HINGE = { y: .05, z: -.0012, w: .17, len: .195, open: .755 };
function panelPlate(put, m) {
  const on = (g, c, l) => put(g, c, m.clone().multiply(l)), w = .22, h = .145, k = HINGE.w / 2 + .001, t = HINGE.y + .003;
  on(rbox(.44, .29, .0024, .001), M.panel, at(0, 0, .0008));
  const s = new THREE.Shape([[-w, -h], [-k, -h], [-k, t], [k, t], [k, -h], [w, -h], [w, h], [-w, h]].map(q => new THREE.Vector2(...q)));
  on(new THREE.ExtrudeGeometry(s, { depth: .0016, bevelEnabled: false }), M.panel, at(0, 0, -.002));
  for (const x of [-.207, .207]) for (const y of [-.132, .132]) on(rbox(.009, .009, .001, .0004), M.white, at(x, y, .0019));
}
function panelFlap(put, m) { // m: 경첩 위치. 날개는 -Y로 늘어진다
  put(rbox(HINGE.w, HINGE.len, .0016, .0007), M.cover, m.clone().multiply(at(0, -HINGE.len / 2, 0)));
  put(new THREE.CylinderGeometry(.0013, .0013, HINGE.w, 12), M.steel, m.clone().multiply(at(0, 0, 0, 0, 0, Math.PI / 2)));
}
const into = g => (geo, m, l) => add(g, geo, m, l);

// ── 방 ──
add(room, rbox(10.9, .1, 8.6, .02), M.floor, at(.45, -.05, .2));
add(room, rbox(10.9, 2.9, .1, .02), M.wall, at(.45, 1.45, -4.05));
add(room, rbox(.1, 2.9, 8.6, .02), M.wall, at(5.85, 1.45, .2));
add(room, rbox(4.4, 1.25, .05, .01), M.steel, at(.5, 1.55, -3.98));
add(room, rbox(4.3, 1.15, .05, .01), M.board, at(.5, 1.55, -3.965));

// ── 책상, 의자, 응시자 ──
each(rbox(DESK.w, .025, DESK.d), M.wood, at(0, DESK.h - .0125, 0));
for (const x of [-.29, .29]) {
  each(rbox(.03, DESK.h - .025, .03), M.steel, at(x, (DESK.h - .025) / 2, -.2));
  each(rbox(.03, DESK.h - .025, .03), M.steel, at(x, (DESK.h - .025) / 2, .2));
  each(rbox(.03, .03, .4), M.steel, at(x, .12, 0));
}
each(rbox(.4, .03, .38, .014), M.wood, at(0, .43, .56));
each(rbox(.38, .2, .02, .009), M.wood, at(0, .78, .77, .12));
for (const x of [-.17, .17]) { each(rbox(.025, .42, .025), M.steel, at(x, .21, .41)); each(rbox(.025, .86, .025), M.steel, at(x, .43, .74)); }
each(new THREE.CapsuleGeometry(.125, .3, 8, 20).scale(1.3, 1, .85), M.cloth, at(0, .74, .555, -.13), true);
each(new THREE.CylinderGeometry(.062, .1, .07, 28), M.cloth, at(0, .995, .55, -.3), true); // 목둘레
for (const s of [-1, 1]) {
  limb(V(s * .09, .5, .52), V(s * .11, .5, .14), .065, M.dark, true);
  limb(V(s * .11, .48, .12), V(s * .11, .08, .16), .05, M.dark, true);
  each(rbox(.085, .06, .22, .025), M.dark, at(s * .11, .03, .11), true);
  limb(V(s * .19, .95, .51), V(s * .24, .77, .36), .045, M.cloth, true);
}
const arm = (elbow, wrist) => ({ elbow, wrist, sleeve: limb(elbow, wrist, .036, M.cloth), held: [] });
const armL = arm(V(-.24, .77, .34), V(-.165, .755, .245)), armR = arm(V(.24, .77, .34), V(.1, .755, .2));
const hold = (a, o) => { const m = new THREE.Matrix4(); o.getMatrixAt(FOCUS, m); a.held.push([o, m]); };
function moveArm({ elbow, wrist, sleeve, held }, d) { // 손을 d만큼 옮기고 아래팔을 맞춘다(자세히 보는 좌석만)
  for (const [o, m] of held) { o.setMatrixAt(FOCUS, new THREE.Matrix4().makeTranslation(d).multiply(m)); o.instanceMatrix.needsUpdate = true; }
  const w = wrist.clone().add(d), v = w.clone().sub(elbow), k = v.length() / wrist.distanceTo(elbow);
  sleeve.setMatrixAt(FOCUS, new THREE.Matrix4().compose(elbow.clone().add(w).multiplyScalar(.5).add(seats[FOCUS]), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), v.normalize()), V(1, k, 1)));
  sleeve.instanceMatrix.needsUpdate = true;
}
const HAND_L = V(-.138, .742, .218);
hold(armL, each(new THREE.SphereGeometry(.04, 16, 12).scale(1.1, .55, 1.2), M.skin, at(...HAND_L)));
hold(armR, each(new THREE.SphereGeometry(.04, 16, 12).scale(1.05, .7, 1.15), M.skin, at(.075, .75, .165)));
hold(armR, each(new THREE.CylinderGeometry(.004, .003, .14, 10), M.dark, at(.058, .785, .143, .5, 0, -.35)));

// ── 무광 패널과 연습장 ──
panelPlate(each, PANEL); panelFlap(each, PANEL.clone().multiply(at(0, HINGE.y, HINGE.z, HINGE.open)));
each(rbox(.27, .006, .19, .0025), M.paper, at(0, .724, .105));

// ── 연습장 필기: 끌어서 쓰고, 획마다 5초 뒤 희미해지며 지워진다 ──
const NOTE = { w: .27, d: .19, y: .7276, z: .105 }, KEEP = 5000, FADE = 1500;
const TIP = V(.034, .727, .1115); // 쉬고 있을 때의 펜 끝
const note = (() => {
  const cv = document.createElement('canvas'); cv.width = 1620; cv.height = 1140;
  const x = cv.getContext('2d'), t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const o = new THREE.Mesh(new THREE.PlaneGeometry(NOTE.w, NOTE.d), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
  o.rotation.x = -Math.PI / 2; o.position.set(seats[FOCUS].x, NOTE.y, seats[FOCUS].z + NOTE.z); room.add(o);
  let strokes = [], cur = null, dirty = false;
  return {
    get writing() { return !!cur; },
    down(p) { cur = { pts: [p], end: Infinity }; strokes.push(cur); dirty = true; },
    move(p) { if (!cur) return; cur.pts.push(p); dirty = true; },
    up() { if (cur) cur.end = performance.now(); cur = null; },
    draw(now) {
      const n = strokes.length; strokes = strokes.filter(k => now - k.end < KEEP + FADE);
      if (!dirty && n === strokes.length && !strokes.some(k => now - k.end > KEEP)) return;
      dirty = false; x.clearRect(0, 0, cv.width, cv.height); x.lineCap = x.lineJoin = 'round'; x.lineWidth = 9; x.strokeStyle = '#1c2b4d';
      for (const { pts, end } of strokes) {
        x.globalAlpha = Math.min(1, Math.max(0, 1 - (now - end - KEEP) / FADE)); x.beginPath();
        const q = pts.map(([u, v]) => [u * cv.width, v * cv.height]); x.moveTo(...q[0]);
        for (let i = 1; i < q.length - 1; i++) x.quadraticCurveTo(...q[i], (q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2);
        x.lineTo(...q.at(-1)); x.stroke();
      }
      x.globalAlpha = 1; t.needsUpdate = true;
    },
  };
})();
const penAt = TIP.clone(), penTo = TIP.clone(); // 펜 끝을 옮기면 오른손이 따라간다

// ── 키패드(연습장 왼쪽) ──
const PAD = V(-.2, DESK.h, .115), keys = [];
each(rbox(.104, .012, .104, .005), M.dark, at(PAD.x, PAD.y + .006, PAD.z));
[['1', 0, 0], ['2', 1, 0], ['3', 2, 0], ['4', 0, 1], ['5', 1, 1], ['mark', 2, 1, '표시'], ['prev', 0, 2, '이전', 1.5], ['next', 1.5, 2, '다음', 1.5]].forEach(([id, c, row, label = id, span = 1]) => {
  const w = span * .032 - .004, x = PAD.x - .048 + (c + span / 2) * .032, z = PAD.z - .032 + row * .032;
  const cv = document.createElement('canvas'); cv.width = 128 * w / .028; cv.height = 128;
  const g = cv.getContext('2d'); g.fillStyle = '#1f2d35'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font(label.length > 1 ? 52 : 84, 700); g.fillText(label, cv.width / 2, 68);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const top = each(new THREE.PlaneGeometry(w, .028), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }), at(x, PAD.y + .0184, z, -Math.PI / 2));
  top.castShadow = top.receiveShadow = false;
  const cap = each(rbox(w, .01, .028, .003), M.white, at(x, PAD.y + .013, z));
  keys.push({ id, x, z, meshes: [cap, top].map(o => { const m = new THREE.Matrix4(); o.getMatrixAt(FOCUS, m); return [o, m]; }), down: 0 });
});
// 왼손은 가리킨 버튼 쪽으로 조금만 따라가서 글자를 가리지 않는다
const leftAt = V(0, 0, 0), leftTo = V(0, 0, 0); let tapUntil = 0;
const reach = (x, z) => leftTo.set((x - HAND_L.x) * .5, .006, (z + .07 - HAND_L.z) * .22);
each(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-.25, .727, .12), V(-.285, .727, .115), V(-.325, .76, .085), V(SIDE, .785, .057), V(SIDE, .752, .055)]), 24, .0028, 8), M.lead, at(0, 0, 0));

// ── 좌석 분배기(책상 옆 집게에 끼운다) ──
const DOCK = at(SIDE, .7, 0, 0, -Math.PI / 2); // 케이블이 앞, 끝 포트가 뒤
unit(each, DOCK);
for (const i of [1, 2]) plug(each, DOCK.clone().multiply(topPort(i))); // 고글, 키패드
for (const y of [.7245, .6905]) each(rbox(.09, .008, .07, .003), M.steel, at(SIDE + .065, y, 0));

// ── 배선 ──
function path(pts, r = .06) {
  const c = new THREE.CurvePath(); let p = pts[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const q = pts[i], a = p.clone().sub(q), b = pts[i + 1].clone().sub(q), k = Math.min(r, a.length() * .45, b.length() * .45);
    const s = q.clone().add(a.setLength(k)), e = q.clone().add(b.setLength(k));
    c.add(new THREE.LineCurve3(p, s)); c.add(new THREE.QuadraticBezierCurve3(s, q, e)); p = e;
  }
  c.add(new THREE.LineCurve3(p, pts.at(-1))); return c;
}
const tube = (g, pts, r, m, bend) => {
  const c = path(pts, bend), o = new THREE.Mesh(new THREE.TubeGeometry(c, Math.max(24, Math.ceil(c.getLength() * 70)), r, 8), m);
  o.castShadow = o.receiveShadow = true; g.add(o); return c;
};
const SPLIT_Z = -2.25; // 앞줄 분배기의 z
const wiring = {
  desk: ['책상', '책상 옆을 따라 연결', '표준 방식입니다. 책상 옆 분배기를 차례로 꽂아 뒤로 이어 갑니다.'],
  floor: ['바닥', '바닥 덮개 안으로 연결', '책상에 고정하기 어려운 시험장에서 씁니다. 밟아도 되는 덮개 안으로 선이 지나갑니다.'],
  under: ['책상 아래', '책상 아래로 숨겨 연결', '선이 책상 아래로 들어가고, 책상 사이에서만 바닥으로 지나갑니다.'],
  ceil: ['천장', '위에서 내려 연결', '바닥과 책상을 쓸 수 없을 때의 방식입니다. 천장이나 독립 프레임의 강도 확인이 필요합니다.'],
};
// 전원·분배 장치 → 앞줄 분배기(직렬, 열마다 하나) → 좌석 분배기(직렬). 모두 같은 제품이다
const ramp = (g, x0, x1) => { for (const s of [-1, 1]) add(g, rbox(x1 - x0, .014, .06, .005), M.cover, at((x0 + x1) / 2, .01, SPLIT_Z + s * .05, s * .2)); };
function buildWiring(mode) {
  const g = new THREE.Group(); g.name = mode; room.add(g); g.userData.routes = [];
  const up = mode === 'ceil', sy = up ? RAIL : .025, cy = up ? RAIL : .022, last = ROWS.length - 1, end = ROWS[last], used = COLS.slice(0, cols);
  const rackY = TOP + .026, rx = RACK.x + PORT, rz = RACK.z + .2, half = UNIT / 2, first = used[0] + SIDE - half, put = into(g);
  const feed = [V(rx, rackY, rz - .1), V(rx, rackY, rz + .05), V(rx, cy, rz + .05), V(rx, cy, SPLIT_Z), V(first, cy, SPLIT_Z)];
  tube(g, feed, .0095, M.cable); plug(put, at(rx, rackY, RACK.z + .085, Math.PI / 2));
  if (!up) ramp(g, rx + .1, first - .05);
  used.forEach((cx, c) => {
    const x = cx + SIDE, here = at(x, sy, SPLIT_Z); unit(put, here); plug(put, here.clone().multiply(topPort(1)));
    if (c) { // 앞 분배기의 끝 포트에 꽂는다
      const px = used[c - 1] + SIDE, a = px + half, b = x - half;
      tube(g, [V(a, sy, SPLIT_Z), V(b, sy, SPLIT_Z)], .0095, M.cable); plug(put, at(px, sy, SPLIT_Z).multiply(END));
      if (!up) ramp(g, a + .06, b - .05);
    }
    // 앞줄 분배기 → 첫 좌석 → 다음 좌석
    const top = sy + .1, y = up ? RAIL : mode === 'floor' ? .025 : .012, ux = cx - .25, h = .7;
    const pts = [V(x, sy + .05, SPLIT_Z), V(x, top, SPLIT_Z), V(x, top, SPLIT_Z + .09), V(x, y, SPLIT_Z + .1)];
    ROWS.forEach((z, r) => {
      const prev = r ? ROWS[r - 1] : 0;
      if (r) { // 앞자리 분배기의 끝 포트에서 나온다
        plug(put, at(x, h, prev, 0, -Math.PI / 2).multiply(END));
        if (mode === 'desk') pts.push(V(x, .665, z - .7));
        else if (mode === 'under') pts.push(V(x, h, prev + .19), V(x, .64, prev + .19), V(ux, .64, prev + .19), V(ux, y, prev + .22));
        else pts.push(V(x, h, prev + .25), V(x, y, prev + .25));
      }
      if (mode === 'under') pts.push(V(r ? ux : x, y, z - .22), V(r ? ux : x, .64, z - .19), ...(r ? [V(x, .64, z - .19)] : []), V(x, h, z - .19));
      else if (mode !== 'desk' || !r) pts.push(V(x, y, z - .25), V(x, h, z - .25));
      pts.push(V(x, h, z - half), V(x, h, z + (r === last ? .05 : half + .03)));
      if (mode === 'floor') { const a = r ? prev + .28 : SPLIT_Z + .14, b = z - .28; for (const s of [-1, 1]) add(g, rbox(.06, .018, b - a, .006), M.cover, at(x + s * .045, .012, (a + b) / 2, 0, 0, -s * .2)); }
    });
    if (up) add(g, rbox(.07, .025, end - SPLIT_Z + .3), M.steel, at(x, RAIL - .036, (SPLIT_Z + end) / 2));
    tube(g, pts, .0085, M.cable, .045);
    g.userData.routes.push(path([...feed.slice(0, -1), V(x, cy, SPLIT_Z), ...pts.slice(1)], .045)); // 신호가 지나는 전체 길
  });
  if (up) { // 독립 프레임
    const x0 = RACK.x - .42, x1 = used.at(-1) + SIDE + .75, z0 = SPLIT_Z - .12, z1 = end + .2, h = RAIL + .16;
    add(g, rbox(x1 - x0, .025, .12), M.steel, at((x0 + x1) / 2, RAIL - .036, SPLIT_Z));
    for (const px of [x0, x1]) { for (const pz of [z0, z1]) { add(g, rbox(.05, h, .05), M.steel, at(px, h / 2, pz)); add(g, rbox(.4, .02, .4), M.steel, at(px, .01, pz)); } add(g, rbox(.05, .05, z1 - z0), M.steel, at(px, h, (z0 + z1) / 2)); }
    for (const pz of [z0, z1]) add(g, rbox(x1 - x0, .05, .05), M.steel, at((x0 + x1) / 2, h, pz));
  }
}
const pulses = new THREE.InstancedMesh(new THREE.SphereGeometry(.02, 12, 10), new THREE.MeshBasicMaterial({ color: '#ffb27a' }), 150);
pulses.frustumCulled = false; room.add(pulses);

// ── 연산 장치(가로세로 17cm)와 전원·분배 장치, 작은 받침대 위 ──
{
  const g = new THREE.Group(); g.position.copy(RACK); room.add(g);
  add(g, rbox(.56, .025, .4), M.wood, at(0, TOP - .0125, 0));
  for (const x of [-.24, .24]) for (const z of [-.16, .16]) add(g, rbox(.03, TOP - .025, .03), M.steel, at(x, (TOP - .025) / 2, z));
  for (const x of [-.24, .24]) add(g, rbox(.03, .03, .32), M.steel, at(x, .12, 0));
  add(g, slab(.17, .062, .024), mat('#d3d7d8', .38, .35), at(-.15, TOP + .006, .02));   // 연산 장치
  add(g, rbox(.135, .01, .135, .004), M.dark, at(-.15, TOP + .005, .02));
  add(g, rbox(.04, .006, .004, .0015), M.dark, at(-.17, TOP + .033, .1045));
  add(g, new THREE.SphereGeometry(.0035, 10, 8), M.led, at(-.1, TOP + .033, .104));
  powerBox(into(g), at(.1, TOP + .025, .02));
  add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-.12, TOP + .026, -.06), V(-.1, TOP + .012, -.12), V(.03, TOP + .012, -.12), V(.06, TOP + .022, -.046)]), 40, .004, 8), M.lead, at(0, 0, 0));
}

// ── 220V 벽 콘센트와 전원선 ──
const OUTLET = V(-1.75, .32, -4);
add(room, rbox(.15, .085, .012, .005), M.white, at(OUTLET.x, OUTLET.y, OUTLET.z + .006));
for (const x of [-.036, .036]) {
  add(room, new THREE.CylinderGeometry(.027, .027, .004, 28), mat('#c9cfd1', .6), at(OUTLET.x + x, OUTLET.y, OUTLET.z + .0125, Math.PI / 2));
  for (const h of [-.0095, .0095]) add(room, new THREE.CylinderGeometry(.0032, .0032, .004, 12), M.panel, at(OUTLET.x + x + h, OUTLET.y, OUTLET.z + .0135, Math.PI / 2));
}
{
  const px = OUTLET.x - .036, bx = RACK.x + .21, bz = RACK.z + .02, y = TOP + .026;
  add(room, new THREE.CylinderGeometry(.021, .024, .042, 24), M.dark, at(px, OUTLET.y, OUTLET.z + .034, Math.PI / 2)); // 플러그
  tube(room, [V(bx, y, bz), V(bx + .13, y, bz), V(bx + .13, .009, bz), V(bx + .13, .009, OUTLET.z + .16), V(px, .009, OUTLET.z + .16), V(px, OUTLET.y, OUTLET.z + .16), V(px, OUTLET.y, OUTLET.z + .05)], .0065, M.lead, .07);
}

// ── AR 문항 ──
const board = (w, h, W) => {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = Math.round(W * h / w);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, depthWrite: false }));
  return { cv, t, o, x: cv.getContext('2d') };
};
const ar = new THREE.Group(); ar.matrixAutoUpdate = false; ar.matrix.makeTranslation(seats[FOCUS]).multiply(PANEL).multiply(at(0, 0, .005)); room.add(ar);
const sheet = board(.4, .235, 1700), clock = board(.13, .02, 552);
sheet.o.position.y = -.013; clock.o.position.set(.133, .123, 0); ar.add(sheet.o, clock.o);
const exam = createExam(sheet.cv, () => { sheet.t.needsUpdate = true; });
let left = 42 * 60 + 18;
function drawClock() {
  const { x, cv, t } = clock, p = n => String(n).padStart(2, '0'); x.clearRect(0, 0, cv.width, cv.height);
  x.fillStyle = '#f2f5f4'; x.textAlign = 'right'; x.textBaseline = 'middle'; x.font = font(50, 600);
  x.fillText(`남은 시간 ${p(Math.floor(left / 60))}:${p(left % 60)}`, cv.width - 8, cv.height / 2); t.needsUpdate = true;
}
drawClock(); setInterval(() => { if (left && --left === 0) exam.timeUp(); drawClock(); }, 1000);
function press(id) {
  if (exam.press(id) === 'restart') { left = 42 * 60 + 18; drawClock(); }
  const k = keys.find(k => k.id === id); k.down = 1; reach(k.x, k.z); tapUntil = performance.now() + 600;
}

// ── 헤드셋 모델 ──
const HEAD = at(0, 1.135, .47, -.42).multiply(at(0, 0, 0, 0, Math.PI));
const eye = V(0, .006, .075).applyMatrix4(HEAD).add(seats[FOCUS]);
const glass = new THREE.MeshPhysicalMaterial({ color: '#5f7c89', roughness: .08, metalness: .1, transparent: true, opacity: .3, depthWrite: false, side: THREE.DoubleSide });
function split(geo, test) { // 삼각형 중심 좌표로 메시를 둘로 나눈다
  const p = geo.attributes.position, ix = geo.index, yes = [], no = [];
  for (let i = 0; i < ix.count; i += 3) {
    const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)], c = V(0, 0, 0); t.forEach(k => c.add(V(p.getX(k), p.getY(k), p.getZ(k))));
    (test(c.divideScalar(3)) ? yes : no).push(...t);
  }
  return [yes, no].map(l => { const g = geo.clone(); g.setIndex(l); return g; });
}
const parts = {}, home = {};
const spread = { shell: [0, .12, 0], seal: [0, .12, 0], ear_L: [.2, 0, 0], cable: [.2, -.06, 0], ear_R: [-.2, 0, 0], shield: [.13, 0, 0], shield_R: [-.13, 0, 0], sensor_L: [.06, 0, 0], sensor_R: [-.06, 0, 0], face_pad: [0, 0, .07], nose_guard: [0, -.05, .1], lens: [0, 0, .15], visor: [0, 0, .24], latch: [-.07, 0, .13] };
function useModel(gltf) {
  const root = gltf.scene; root.updateMatrixWorld(true);
  for (const n of [...root.children]) {
    if (n.name === 'cable') n.position.x *= -1; // 분배기가 있는 왼쪽에 맞춘다
    parts[n.name] = n;
  }
  const meshes = n => { const l = []; n.traverse(o => o.isMesh && l.push(o)); return l; };
  for (const m of meshes(parts.visor)) {
    const [front, rest] = split(m.geometry, c => c.z > .012);
    m.geometry = rest; if (m.material.name !== 'Porcelain') { if (m.material.name === 'Rubber') m.visible = false; continue; }
    const g = new THREE.Mesh(front, glass); g.name = 'glass'; g.renderOrder = 2; m.parent.add(g);
  }
  for (const m of meshes(parts.lens)) if (m.material.name === 'Optical smoke') { m.material = glass.clone(); m.material.color.set('#3c7fa0'); m.material.opacity = .5; } else if (m.material.name === 'Copper') m.visible = false;
  { // 위치 인식 카메라: 고글 앞 가운데 위. 패널 모서리 표시만 읽는다
    root.updateMatrixWorld(true); const hit = new THREE.Raycaster(), top = new THREE.Box3().setFromObject(parts.visor).max.y;
    const solid = meshes(parts.visor).filter(m => m.visible); solid.forEach(m => { m.material.side = THREE.DoubleSide; });
    let p = null; for (let y = top - .007; !p && y > top - .04; y -= .002) { hit.set(V(0, y, .5), V(0, 0, -1)); p = hit.intersectObjects(solid)[0]?.point; }
    const eye = new THREE.Group(); eye.name = 'tracker'; parts.visor.add(eye); eye.position.copy(parts.visor.worldToLocal(p.clone())); parts.tracker = eye;
    add(eye, rbox(.026, .013, .008, .004), M.dark, at(0, 0, .002)); add(eye, new THREE.CylinderGeometry(.0045, .0045, .003, 24), M.steel, at(0, 0, .0065, Math.PI / 2)); add(eye, new THREE.CylinderGeometry(.0034, .0034, .0036, 24), M.panel, at(0, 0, .0067, Math.PI / 2));
  }
  const sr = new THREE.Group(); sr.name = 'shield_R'; sr.position.copy(parts.shield.position); root.add(sr); parts.shield_R = sr;
  for (const m of meshes(parts.shield)) { const [l, r] = split(m.geometry, c => c.x > 0); m.geometry = l; sr.add(new THREE.Mesh(r, m.material)); }
  for (const k in parts) home[k] = parts[k].position.clone();
  root.updateMatrixWorld(true);
  for (const k of ['head', 'shell', 'visor', 'ear_L', 'ear_R', 'face_pad', 'nose_guard', 'latch', 'seal'])
    for (const m of meshes(parts[k])) if (m.visible) each(m.geometry, m.material, HEAD.clone().multiply(m.matrixWorld), true);
  gears[0].g.add(root);
  // 헤드셋 선: 왼쪽 귀 덮개 → 자석 단자 → 분배기
  const a = V(.096, -.055, -.009).applyMatrix4(HEAD), curve = new THREE.CatmullRomCurve3([a, a.clone().add(V(-.03, -.08, .02)), V(-.27, .93, .33), V(-.37, .83, .12), V(SIDE, .752, 0)]);
  each(new THREE.TubeGeometry(curve, 48, .0045, 8), M.lead, at(0, 0, 0), true);
  const mid = curve.getPointAt(.62), dir = curve.getTangentAt(.62), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir);
  for (const [m, r, h] of [[M.dark, .009, .045], [M.copper, .0102, .008]]) each(new THREE.CylinderGeometry(r, r, h, 14), m, new THREE.Matrix4().compose(mid, q, V(1, 1, 1)), true);
  spots.quick = mid.clone().add(seats[FOCUS]);
  explode(0); go(location.hash.slice(1) in views ? location.hash.slice(1) : 'room', true);
}
let open = 0;
function explode(v) { open = v; for (const k in spread) if (parts[k]) parts[k].position.copy(home[k]).add(V(...spread[k]).multiplyScalar(v * .72)); }

// ── 장면 ──
const S = seats[FOCUS], sx = COLS[0] + SIDE;
const spots = { quick: V(0, 0, 0) };
const splitter = () => V(sx + TOPS[0], wire === 'ceil' ? RAIL + .025 : .05, SPLIT_Z);
const near = (k, x, y, z) => () => parts[k].getWorldPosition(V(0, 0, 0)).add(V(x, y, z));
// ── 기기 장면: 화살표로 넘겨 보는 제품들 ──
const gears = [
  { name: '헤드셋·고글', pos: [60.5, .24, .92], look: [60, -.03, .03], explode: true,
    title: '헤드셋과 고글', desc: '앞의 작은 카메라는 패널 모서리 표시를 읽어 문제 위치를 맞춥니다. 패널은 빈 판이라 문제는 찍히지 않습니다. 안쪽 렌즈에는 도수를 넣을 수 있습니다.',
    labels: [['위치 인식 카메라', () => parts.tracker.getWorldPosition(V(0, 0, 0)).add(V(0, .004, .006))], ['비치는 앞면', near('visor', -.05, 0, .055)], ['도수를 넣는 렌즈', near('lens', .035, .012, 0), 1], ['얼굴 패드', near('face_pad', .068, .02, 0), 1], ['머리띠', () => parts.shell.getWorldPosition(V(0, 0, 0)).add(V(0, .046, 0))], ['듣기용 귀 덮개', 'ear_L'], ['차폐층', near('shield', .1, .03, 0), 1], ['귀 감지 센서', near('sensor_L', 0, -.025, 0), 1], ['연결선', 'cable']] },
  { name: '무광 패널', pos: [60.06, .5, 1.72], look: [60, .035, 0], fold: true,
    title: '접으면 평평한 무광 패널', desc: '두께 4mm의 빈 판입니다. 뒷면 날개를 펼치면 받침이 되고, 접으면 평평해져 그대로 쌓아 옮깁니다. 문제는 고글 안에서만 이 판 위에 나타납니다.',
    labels: [['위치를 맞추는 모서리 표시', () => V(59.91, .119, -.073), () => fold > .5], ['앞면', () => V(59.71, .03, .02), () => fold > .5], ['뒷면', () => V(60.42, .1, -.03)], ['펼치는 받침', () => V(60.3, -.05, .1), () => fold > .4], ['접힌 받침', () => V(60.29, -.05, .03), () => fold < .45], ['10장을 쌓아도 약 4cm', () => V(59.71, -.098, 0), () => fold < .98]] },
  { name: '전원·분배 장치', pos: [60.28, .4, .74], look: [60.03, -.03, 0],
    title: '전원·분배 장치', desc: '220V는 여기까지만 들어옵니다. 앞면 포트에 첫 분배기를 꽂고, 뒤쪽에는 미니PC 같은 연산 장치를 연결합니다.',
    labels: [['분배기 포트', () => V(60.03, .012, .067)], ['220V 전원선', () => V(60.2, .006, .008)], ['미니PC 연결', () => V(59.95, .012, -.09)]] },
  { name: '분배기', pos: [59.95, .72, 1.12], look: [60.05, -.03, .02],
    title: '분배기 하나로 모두 연결', desc: '케이블 1개와 똑같은 USB-C 포트 4개가 있습니다. 다음 분배기, 옆 열, 고글, 키패드를 어느 포트에 꽂아도 되고, 등록된 기기만 작동합니다.',
    labels: [['앞 분배기에 꽂는 케이블', () => V(59.71, .02, .12)], ['모두 USB-C 포트', () => V(59.92, .025, 0)], ['다음 분배기', () => V(60.32, .025, -.06)]] },
];
let fold = 0, foldPanel;
for (const e of gears) { e.g = new THREE.Group(); device.add(e.g); }
{
  // 왼쪽은 앞면, 오른쪽은 뒷면. 접으면 왼쪽 판이 쌓인 판 위에 눕는다
  const pg = gears[1].g, stack = new THREE.Group(), pair = [-1, 1].map(side => {
    const turn = new THREE.Group(), tilt = new THREE.Group(), flap = new THREE.Group(); pg.add(turn); turn.add(tilt); tilt.add(flap);
    turn.position.x = side * .29; turn.rotation.y = side < 0 ? .12 : Math.PI + .3; flap.position.set(0, HINGE.y, HINGE.z);
    panelPlate(into(tilt), at(0, 0, 0)); panelFlap(into(flap), at(0, 0, 0)); return { turn, tilt, flap };
  });
  pg.add(stack); stack.rotation.y = .12;
  for (let i = 0; i < 9; i++) { const m = at(0, -.14 + .002 + i * .0042, 0, -Math.PI / 2); panelPlate(into(stack), m); panelFlap(into(stack), m.clone().multiply(at(0, HINGE.y, HINGE.z))); }
  foldPanel = v => {
    fold = v; const a = Math.min(1, v / .45), u = THREE.MathUtils.smoothstep(v, .45, 1);
    for (const { flap } of pair) flap.rotation.x = HINGE.open * (1 - a);
    pair[0].tilt.rotation.x = -.38 - (Math.PI / 2 - .38) * u; pair[0].turn.position.y = -.004 - .0962 * u; pair[1].turn.position.y = -.004; pair[1].tilt.rotation.x = -.38;
    stack.visible = u > 0; stack.position.x = -.29 - 1.1 * (1 - u);
  };
  foldPanel(0);
  const w = gears[2].g; powerBox(into(w), at(0, 0, 0));
  tube(w, [V(.13, .001, 0), V(.25, .001, 0), V(.33, -.02, -.12), V(.5, -.02, -.2)], .0065, M.lead, .05);
  tube(w, [V(-.05, 0, -.06), V(-.05, 0, -.13), V(-.16, -.02, -.24), V(-.4, -.02, -.28)], .005, M.lead, .05);
  const u = gears[3].g, a = at(-.08, 0, 0), b = at(.375, 0, -.06, 0, .18); unit(into(u), a); unit(into(u), b);
  plug(into(u), a.clone().multiply(END));
  const e = V(-UNIT / 2 - .02, 0, 0).applyMatrix4(b);
  tube(u, [V(.07, 0, 0), V(.13, 0, 0), e.clone().add(V(-.04, 0, .007)), e], .0095, M.cable, .03);
  tube(u, [V(-.22, 0, 0), V(-.37, 0, 0), V(-.42, 0, .12), V(-.3, 0, .12)], .0095, M.cable, .06);
  plug(into(u), at(-.265, 0, .12, 0, 0, Math.PI / 2).multiply(at(0, 0, 0, 0, Math.PI / 2)));
}
let gear = 0;
function setGear(n) {
  gear = (n + gears.length) % gears.length; const { g, name, ...rest } = gears[gear]; Object.assign(views.gear, rest);
  gears.forEach((e, i) => { e.g.visible = i === gear; }); $('#gearName').textContent = `${gear + 1} / ${gears.length}  ${name}`; $('#exTools').hidden = !rest.explode; $('#foldTools').hidden = !rest.fold;
}
const views = {
  room: { name: '시험실', fov: 38, pos: [-6.7, 4.7, 6.3], look: [-.35, .55, -.35], wires: true,
    title: '같은 분배기만 이어 붙인 시험실', desc: () => `${cols}열 ${cols * ROWS.length}석 예시입니다. 앞줄에 ${cols}개, 좌석에 ${cols * ROWS.length}개, 모두 같은 분배기 ${cols * (ROWS.length + 1)}개를 씁니다.`,
    labels: [['연산 장치(미니PC 등)', () => V(RACK.x - .15, TOP + .066, RACK.z)], ['앞줄 분배기', splitter], ['좌석 분배기', () => V(sx, .725, ROWS[3] - .05)]] },
  split: { name: '분배기', fov: 40, pos: [-2.3, 1.75, -3.92], look: [-1.42, .1, -1.95], wires: true,
    title: '하나 더 꽂으면 한 열이 늘어난다', desc: () => `지금은 ${cols}열이라 앞줄 분배기가 ${cols}개입니다. 첫 분배기만 전원·분배 장치에 꽂고, 나머지는 앞 분배기에 잇습니다. 좌석에도 같은 분배기를 씁니다.`,
    labels: [['첫 분배기', splitter], ['두 번째 분배기', () => splitter().add(V(1.4, 0, 0))], ['좌석 분배기', () => V(sx + 1.4, .725, ROWS[0] - .05)]] },
  wire: { name: '배선', fov: 38, pos: [-4.3, 1.75, 2.9], look: [-2.3, .6, .35], wires: true,
    labels: [['좌석 분배기', () => V(sx, .725, ROWS[2] - .05)], ['다음 분배기로', () => V(sx, .715, ROWS[1] + .15)]] },
  rack: { name: '연산 장치', fov: 38, pos: [-4.05, 1.4, -1.3], look: [-3.0, .62, -2.6], wires: true,
    title: '작은 장치 한 대로 시험실 전체를', desc: '좌석에는 영상이 아니라 정지된 문제 한 장만 보냅니다. 연산 장치는 고글 카메라가 읽은 패널 위치에 맞춰 문제를 띄우고 답안을 모읍니다.',
    labels: [['연산 장치(미니PC 등)', () => V(RACK.x - .15, TOP + .066, RACK.z + .02)], ['전원·분배 장치', () => V(RACK.x + .13, TOP + .05, RACK.z - .02)], ['벽 콘센트 220V', () => V(OUTLET.x, OUTLET.y + .05, OUTLET.z)], ['분배기', splitter]] },
  seat: { name: '좌석', fov: 36, pos: [S.x - 1.55, 1.7, S.z - .3], look: [S.x - .08, .8, S.z + .12], ar: true,
    title: '밖에서 보면 빈 패널', desc: '문제는 고글 안에만 나타납니다. 응시자는 앞이 비치는 고글로 연습장을 직접 보며 풉니다.',
    labels: [['키패드', () => V(S.x + PAD.x, .74, S.z + PAD.z)], ['무광 패널', () => V(S.x, 1.0, S.z - .2)], ['당기면 빠지는 단자', () => spots.quick], ['분배기', () => V(S.x + SIDE, .725, S.z - .055)]] },
  eye: { name: '응시자 시점', fov: 62, pos: eye.toArray(), look: [S.x, .8, S.z - .08], ar: true, worn: true, title: '고글을 쓰면 문제가 보인다', desc: '키패드로 답을 고르고, 연습장에는 끌어서 글씨를 써 보세요. 키보드 1~5, ←, →, M(표시)도 됩니다.', labels: [] },
  gear: { name: '기기', fov: 30, gear: true },
};
setGear(+new URLSearchParams(location.search).get('gear') || 0);
let view = 'room', wire = 'desk', worn = false, tween = null;
const mark = (el, v) => el.setAttribute('aria-pressed', v);
function text() {
  const v = views[view]; $('#title').textContent = v.title || wiring[wire][1]; $('#desc').textContent = (typeof v.desc === 'function' ? v.desc() : v.desc) || wiring[wire][2];
}
function setCols(n) {
  cols = Math.min(COLS.length, Math.max(2, n)); for (const o of perSeat) o.count = cols * ROWS.length;
  $('#cols').textContent = `${cols}열`; $('#less').disabled = cols === 2; $('#more').disabled = cols === COLS.length; setWire(wire);
}
function setWire(m) {
  const old = Object.keys(wiring).map(k => room.getObjectByName(k)).find(Boolean); if (old) { room.remove(old); old.traverse(o => o.geometry?.dispose()); }
  wire = m; buildWiring(m);
  document.querySelectorAll('[data-wire]').forEach(b => mark(b, b.dataset.wire === m)); text(); renderer.shadowMap.needsUpdate = true;
}
function setWorn(on) { worn = on; ar.visible = on; mark($('#wear'), on); document.body.classList.toggle('worn', on && view === 'eye'); }
function place(v) { // 세로 화면에서는 뒤로 물러난다
  const look = V(...v.look), pos = V(...v.pos), k = v.worn ? 1 : Math.max(1, 1.4 / camera.aspect);
  const tall = v.worn && camera.aspect < 1; if (tall) { look.x -= .06; pos.x -= .06; } // 키패드까지 보이게
  if (v.worn && innerHeight <= 500 && !tall) look.y -= .1; // 가로로 든 휴대폰: 연습장이 버튼 위로 올라오게
  return { pos: pos.sub(look).multiplyScalar(k).add(look), look, fov: tall ? 95 : v.fov };
}
function go(id, now) {
  const jump = now || calm || !!views[view].gear !== !!views[id].gear;
  view = id; const v = views[id], to = place(v);
  history.replaceState(null, '', '#' + id);
  room.visible = !v.gear; device.visible = !!v.gear; controls.enabled = !v.worn;
  $('#wireBar').hidden = !v.wires; $('#arBar').hidden = !v.ar; $('#exBar').hidden = $('#prevGear').hidden = $('#nextGear').hidden = !v.gear;
  document.querySelectorAll('[data-view]').forEach(b => mark(b, b.dataset.view === id));
  for (const [o, m] of wearers) { o.setMatrixAt(FOCUS, v.worn ? new THREE.Matrix4().makeScale(0, 0, 0) : m); o.instanceMatrix.needsUpdate = true; }
  setWorn(!!v.worn); text(); renderer.shadowMap.needsUpdate = true;
  $('#labels').replaceChildren(...v.labels.map(([t]) => Object.assign(document.createElement('div'), { className: 'label', textContent: t })));
  if (innerHeight <= 500 && !v.worn && camera.aspect > 1) camera.setViewOffset(innerWidth, innerHeight, -innerWidth * .11, 0, innerWidth, innerHeight); else camera.clearViewOffset(); // 가로로 든 휴대폰: 왼쪽 설명 카드를 피한다
  tween = { a: camera.position.clone(), b: controls.target.clone(), f: camera.fov, to, t: jump ? 1 : 0 };
}
for (const k in wiring) { const b = document.createElement('button'); b.textContent = wiring[k][0]; b.dataset.wire = k; b.onclick = () => setWire(k); $('#wireBar').append(b); }
$('#less').onclick = () => setCols(cols - 1); $('#more').onclick = () => setCols(cols + 1); $('#wireBar').append($('#colBox'));
for (const k in views) { const b = document.createElement('button'); b.textContent = views[k].name; b.dataset.view = k; b.onclick = () => go(k); $('#views').append(b); }
const stepGear = d => { setGear(gear + d); go('gear'); };
$('#prevGear').onclick = () => stepGear(-1); $('#nextGear').onclick = () => stepGear(1);
$('#wear').onclick = () => setWorn(!worn);
$('#explode').oninput = e => explode(e.target.value / 100);
$('#fold').oninput = e => foldPanel(e.target.value / 100);
$('#fold').value = 100 * (new URLSearchParams(location.search).get('fold') || 0); foldPanel($('#fold').value / 100);
$('#mann').onclick = () => { parts.head.visible = !parts.head.visible; mark($('#mann'), parts.head.visible); };
// 키패드 누르기: 3D 버튼 클릭, 또는 키보드 1~5, ←, →, M
const ray = new THREE.Raycaster(), canvas = renderer.domElement;
function keyAt(e) {
  if (!views[view].ar) return null;
  ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
  const hit = ray.intersectObjects(keys.map(k => k.meshes[0][0])).find(h => h.instanceId === FOCUS);
  return hit && keys.find(k => k.meshes[0][0] === hit.object);
}
const paperPlane = new THREE.Plane(V(0, 1, 0), -NOTE.y);
function paperAt(e) { // 연습장 위의 위치(0~1). 벗어나면 null
  if (!views[view].ar) return null;
  ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
  const h = ray.ray.intersectPlane(paperPlane, V(0, 0, 0)); if (!h) return null;
  const u = (h.x - S.x) / NOTE.w + .5, v = (h.z - S.z - NOTE.z) / NOTE.d + .5;
  if (u < 0 || u > 1 || v < 0 || v > 1) return null;
  penTo.set(h.x - S.x, TIP.y, h.z - S.z); return [u, v];
}
function followPad(e) { // 키패드 위에 있으면 왼손이 다가간다
  if (e.pointerType !== 'mouse' || performance.now() < tapUntil) return;
  const h = views[view].ar && writer === null && ray.ray.intersectPlane(padPlane, V(0, 0, 0)), x = h ? h.x - S.x : 9, z = h ? h.z - S.z : 9;
  if (Math.abs(x - PAD.x) < .06 && Math.abs(z - PAD.z) < .06) reach(x, z); else leftTo.set(0, 0, 0);
}
const padPlane = new THREE.Plane(V(0, 1, 0), -(PAD.y + .018));
let writer = null; // 쓰고 있는 포인터
const stopWriting = e => { if (e.pointerId !== writer) return; note.up(); writer = null; controls.enabled = !views[view].worn; };
canvas.addEventListener('pointerdown', e => {
  if (writer !== null || e.button) return; const p = paperAt(e); if (!p) return;
  writer = e.pointerId; controls.enabled = false; tween = null; canvas.setPointerCapture(writer); penAt.copy(penTo); note.down(p);
}, true);
canvas.addEventListener('pointermove', e => {
  if (e.pointerId !== writer) { if (writer === null && e.pointerType === 'mouse' && !paperAt(e)) penTo.copy(TIP); return; }
  const list = e.getCoalescedEvents?.() ?? []; for (const c of list.length ? list : [e]) {
    const p = paperAt(c); if (!p) note.up(); else if (note.writing) note.move(p); else note.down(p); // 종이를 벗어나면 획을 끊는다
  }
  penAt.copy(penTo);
}, true);
canvas.addEventListener('pointerup', stopWriting); canvas.addEventListener('pointercancel', stopWriting);
let from = null;
canvas.addEventListener('pointerdown', e => { from = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', e => { if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 8) { const k = keyAt(e); if (k) press(k.id); } from = null; });
canvas.addEventListener('pointermove', e => { if (writer === null) canvas.style.cursor = keyAt(e) ? 'pointer' : paperAt(e) ? 'crosshair' : ''; followPad(e); });
addEventListener('keydown', e => {
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  if (view === 'gear' && e.target.type !== 'range' && /^Arrow(Left|Right)$/.test(e.key)) return stepGear(e.key === 'ArrowLeft' ? -1 : 1);
  if (!views[view].ar) return;
  const id = /^[1-5]$/.test(e.key) ? e.key : { ArrowLeft: 'prev', ArrowRight: 'next', m: 'mark', M: 'mark', ㅡ: 'mark' }[e.key];
  if (id) { e.preventDefault(); press(id); }
});
const sway = new THREE.Vector2(); addEventListener('pointermove', e => e.pointerType === 'mouse' && sway.set(e.clientX / innerWidth - .5, e.clientY / innerHeight - .5));
controls.addEventListener('start', () => { tween = null; });

function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); if (parts.head) go(view, true); }
addEventListener('resize', resize); resize();
const ask = new URLSearchParams(location.search); // 화면 캡처용: index.html?wire=ceil&cols=6#room
if (ask.get('wire') in wiring) wire = ask.get('wire'); setCols(+ask.get('cols') || 4);

let last = 0;
renderer.setAnimationLoop(ms => {
  const dt = Math.min(.5, (ms - last) / 1000); last = ms;
  if (tween) {
    tween.t = Math.min(1, tween.t + dt / 1.1); const k = 1 - (1 - tween.t) ** 4, { to } = tween;
    camera.position.lerpVectors(tween.a, to.pos, k); controls.target.lerpVectors(tween.b, to.look, k);
    camera.fov = tween.f + (to.fov - tween.f) * k; camera.updateProjectionMatrix(); camera.lookAt(controls.target);
    if (tween.t === 1) tween = null;
  } else if (views[view].worn && writer === null) {
    const { pos, look } = place(views[view]), r = calm ? 0 : 1;
    camera.position.lerp(pos.add(V(sway.x * .05 * r, -sway.y * .025 * r, 0)), .08); camera.lookAt(look.add(V(sway.x * .06 * r, -sway.y * .03 * r, 0)));
  } else if (!views[view].worn) controls.update();
  note.draw(performance.now());
  if (penAt.distanceToSquared(penTo) > 1e-8 || writer !== null) { if (writer === null) penAt.lerp(penTo, Math.min(1, dt * 14)); moveArm(armR, penAt.clone().sub(TIP)); }
  {
    if (tapUntil && performance.now() > tapUntil) { tapUntil = 0; if (canvas.style.cursor !== 'pointer') leftTo.set(0, 0, 0); }
    const tap = Math.max(...keys.map(k => Math.sin(k.down * Math.PI)));
    if (tap > .01 || leftAt.distanceToSquared(leftTo) > 1e-8) { leftAt.lerp(leftTo, Math.min(1, dt * 9)); moveArm(armL, leftAt.clone().add(V(0, -.005 * tap, -.008 * tap))); }
  }
  for (const k of keys) if (k.down > 0) {
    k.down = Math.max(0, k.down - dt * 5);
    for (const [o, m] of k.meshes) { o.setMatrixAt(FOCUS, new THREE.Matrix4().makeTranslation(0, -.003 * Math.sin(k.down * Math.PI), 0).multiply(m)); o.instanceMatrix.needsUpdate = true; }
  }
  if (room.visible) {
    const m = new THREE.Matrix4(); let n = 0;
    for (const r of room.getObjectByName(wire).userData.routes) { // 1.6m 간격. 분배기 줄에서는 같은 자리에 겹쳐 하나로 보인다
      const len = r.getLength(); for (let d = calm ? .4 : ms * .00045 % 1.6; d < len && n < 150; d += 1.6) pulses.setMatrixAt(n++, m.makeTranslation(r.getPointAt(d / len)));
    }
    pulses.count = n; pulses.instanceMatrix.needsUpdate = true;
  }
  views[view].labels.forEach(([, p, hid], i) => {
    const el = $('#labels').children[i]; if (!el) return;
    const inside = typeof hid === 'function' ? hid() : hid && open < .35; // 분해해야 보이는 부품
    const q = (typeof p === 'function' ? p().clone() : parts[p].getWorldPosition(V(0, 0, 0))).project(camera);
    el.hidden = inside || q.z > 1 || !!(tween && tween.t < .8);
    const lx = (q.x + 1) / 2 * innerWidth, half = el.offsetWidth / 2 + 6, cx = lx > 0 && lx < innerWidth ? Math.min(innerWidth - half, Math.max(half, lx)) : lx; // 이름표가 화면 끝에서 잘리지 않게
    el.style.setProperty('--p', `${lx - cx}px`);
    el.style.transform = `translate(${cx}px,${(1 - q.y) / 2 * innerHeight - 20}px) translate(-50%,-100%)`;
  });
  renderer.render(scene, camera);
});
new GLTFLoader().parse(helmet.buffer.slice(helmet.byteOffset, helmet.byteOffset + helmet.byteLength), '', useModel, e => { $('#desc').textContent = '헤드셋 모델을 불러오지 못했습니다.'; console.error(e); });
