// A visit on the stage (docs/MY_PLACE.md, "Friends come to visit"): the flat of one of the two, both in it (home/company.js), the camera, and touching the floor or a seat.
// Like the furniture, all of it is loaded only when somebody says yes to a visit.
import * as THREE from 'three';
import { DATE_PLACES } from '../party.js';
import { between } from '../home/between.js';
import { firstPlan } from '../home/plan.js';
import { around, openSpot } from '../home/walk.js';
import { EYE_HEIGHT, lookToward } from '../rooms/remote.js';
import { turnTo } from './lobby.js';

const TAP = 450, STILL = 7, ROUND = 0.75, OVER = 0.95, MOST = 2, WELL = 1.5; // ms and px: longer or further is turning the view; metres beside each of the two, and above the middle for their heads; how much further away the camera goes for both, and up to where that looks well

/** @param visit visit.js; remote rooms/remote.js; avatars () -> { me, them }; ids () -> the other one's id in the room; send (data) to the other page */
export function createVisitStage({ stage, visit, remote, avatars, them, send, calm = () => false }) {
  const { controls, camera } = stage, canvas = stage.renderer.domElement, ray = new THREE.Raycaster(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), aside = new THREE.Vector3(), over = { right: 0, bottom: 0 };
  let tea = null, seats = null, game = null, pets = null, fits = true; // pets: home/pets.js; fits: a selfie can be taken where they have tea; tea: createTea of home/tea.js; seats: the two for it, the host's first; game: where on the floor one is played, or null
  let kit = null, on = false, plan = null, flat = null, company = null, places = [], down = null, looked = '', wide = 1, hello = 0, round = null, sat = null, look = 0, still = 0;
  /** What stands before one of the two is left out for as long as it does. */
  function clear() {
    const g = flat.group.position, eye = [camera.position.x - g.x, camera.position.y, camera.position.z - g.z], two = them() ? [company.me, company.them] : [company.me], sat_ = [company.me, company.them].map((w) => w.seat?.piece);
    flat.away = new Set(two.flatMap((w) => [w.seat ? 0.85 : 1, w.seat ? 1.2 : 1.55].flatMap((y) => between(plan, eye, [w.x, y, w.z], [...sat_, ...(tea?.tables ?? [])]))));
  }
  /** From the side of the two, out of the room and not from the wall, so both faces are seen. */
  function side() { const { me, them: o } = company, a = Math.atan2(o.x - me.x, o.z - me.z), mx = (me.x + o.x) / 2, mz = (me.z + o.z) / 2, room = (b) => Math.hypot(mx + 2 * Math.sin(b), mz + 2 * Math.cos(b)); return [a + Math.PI / 2, a - Math.PI / 2].sort((p, q) => room(p) - room(q))[0]; }
  controls.addEventListener('start', () => { round = null; }); // whoever turns the picture has it their way
  DATE_PLACES.visit = { real: () => (flat = kit.createFlat(() => plan)) };
  function cover() {
    const { clientWidth: w, clientHeight: h } = canvas, key = `${w} ${h} ${over.right} ${over.bottom}`; if (key === looked && (camera.view?.enabled || !(over.right || over.bottom))) return; looked = key;
    if ((over.right || over.bottom) && w && h) camera.setViewOffset(w, h, over.right / 2, over.bottom / 2, w, h); else if (camera.view?.enabled) camera.clearViewOffset();
  }
  /** While a game has the stage (games/), the flat stands so that its free spot is where the game is, and what is in the way there steps aside. */
  function clearGame() {
    const [x, z] = game, eye = [camera.position.x + x, camera.position.y, camera.position.z + z], all = avatars(); flat.away = new Set(around(plan, x, z, 1.05));
    for (const a of [all.me, all.them]) if (a) for (const y of [0.9, 1.4]) for (const id of between(plan, eye, [a.object3d.position.x + x, y, a.object3d.position.z + z])) flat.away.add(id);
    for (const id of between(plan, eye, [x, 0.8, z])) flat.away.add(id);
  }
  const findSeats = () => { seats = visit.state.host && company ? kit.teaSeats(plan, company.seats) : null; };
  const whose = (id) => (id === 'me' ? 'me' : 'them');
  /** Where each stands, and their pets: those find their own way round the furniture. */
  const ride = () => remote.ride((id) => ({ ...(places[id === 'me' ? 0 : 1] ?? { x: 0, z: 0, yaw: 0 }), pet: (by) => { const p = pets.at(whose(id), by && whose(by)); return { ...p, x: p.x - company.me.x, z: p.z - company.me.z }; } }), { pets: true });
  function view() { const a = side(), up = camera.aspect < 1, far = up ? 4.6 : 3.9; controls.minDistance = 1.5; controls.maxDistance = 10; wide = 1; aside.set(0, 0, 0); controls.target.set(0, 1.05, 0); camera.position.set(far * Math.sin(a), 1.75, far * Math.cos(a)); controls.update(); }
  function aim(e) { const r = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera); }
  /** The piece under the finger and where: [piece, x, z] in the flat; or the floor: [null, x, z]; or null. */
  function under() {
    let best = null; for (const [id, b] of flat.pieces) { if (!b.group.visible) continue; const h = ray.intersectObjects(b.group.children.filter((m) => m.isMesh && m.name !== 'under'), false)[0]; if (h && (!best || h.distance < best.far)) best = { id, far: h.distance, at: h.point }; }
    const p = best?.at ?? ray.ray.intersectPlane(floor, hit); return p && [best?.id ?? null, p.x - flat.group.position.x, p.z - flat.group.position.z];
  }
  canvas.addEventListener('pointerdown', (e) => { down = on && e.isPrimary && !e.button ? [e.clientX, e.clientY, performance.now()] : null; });
  canvas.addEventListener('pointerup', (e) => {
    const d = down; down = null; if (!on || tea || game || !d || !company || Math.hypot(e.clientX - d[0], e.clientY - d[1]) > STILL || performance.now() - d[2] > TAP) return;
    aim(e); const at = under(); if (!at) return; const [piece, x, z] = at, s = piece && company.seats.filter((q) => q.piece === piece).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; if (s) company.sit(s.id); else company.go(x, z);
  });
  const api = {
    get on() { return on; }, get company() { return company; },
    /** What a flat and two people in it need. Rejects when it cannot be loaded. */
    async prepare() { if (kit) return; const [{ createFlat }, { createCompany }, { createTea, teaSeats }, { createHomePets }, { selfieSpot }] = await Promise.all([import('../home/flat.js'), import('../home/company.js'), import('../home/tea.js'), import('../home/pets.js'), import('../home/selfie.js')]); kit = { createFlat, createCompany, createTea, teaSeats, createHomePets, selfieSpot }; },
    /** What must be there before the place is shown. */
    ready() { plan = visit.state.plan ?? firstPlan(); return !!kit; },
    /** The flat is on the stage: both come in. */
    begin() {
      on = true; looked = ''; company = kit.createCompany({ plan, first: visit.state.host === 'me', send, calm }); pets = kit.createHomePets(plan); places = []; fits = true;
      game = tea = null; findSeats(); ride(); view(); hello = 1.2; round = sat = null; still = 0; api.tick(0);
    },
    end() {
      if (!on) return; on = false; tea?.dispose(); tea = game = null; company = null; flat = null; down = null; controls.maxDistance = 7; if (camera.view?.enabled) camera.clearViewOffset(); remote.ride(null); const a = avatars(); for (const who of [a.me, a.them]) { who?.setSit?.(null); who?.setWalk?.(0); }
    },
    /** The other one comes in, while we are at home already. */
    arrive() { if (!on) return; company.arrive(); hello = 1.2; },
    /** A gift stands somewhere now. */
    put(p) { if (!flat) return; plan = visit.state.plan; flat.put(p); company?.settle(plan); pets?.settle(plan); findSeats(); },
    /** Whether there is somewhere to have tea. */
    get teaFor() { return on && !!seats; },
    /** Tea for two (doingStage.js, `own`): both walk to their seats, and it is poured when they sit. Both pages find the same seats, for they have the same plan. */
    tea() {
      if (!on || !seats) return null; const mine = visit.state.host === 'me' ? 0 : 1, both = seats, made = kit.createTea({ plan, seats: both, calm }), at = company; flat.group.add(made.group); tea = made; fits = (kit.selfieSpot(plan, { ...both[0], seat: both[0] }, { ...both[1], seat: both[1] })?.me.sit ?? null) !== null;
      at.sit(both[mine].id); at.take({ walk: { seat: both[1 - mine].id } }); return { ...made, mine, ready: () => at.me.seat?.id === both[mine].id && at.them.seat?.id === both[1 - mine].id, dispose() { made.dispose(); if (tea === made) { tea = null; fits = true; } } };
    },
    /** Whether a selfie can be taken now: at tea only where they sit. */
    get selfieFor() { return on && !!them() && fits; },
    /** A picture of the two (home/selfie.js): they take their places for it, `cam` is put there, draw() takes it, and they are back before anybody sees it. False: there is no place for one. */
    photo(cam, draw) {
      if (!on || !flat || !company) return false; const spot = kit.selfieSpot(plan, company.me, company.them); if (!spot) return false;
      const { me } = company, [fx, fy, fz] = spot.from, all = avatars(), who = [[all.me, spot.me, places[0]], [all.them, spot.them, places[1]]].filter(([a, , p]) => a && p), settle = (a) => { for (let i = 0; i < 20; i++) a.update(0.1); };
      cam.fov = spot.fov; cam.position.set(fx - me.x, fy, fz - me.z); cam.lookAt(spot.to[0] - me.x, spot.to[1], spot.to[2] - me.z); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      const was = who.map(([a]) => [a.object3d.position.x, a.object3d.position.z, a.object3d.rotation.y]), away = flat.away; flat.away = new Set();
      for (const [a, s] of who) {
        const x = s.x - me.x, z = s.z - me.z, o = a.object3d; o.position.x = x; o.position.z = z; o.rotation.y = s.yaw; a.setWalk?.(0); a.setSit?.(s.sit);
        a.setLookAt?.(lookToward([x, (s.sit === null ? EYE_HEIGHT : s.sit + 0.74) * a.viewScale, z], s.yaw, cam.position.toArray())); settle(a);
      }
      flat.update(0, cam); // the walls as the picture sees them
      try { draw(); } finally { flat.away = away; who.forEach(([a, , p], i) => { const o = a.object3d; [o.position.x, o.position.z, o.rotation.y] = was[i]; a.setWalk?.(p.speed); a.setSit?.(p.sit ?? null); a.setLookAt?.(null); settle(a); }); }
      return true;
    },
    /** A game for two begins or is over. */
    play(yes) {
      if (!on || yes === !!game) return; if (yes) { game = openSpot(plan); company.gather(game); looked = ''; if (camera.view?.enabled) camera.clearViewOffset(); return; }
      company.gather(game); game = null; pets.forget(); places = company.lay(['me', 'them']); ride(); view(); sat = null; // whoever strayed is back too
    },
    take(data) { company?.take(data); },
    get seated() { return !!company?.me.seat; },
    sitOrStand() { if (!company || tea || game) return; if (company.me.seat) { company.stand(); return; } const { me } = company, bed = (q) => (plan.pieces.find((p) => p.id === q.piece)?.kind === 'bed' ? 50 : 0), far = (q) => Math.hypot(q.x - me.x, q.z - me.z) + bed(q), s = [...company.seats].sort((a, b) => far(a) - far(b))[0]; if (s) company.sit(s.id); },
    /** How much of the picture the panel lies over, in pixels. */
    cover(right, bottom) { over.right = right; over.bottom = bottom; },
    /** Every frame, before the avatars are drawn. push: [to the right, back] from the keys, or null. */
    tick(dt, push = null) {
      if (!on || !flat) return; if (game) { flat.group.position.set(-game[0], 0, -game[1]); company.tick(dt); if ((look -= dt) <= 0) { look = 0.15; clearGame(); } return; }
      let way = null; if (tea) push = null; if (hello > 0 && (hello -= dt) <= 0 && them()) avatars().me?.play?.('wave')?.catch?.(() => {}); // each page greets for itself; the room line shows it to the other one
      if (push) { const a = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z), c = Math.cos(a), s = Math.sin(a), l = Math.hypot(...push); way = [(push[0] * c + push[1] * s) / l, (push[1] * c - push[0] * s) / l]; }
      company.tick(dt, way); pets.tick(dt, company, { me: remote.hasPet('me'), them: remote.hasPet(them()) }, [camera.position.x - flat.group.position.x, camera.position.z - flat.group.position.z]); places = company.lay(['me', 'them']); const { me } = company, all = avatars(); flat.group.position.set(-me.x, 0, -me.z);
      for (const [a, p] of [[all.me, places[0]], [all.them, places[1]]]) if (a && p) { a.setWalk?.(p.speed); a.setSit?.(p.sit ?? null); }
      if (!them() && all.me) { all.me.object3d.position.set(0, 0, 0); all.me.object3d.rotation.y = places[0].yaw; } // alone at home there is nobody to stand beside (rooms/remote.js)
      if (sat !== me.seat) { sat = me.seat; round = sat ? sat.yaw + 0.55 * (turnTo(sat.yaw, Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z)) < 0 ? -1 : 1) : null; } // sitting, one is seen from the front
      if (round !== null) { const x = camera.position.x - controls.target.x, z = camera.position.z - controls.target.z, left = turnTo(Math.atan2(x, z), round), a = left * (calm() ? 1 : 1 - Math.exp(-1.6 * dt)), c = Math.cos(a), s = Math.sin(a); camera.position.x = controls.target.x + x * c + z * s; camera.position.z = controls.target.z + z * c - x * s; if (Math.abs(left) < 0.02) round = null; }
      const o = them() ? places[1] : null, e = 1 - Math.exp(-2.5 * dt), x = (o ? o.x / 2 : 0) - aside.x, z = (o ? o.z / 2 : 0) - aside.z; // the picture goes along between the two, however one has turned it
      aside.x += x * e; aside.z += z * e; controls.target.x += x * e; controls.target.z += z * e; camera.position.x += x * e; camera.position.z += z * e;
      const dx = camera.position.x - controls.target.x, dy = camera.position.y - controls.target.y, dz = camera.position.z - controls.target.z, flatly = Math.hypot(dx, dz) || 1, apart = o ? Math.abs(o.x * dz - o.z * dx) / flatly : 0; // as seen from here
      const half = Math.tan((camera.fov * Math.PI) / 360), free = camera.aspect * (1 - over.right / (canvas.clientWidth || 1)), high = Math.max(0.2, 1 - over.bottom / (canvas.clientHeight || 1)), own = Math.hypot(dx, dy, dz) / wide, up = me.seat && (!o || company.them.seat) ? 0.4 : OVER;
      const need = (a) => { const s = Math.sin(a), c = Math.cos(a), deep = o ? Math.abs(o.x * s + o.z * c) / 2 : 0, wideOf = o ? Math.abs(o.x * c - o.z * s) / 2 : 0; return deep + Math.max((wideOf + ROUND) / (half * free), up / (half * high)); }, from = Math.atan2(dx, dz); // how far away the camera has to be to have both in the free part of the picture, from the side a
      const was = still; still = o && !me.speed && !company.them.speed ? still + dt : 0; if (still >= 0.5 && was < 0.5 && !me.seat && round === null && Math.hypot(o.x, o.z) < 2.2 && apart < 0.5) round = side(); // they stopped to talk and one hides the other: once, from the side
      else if (still >= 0.5 && was < 0.5 && !me.seat && round === null && o && (need(from) > WELL * own || apart < 0.5)) { const [best] = Array.from({ length: 48 }, (_, i) => (i / 24 - 1) * Math.PI).map((t) => [Math.max(0, need(from + t) / own - WELL) * 9 + Math.max(0, 0.9 - Math.abs(o.x * Math.cos(from + t) - o.z * Math.sin(from + t))) * 9 + Math.abs(t), from + t]).sort((p, q) => p[0] - q[0]); round = best[1]; } // they stopped far apart, more than a narrow screen holds: once, from where both are in it and neither hides the other
      const to = Math.max(1, Math.min(MOST, need(from) / own)), now = wide + (to - wide) * e, grow = now / wide; wide = now;
      camera.position.set(controls.target.x + dx * grow, controls.target.y + dy * grow, controls.target.z + dz * grow); cover(); if ((look -= dt) <= 0) { look = 0.15; clear(); }
    },
  };
  return api;
}
