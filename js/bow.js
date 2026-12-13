/* Scene 1: first-person bow in a black room. Nock → draw → aim → release. */
(() => {
  "use strict";
  const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z);
  const R = 1.05, TZ = -9;                 // target radius and depth
  const hint = document.getElementById("bowHint");
  const powerBar = document.querySelector("#power i");

  let scene, camera, rig, bow, limbs = [], strings = [], arrow, drawHand, dot, beam, burst, shards = [], hero;
  let state = "idle";                      // idle | nocking | ready | drawing | flying | hit
  let w_ = 1, h_ = 1, clock = 0, draw = 0, pull = 0, start = null, aim = { x: 0, y: 0 }, keyDraw = false, flightFrom, flightTo;

  const pinkMix = { value: 0 };
  const sfx = Object.fromEntries([
    ["load", "assets/sounds/Bow Loading.mp3"],
    ["pull", "assets/sounds/Bow Arrow Pullback.mp3"],
    ["hit", "assets/sounds/Target Hitting.mp3"],
    ["fly", "assets/sounds/Target Piece Flying.mp3"]
  ].map(([k, p]) => { const a = new Audio(encodeURI(p)); a.preload = "auto"; return [k, a]; }));
  const playSfx = k => { const a = sfx[k]; if (!a) return; a.currentTime = 0; a.play().catch(() => {}); };
  const stopSfx = k => { const a = sfx[k]; if (!a) return; a.pause(); a.currentTime = 0; };
  const std = (color, extra) => new T.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
  const say = s => { hint.textContent = s; };

  /* cylinder stretched between two points (string, fingers, forearms) */
  function rod(a, b, radius, mat, parent) {
    const m = new T.Mesh(new T.CapsuleGeometry(radius, Math.max(a.distanceTo(b), 0.001), 4, 10), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
    parent.add(m); return m;
  }
  function stretch(mesh, a, b) {
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.scale.y = a.distanceTo(b);
    mesh.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
  }

  function targetTexture() {
    const c = document.createElement("canvas"); c.width = c.height = 1024;
    const x = c.getContext("2d");
    ["#efe6d2", "#efe6d2", "#2b2b30", "#2b2b30", "#2f7fc1", "#2f7fc1", "#d23b3b", "#d23b3b", "#f4c430", "#f4c430"]
      .forEach((col, i) => {
        x.fillStyle = col; x.beginPath(); x.arc(512, 512, 512 * (1 - i / 10), 0, 7); x.fill();
        x.strokeStyle = i === 2 || i === 3 ? "#888" : "#0006"; x.lineWidth = 3; x.stroke();
      });
    for (let i = 0; i < 5000; i++) {
      x.fillStyle = `rgba(${i % 2 ? "0,0,0" : "255,255,255"},.07)`;
      x.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 9);
    }
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    t.repeat.set(1 / (2 * R), 1 / (2 * R)); t.offset.set(0.5, 0.5);
    return t;
  }

  /* the target is pre-cut into shards that fit together until it is hit */
  function buildTarget() {
    const tex = targetTexture();
    const face = std(0xffffff, { map: tex, roughness: 0.85 }), wood = std(0x8a5c2e, { roughness: 0.9 });
    const RINGS = 3, SEG = 11, grid = [];
    for (let r = 0; r <= RINGS; r++) {
      grid.push([]);
      for (let s = 0; s < SEG; s++) {
        const inner = r > 0 && r < RINGS;
        const rad = R * r / RINGS + (inner ? (Math.random() - 0.5) * 0.18 : 0);
        const a = s / SEG * Math.PI * 2 + (inner ? (Math.random() - 0.5) * 0.35 : 0);
        grid[r].push(new T.Vector2(Math.cos(a) * rad, Math.sin(a) * rad));
      }
    }
    for (let r = 0; r < RINGS; r++) for (let s = 0; s < SEG; s++) {
      const n = (s + 1) % SEG;
      let pts;
      if (r === 0) pts = [new T.Vector2(0, 0), grid[1][s], grid[1][n]];
      else if (r === RINGS - 1) {           // keep the outer rim round
        const a0 = s / SEG * Math.PI * 2, step = Math.PI * 2 / SEG;
        const arc = [0, 1, 2, 3, 4].map(k => new T.Vector2(Math.cos(a0 + step * k / 4) * R, Math.sin(a0 + step * k / 4) * R));
        pts = [grid[r][s], ...arc, grid[r][n]];
      } else pts = [grid[r][s], grid[r + 1][s], grid[r + 1][n], grid[r][n]];
      const geo = new T.ExtrudeGeometry(new T.Shape(pts), { depth: 0.16, bevelEnabled: false });
      const c = pts.reduce((a, p) => a.add(p), new T.Vector2()).divideScalar(pts.length);
      geo.translate(-c.x, -c.y, -0.08);
      const m = new T.Mesh(geo, [face, wood]);
      m.userData.home = V(c.x, c.y, TZ);
      m.position.copy(m.userData.home);
      scene.add(m); shards.push(m);
    }
  }

  function buildArrow() {
    const g = new T.Group();               // nock at origin, tip at -z
    const along = (m, z) => { m.position.z = z; m.rotation.x = -Math.PI / 2; g.add(m); return m; };
    along(new T.Mesh(new T.CylinderGeometry(0.009, 0.009, 0.96, 10), std(0xc9a06a)), -0.48);
    along(new T.Mesh(new T.ConeGeometry(0.024, 0.09, 4), std(0xd8dde4, { metalness: 0.8, roughness: 0.25 })), -0.995);
    along(new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.035, 8), std(0xe96f9f)), -0.005);
    const f = new T.Shape([[0, 0], [0.042, 0.02], [0.042, 0.12], [0, 0.18]].map(p => new T.Vector2(...p)));
    const geo = new T.ShapeGeometry(f); geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 3; i++) {
      const v = new T.Mesh(geo, std(i ? 0xf3ead8 : 0xe96f9f, { side: T.DoubleSide }));
      v.position.z = -0.03; v.rotation.z = i * Math.PI * 2 / 3; g.add(v);
    }
    return g;
  }

  function buildBow() {
    bow = new T.Group();
    const wood = std(0x9a5a2c, { roughness: 0.35 }), leather = std(0x2a1a12, { roughness: 0.9 });
    const glove = std(0x5a3a28, { roughness: 0.8 }), skin = std(0xc58c6d), sleeve = std(0x252a38, { roughness: 1 });

    [1, -1].forEach(s => {                 // upper and lower limbs
      const limb = new T.Group();
      const curve = new T.CatmullRomCurve3([V(0, 0.07 * s, 0), V(0, 0.24 * s, -0.04), V(0, 0.44 * s, 0.02),
        V(0, 0.59 * s, 0.17), V(0, 0.65 * s, 0.15)]);
      const geo = new T.TubeGeometry(curve, 48, 0.022, 10);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {  // taper toward the tips
        const u = Math.floor(i / 11) / 48, c = curve.getPointAt(u), k = 1 - u * 0.62;
        p.setXYZ(i, c.x + (p.getX(i) - c.x) * k * 1.35, c.y + (p.getY(i) - c.y) * k, c.z + (p.getZ(i) - c.z) * k);
      }
      limb.add(new T.Mesh(geo, wood));
      const tip = new T.Object3D(); tip.position.set(0, 0.6 * s, 0.17); limb.add(tip);
      bow.add(limb); limbs.push({ limb, tip, s });
    });
    rod(V(0, -0.085, 0), V(0, 0.085, 0), 0.03, leather, bow);

    /* left (bow) hand */
    for (let i = 0; i < 4; i++) {
      const y = 0.045 - i * 0.033;
      rod(V(-0.045, y, 0.02), V(-0.005, y, -0.042), 0.015, glove, bow);
      rod(V(-0.005, y, -0.042), V(0.038, y, -0.006), 0.014, glove, bow);
    }
    rod(V(-0.05, -0.005, 0.035), V(-0.05, -0.07, 0.06), 0.035, glove, bow);
    rod(V(-0.04, 0.035, 0.04), V(0.025, 0.055, 0.02), 0.015, skin, bow);
    rod(V(-0.065, -0.085, 0.07), V(-0.36, -0.48, 0.38), 0.055, sleeve, bow);

    const sm = std(0xf1e6cf, { emissive: 0x3b3428 });
    for (let i = 0; i < 2; i++) {
      const m = new T.Mesh(new T.CylinderGeometry(0.0022, 0.0022, 1, 6), sm);
      bow.add(m); strings.push(m);
    }

    /* right (draw) hand: its origin is the nock point */
    drawHand = new T.Group();
    [0.028, -0.026, -0.058].forEach(y => {
      rod(V(-0.012, y, -0.008), V(0.012, y, 0.026), 0.012, skin, drawHand);
      rod(V(0.012, y, 0.026), V(0.065, y - 0.012, 0.045), 0.015, glove, drawHand);
    });
    rod(V(0.08, -0.025, 0.05), V(0.11, -0.05, 0.08), 0.038, glove, drawHand);
    rod(V(0.12, -0.065, 0.09), V(0.42, -0.34, 0.34), 0.05, sleeve, drawHand);
    bow.add(drawHand);
  }

  /* draw: 0 = relaxed, 1 = full. Positions string, limbs, hand and arrow. */
  function poseBow() {
    limbs.forEach(l => { l.limb.rotation.x = l.s * draw * 0.2; l.limb.updateMatrix(); });
    const rest = V(0, 0.012, 0.165), full = V(0.2, -0.05, 0.6);
    const nock = rest.clone().lerp(full, draw);
    limbs.forEach((l, i) => stretch(strings[i], l.tip.position.clone().applyMatrix4(l.limb.matrix), nock));
    drawHand.position.copy(nock);
    drawHand.visible = state === "ready" || state === "drawing";
    if (state === "ready" || state === "drawing") {
      arrow.position.copy(nock);
      arrow.lookAt(0, 0, 0); arrow.rotation.set(0, 0, 0);
      arrow.quaternion.setFromUnitVectors(V(0, 0, -1), V(0.028, 0.012, -0.03).sub(nock).normalize());
    }
  }

  function nockArrow() {
    if (state !== "idle") return;
    state = "nocking"; clock = 0; say("Nocking…"); playSfx("load");
  }
  function beginDraw() { state = "drawing"; say("Pull down · slide to aim · release"); playSfx("pull"); }

  function release() {
    if (state !== "drawing") return;
    start = null; stopSfx("pull");
    if (pull < 0.45) { state = "ready"; pull = 0; say("Pull further back before letting go"); return; }
    state = "flying"; clock = 0; dot.visible = false;
    rig.updateMatrixWorld(true);
    scene.attach(arrow);
    flightFrom = arrow.position.clone();
    flightTo = V(aim.x, aim.y, TZ + 0.09);
    draw = 0; pull = 0; say("");
  }

  function hit() {
    state = "hit"; clock = 0; beam.userData.flash = 1; burst.intensity = 2.6; playSfx("hit");
    const at = V(flightTo.x, flightTo.y, TZ);
    shards.forEach(m => {
      const out = m.userData.home.clone().sub(at);
      const push = 1.6 / (0.45 + out.length());
      m.userData.vel = V(out.x * push * 1.15, out.y * push * 1.15 + 0.45, (Math.random() - 0.3) * 2.6);
      m.userData.spin = V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiply(V(1.6, 1.6, 4));
    });
    /* one outer piece is chosen to carry us into the next scene */
    hero = shards.slice(22).reduce((a, b) => a.userData.home.y > b.userData.home.y ? a : b);
    /* smoothly illuminate and tint pink as it flies out of the spotlight */
    const selfMix = { value: 0 };
    hero.userData.selfMix = selfMix;
    hero.material = hero.material.map(m => {
      const mat = m.clone();
      mat.onBeforeCompile = sh => {
        sh.uniforms.uSelf = selfMix;
        sh.uniforms.uPink = pinkMix;
        sh.uniforms.uColor = { value: new T.Color(0xffd3e3) };
        sh.fragmentShader = "uniform float uSelf; uniform float uPink; uniform vec3 uColor;\n" + sh.fragmentShader.replace(
          "#include <opaque_fragment>",
          "outgoingLight = mix(outgoingLight, diffuseColor.rgb, uSelf);\noutgoingLight = mix(outgoingLight, uColor, uPink);\n#include <opaque_fragment>");
      };
      return mat;
    });
    say("");
  }

  function reload() {
    rig.add(arrow);
    state = "idle"; say("Missed. Tap to nock another arrow");
  }

  App.scenes[1] = {
    build() {
      Object.defineProperties(this, { scene: { get: () => scene }, camera: { get: () => camera } });
      scene = new T.Scene();
      scene.background = new T.Color(0x000000);
      camera = new T.PerspectiveCamera(60, 1, 0.05, 60);
      rig = camera; scene.add(camera);

      const spot = new T.SpotLight(0xfff1d6, 3.4, 0, 0.17, 0.55, 0);
      spot.position.set(0, 5, -4); spot.target.position.set(0, 0, TZ);
      scene.add(spot, spot.target);
      /* the archer's own sight: a soft light that only reaches the hands and bow */
      const eye = new T.PointLight(0xffe4c4, 1.7, 3, 0);
      eye.position.set(0.25, 0.45, 0.1); camera.add(eye);

      /* visible beam of light */
      const from = V(0, 5, -4), to = V(0, -1.2, TZ - 0.2), len = from.distanceTo(to);
      beam = new T.Mesh(new T.ConeGeometry(1.7, len, 48, 1, true), new T.ShaderMaterial({
        transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
        uniforms: { k: { value: 1 } },
        vertexShader: "varying float h;varying vec3 n,v;void main(){h=uv.y;n=normalMatrix*normal;vec4 p=modelViewMatrix*vec4(position,1.);v=-p.xyz;gl_Position=projectionMatrix*p;}",
        fragmentShader: "uniform float k;varying float h;varying vec3 n,v;void main(){float e=pow(abs(dot(normalize(n),normalize(v))),2.);gl_FragColor=vec4(1.,.92,.75,.09*e*h*k);}"
      }));
      beam.position.copy(from).add(to).multiplyScalar(0.5);
      beam.quaternion.setFromUnitVectors(V(0, 1, 0), from.clone().sub(to).normalize());
      scene.add(beam);

      /* warm burst that lights the pieces after impact */
      burst = new T.PointLight(0xffd9a8, 0, 9, 0); burst.position.set(0, 0.6, TZ + 2.5); scene.add(burst);

      buildTarget();
      buildBow();
      camera.add(bow);
      arrow = buildArrow(); camera.add(arrow);

      dot = new T.Mesh(new T.RingGeometry(0.045, 0.07, 24),
        new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false }));
      dot.renderOrder = 5; dot.visible = false; scene.add(dot);
    },

    resize(w, h) {
      w_ = w; h_ = h;
      bow.position.set(w < h ? -0.15 : -0.22, -0.13, w / h < 0.6 ? -1.24 : -1.12);
      bow.rotation.set(0, 0, -0.2);
    },

    down(e) {
      if (state === "idle") return nockArrow();
      if (state === "ready") { start = { x: e.clientX, y: e.clientY }; beginDraw(); }
    },
    move(e) {
      if (state !== "drawing" || !start) return;
      const full = Math.min(innerHeight * 0.26, 220);
      const dx = (e.clientX - start.x) / full, dy = (e.clientY - start.y) / full;
      pull = Math.max(0, Math.min(dy, 1));
      aim.x = dx * 1.6; aim.y = -(dy - 1) * 1.1;
    },
    up: release,
    cancel() { stopSfx("pull"); if (state === "drawing") { state = "ready"; pull = 0; start = null; } },
    exit() { Object.keys(sfx).forEach(stopSfx); },

    keydown(e) {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault(); if (e.repeat) return;
        if (state === "idle") nockArrow();
        else if (state === "ready") { keyDraw = true; aim = { x: 0.5, y: 0.35 }; beginDraw(); }
      }
      const step = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key];
      if (step && state === "drawing") { aim.x += step[0]; aim.y += step[1]; }
    },
    keyup(e) { if (keyDraw && (e.key === " " || e.key === "Enter")) { keyDraw = false; release(); } },

    update(dt, t) {
      clock += dt;
      if (keyDraw) pull = Math.min(pull + dt * 1.4, 1);
      if (state !== "flying" && state !== "hit") draw += (pull - draw) * Math.min(dt * 16, 1);

      if (state === "nocking") {           // arrow swings up from the quiver onto the string
        const k = Math.min(clock / 0.6, 1), e = 1 - (1 - k) ** 3;
        arrow.position.copy(bow.localToWorld(V(0, 0.012, 0.165)));
        arrow.position.x += (1 - e) * 0.55; arrow.position.y -= (1 - e) * 0.6;
        arrow.rotation.set(0, 0, (1 - e) * 2);
        if (k === 1) { state = "ready"; bow.attach(arrow); say("Grab the string and pull down"); }
      } else if (state === "idle") {
        if (arrow.parent !== rig) rig.add(arrow);
        const ax = w_ < h_ ? Math.min(0.19, 0.4 * (w_ / h_)) : 0.52;
        arrow.position.set(ax, -0.5, -0.95); arrow.rotation.set(1.3, 0, -0.18);
      }
      if ((state === "ready" || state === "drawing") && arrow.parent !== bow) bow.add(arrow);

      const sway = App.reduced ? 0 : 1;
      camera.rotation.set(0, 0, 0);
      bow.position.y = -0.13 + Math.sin(t * 1.7) * 0.004 * sway - (state === "hit" ? Math.min(clock * 1.6, 1.5) : 0);
      bow.rotation.y = state === "drawing" ? -aim.x * 0.025 : 0;
      bow.rotation.x = state === "drawing" ? aim.y * 0.025 : 0;
      poseBow();
      powerBar.style.width = (state === "drawing" ? pull * 100 : 0) + "%";

      dot.visible = state === "drawing" && pull > 0.2;
      if (dot.visible) {
        const x = aim.x + Math.sin(t * 2.3) * 0.035 * sway, y = aim.y + Math.sin(t * 3.1) * 0.035 * sway;
        dot.position.set(x, y, TZ + 0.12);
      }

      if (state === "flying") {
        const k = Math.min(clock / 0.38, 1);
        const tip = flightTo, dir = tip.clone().sub(flightFrom).normalize();
        const end = tip.clone().addScaledVector(dir, -0.93);
        arrow.position.lerpVectors(flightFrom, end, k);
        arrow.position.y += Math.sin(k * Math.PI) * 0.14;
        arrow.quaternion.setFromUnitVectors(V(0, 0, -1), dir);
        if (k === 1) {
          if (Math.hypot(tip.x, tip.y) <= R) hit();
          else { state = "missed"; clock = 0; flightFrom = arrow.position.clone(); flightTo = dir; }
        }
      } else if (state === "missed") {
        arrow.position.addScaledVector(flightTo, dt * 22);
        if (clock > 0.5) reload();
      }

      if (state === "hit") {
        const slow = clock < 0.2 ? 0 : dt * 0.85;    // a short freeze on impact
        const go = Math.max(0, Math.min((clock - 0.95) / 2.6, 1));
        const ease = go < 0.5 ? 4 * go ** 3 : 1 - (-2 * go + 2) ** 3 / 2;
        shards.forEach(m => {
          if (m === hero && clock > 0.95) return;
          const u = m.userData;
          u.vel.y -= 2.4 * slow; u.vel.multiplyScalar(1 - 0.5 * slow);
          m.position.addScaledVector(u.vel, slow);
          m.rotation.x += u.spin.x * slow; m.rotation.y += u.spin.y * slow; m.rotation.z += u.spin.z * slow;
        });
        arrow.position.y -= slow * slow * 60; arrow.rotation.x += slow * 2;
        if (go > 0) {
          if (!hero.userData.from) { hero.userData.from = { p: hero.position.clone(), q: hero.quaternion.clone() }; playSfx("fly"); }
          const f = hero.userData.from;
          hero.position.lerpVectors(f.p, V(0, 0, -1.75), ease);
          const spin = new T.Quaternion().setFromEuler(new T.Euler(0, (1 - ease) * Math.PI * 2 + Math.sin(ease * Math.PI) * 0.25, (1 - ease) * 0.45));
          hero.quaternion.slerpQuaternions(f.q, spin, Math.min(ease * 2.2, 1));
          hero.scale.setScalar(1 + ease * ease * 10);
          hero.userData.selfMix.value = T.MathUtils.smoothstep(ease, 0.05, 0.45);
          pinkMix.value = T.MathUtils.smoothstep(ease, 0.52, 0.96);
          beam.userData.fade = 1 - ease; burst.intensity = 2.6 - ease * 1.4;
        }
        if (go >= 0.86 && !this.leaving) { this.leaving = true; App.go(2); }
      }

      beam.userData.flash = Math.max(0, (beam.userData.flash || 0) - dt * 2);
      beam.material.uniforms.k.value = (1 + beam.userData.flash * 2.5) * (beam.userData.fade ?? 1);
    }
  };
})();
