/* Scene 3: full 3D Christmas tree, swaying grass, snow, photos. */
(() => {
  "use strict";
  const PHOTO_CAPTIONS = ["A moment I keep", "How cute", "Somewhere warm", "Little fun",
    "Your goofy side", "Quiet joy", "Golden hour", "Home"];

  const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z), $ = id => document.getElementById(id);
  const H0 = 0.55, H1 = 6.0, BASE_R = 2.9;           // tree bottom, top, widest radius
  const radiusAt = y => 0.12 + (BASE_R - 0.12) * Math.pow(Math.max(0, (H1 - y) / (H1 - H0)), 0.92);
  const rand = (a, b) => a + Math.random() * (b - a);
  const small = Math.min(innerWidth, innerHeight) < 700;

  let scene, camera, star, snow, snowMat, lightGroups = [], holders = [], ready = false, glowTex = null, bannerTimer = null;
  const wind = { value: 0 }, _dir = new T.Vector3(), _proj = new T.Vector3();
  let yaw = 0, pitch = 0, vYaw = 0, drag = null, dist = 11;

  function glowTexture() {
    if (glowTex) return glowTex;
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "#fff"); g.addColorStop(0.25, "#ffffffcc"); g.addColorStop(1, "#fff0");
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return (glowTex = new T.CanvasTexture(c));
  }

  /* a fir sprig: one twig covered in needles, pointing along +z */
  function sprigGeometry() {
    const pos = [];
    const tri = (...p) => p.forEach(v => pos.push(...v));
    for (let i = 0; i < 14; i++) {
      const z = i / 14 * 0.54;
      [-1, 1].forEach(s => {
        const len = 0.24 * (1 - i / 28), y = (i % 3 - 1) * 0.05;
        tri([0, 0, z], [s * len, y, z + 0.13], [0, 0.015, z + 0.065]);
      });
      tri([0, 0, z], [(i % 2 - 0.5) * 0.055, 0.11, z + 0.1], [0.02, 0, z + 0.045]);
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  }

  /* how far back to stand so the whole tree fits this screen */
  function distanceFor(w, h) {
    const tanV = Math.tan(T.MathUtils.degToRad(26));
    return Math.max(4.3 / tanV, 3.4 / (tanV * w / h)) + 1.2;
  }

  function buildTree() {
    const trunk = new T.Mesh(new T.CylinderGeometry(0.28, 0.4, 1.3, 14),
      new T.MeshLambertMaterial({ color: 0x5a3820 }));
    trunk.position.y = 0.55; scene.add(trunk);

    const core = new T.MeshLambertMaterial({ color: 0x164a30 });
    for (let i = 0; i < 8; i++) {          // inner cones so nothing shows through
      const y = H0 + 0.2 + i * 0.66, r = radiusAt(y) * 0.74;
      const cone = new T.Mesh(new T.ConeGeometry(r, 1.25, 18, 1, true), core);
      cone.position.y = y + 0.45; scene.add(cone);
    }

    const list = [], dummy = new T.Object3D();
    const TIERS = 14;
    for (let i = 0; i < TIERS; i++) {
      const y = H0 + i / TIERS * (H1 - H0 - 0.15), r = radiusAt(y);
      const count = Math.round(8 + r * 12);
      for (let k = 0; k < count; k++) {
        const a = k / count * Math.PI * 2 + i * 0.7 + rand(-0.1, 0.1), reach = r * rand(0.92, 1.08);
        for (let d = reach - 0.5; d > reach * 0.38; d -= 0.42) {
          const out = d / reach;
          list.push({ a, d: Math.max(d, 0), y: y + (1 - out) * 0.55 + rand(-0.09, 0.09), tilt: rand(-0.05, 0.4), out });
        }
      }
    }
    for (let i = 0; i < 28; i++) list.push({ a: i * 2.4, d: 0, y: H1 - 0.75 + i * 0.018, tilt: -rand(0.7, 1.3), out: 1 });

    const mesh = new T.InstancedMesh(sprigGeometry(),
      new T.MeshLambertMaterial({ side: T.DoubleSide, emissive: 0x0a2416 }), list.length);
    const col = new T.Color();
    list.forEach((s, i) => {
      dummy.position.set(Math.sin(s.a) * s.d, s.y, Math.cos(s.a) * s.d);
      dummy.rotation.set(s.tilt, s.a, rand(-0.5, 0.5), "YXZ");
      dummy.scale.setScalar(rand(1.05, 1.4));
      dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      col.setHSL(rand(0.36, 0.41), rand(0.42, 0.56), 0.17 + s.out * s.out * rand(0.1, 0.22));
      mesh.setColorAt(i, col);
    });
    scene.add(mesh);
  }

  function buildStar(glow) {
    const g = new T.Group(), pos = [], pts = [];
    const OUTER = 0.52, INNER = 0.22, DEPTH = 0.17;
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? INNER : OUTER;
      pts.push([Math.cos(a) * r, Math.sin(a) * r, 0]);
    }
    const tri = (a, b, c) => pos.push(...a, ...b, ...c);
    const front = [0, 0, DEPTH], back = [0, 0, -DEPTH];
    for (let i = 0; i < 10; i++) {
      const a = pts[i], b = pts[(i + 1) % 10];
      tri(front, a, b); tri(back, b, a);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();

    const mat = new T.MeshStandardMaterial({
      color: 0xffe994, emissive: 0xffc63b, emissiveIntensity: 1.45, roughness: 0.22, metalness: 0.35
    });
    g.add(new T.Mesh(geo, mat));

    const light = new T.PointLight(0xffe18a, 2.8, 12, 1.1);
    g.add(light);

    const halo = new T.Sprite(new T.SpriteMaterial({
      map: glow, color: 0xffe07d, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.72
    }));
    halo.scale.setScalar(2.8);
    g.add(halo);

    const flare = new T.Sprite(new T.SpriteMaterial({
      map: glow, color: 0xffffff, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.65
    }));
    flare.scale.setScalar(1.2);
    g.add(flare);

    g.userData = { light, halo, flare, mat };
    return g;
  }

  function decorate() {
    const glow = glowTexture(), dummy = new T.Object3D(), col = new T.Color();
    const colors = [0xff7fb0, 0xffd166, 0xffffff, 0xd9485f, 0x9fd8ff];
    const BALLS = 80;
    const balls = new T.InstancedMesh(new T.SphereGeometry(0.11, 14, 10),
      new T.MeshStandardMaterial({ roughness: 0.22, metalness: 0.5, emissive: 0x332222, emissiveIntensity: 0.28 }), BALLS);
    for (let i = 0; i < BALLS; i++) {
      const y = H0 + 0.15 + ((i + 0.5) / BALLS) ** 1.25 * (H1 - H0 - 0.8), a = i * 2.39996;
      const r = radiusAt(y) * 1.01;
      dummy.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
      dummy.updateMatrix(); balls.setMatrixAt(i, dummy.matrix);
      balls.setColorAt(i, col.setHex(colors[i % 5]));
    }
    scene.add(balls);

    const turns = 8, N = 220;
    const bulbs = new T.InstancedMesh(new T.SphereGeometry(0.03, 6, 5),
      new T.MeshBasicMaterial({ color: 0xfff3cf }), N);
    const posA = [], colA = [], posB = [], colB = [];
    for (let i = 0; i < N; i++) {          // spiral string of lights (instanced)
      const k = i / N, y = H0 + 0.1 + k * (H1 - H0 - 0.55), a = k * turns * Math.PI * 2;
      const r = radiusAt(y) * 1.05 + 0.02, px = Math.sin(a) * r, py = y + Math.sin(a * 5) * 0.06, pz = Math.cos(a) * r;
      dummy.position.set(px, py, pz); dummy.updateMatrix(); bulbs.setMatrixAt(i, dummy.matrix);
      col.setHex(i % 4 ? 0xffc86b : 0xff9cc8);
      if (i % 2) { posA.push(px, py, pz); colA.push(col.r, col.g, col.b); }
      else { posB.push(px, py, pz); colB.push(col.r, col.g, col.b); }
    }
    scene.add(bulbs);
    lightGroups = [[posA, colA], [posB, colB]].map(([p, c]) => {
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
      g.setAttribute("color", new T.Float32BufferAttribute(c, 3));
      const m = new T.PointsMaterial({ map: glow, size: 0.34, vertexColors: true, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 });
      const pts = new T.Points(g, m);
      scene.add(pts);
      return m;
    });

    star = buildStar(glow);
    star.position.set(0, H1 + 0.36, 0);
    scene.add(star);

    const unitBox = new T.BoxGeometry(1, 1, 1);
    const ribbonMat = new T.MeshLambertMaterial({ color: 0xc23a62 });
    const boxMats = new Map();
    const matFor = c => { if (!boxMats.has(c)) boxMats.set(c, new T.MeshLambertMaterial({ color: c })); return boxMats.get(c); };
    [[-1.7, 2.3, 0xe96f9f], [1.9, 1.9, 0xffd166], [0.5, 3.0, 0xfff0f6], [-2.7, 1.2, 0x9fd8ff],
     [2.4, -1.5, 0xe96f9f], [-1.8, -2.1, 0xffd166], [0.4, -2.8, 0x9fd8ff], [2.8, 0.2, 0xfff0f6]].forEach(([x, z, c], i) => {
      const s = 0.45 + (i % 2) * 0.18, gift = new T.Group();
      const box = (sx, sy, sz, m) => { const b = new T.Mesh(unitBox, m); b.scale.set(sx, sy, sz); return b; };
      gift.add(box(s, s, s, matFor(c)), box(s * 0.16, s * 1.02, s * 1.02, ribbonMat), box(s * 1.02, s * 1.02, s * 0.16, ribbonMat));
      gift.position.set(x, s / 2, z); gift.rotation.y = i; scene.add(gift);
    });
  }

  /* short grass: blades bending in the wind (in the vertex shader) */
  function buildGrass() {
    const ground = new T.Mesh(new T.CircleGeometry(34, 40), new T.MeshLambertMaterial({ color: 0x2c5a34 }));
    ground.rotation.x = -Math.PI / 2; scene.add(ground);

    const blade = new T.PlaneGeometry(0.06, 0.26, 1, 2);
    blade.translate(0, 0.13, 0);
    const p = blade.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = p.getY(i) / 0.26;
      p.setX(i, p.getX(i) * (1 - k * 0.95)); p.setZ(i, k * k * 0.06);
    }
    const mat = new T.MeshLambertMaterial({ side: T.DoubleSide, emissive: 0x0d2a14 });
    mat.onBeforeCompile = s => {
      s.uniforms.uTime = wind;
      s.vertexShader = "uniform float uTime;\n" + s.vertexShader.replace("#include <begin_vertex>", `
        #include <begin_vertex>
        vec2 at = vec2(instanceMatrix[3].x, instanceMatrix[3].z);
        float bend = pow(position.y / 0.26, 2.0);
        float gust = sin(uTime*1.7 + at.x*0.8 + at.y*0.6) + 0.5*sin(uTime*3.3 + at.x*2.1 - at.y*1.4);
        transformed.x += gust * 0.065 * bend;
        transformed.z += gust * 0.04 * bend;`);
    };
    const orbit = distanceFor(innerWidth, innerHeight);
    const N = small ? 12000 : 22000, mesh = new T.InstancedMesh(blade, mat, N);
    const d = new T.Object3D(), c = new T.Color();
    for (let i = 0; i < N; i++) {
      /* most blades go under the viewer's path so it stays lush when you look down */
      const near = i % 5 < 3;
      const r = near ? rand(orbit - 6, orbit + 1.5) : Math.sqrt(Math.random()) * (orbit + 3);
      const a = Math.random() * Math.PI * 2;
      d.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
      d.rotation.set(rand(-0.2, 0.2), rand(0, 6.3), rand(-0.2, 0.2));
      d.scale.set(1, rand(0.65, 1.35), 1);
      d.updateMatrix(); mesh.setMatrixAt(i, d.matrix);
      mesh.setColorAt(i, c.setHSL(rand(0.27, 0.37), rand(0.4, 0.6), rand(0.25, 0.46)));
    }
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  function buildSnow() {
    const N = small ? 900 : 1600, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) pos.set([rand(-14, 14), rand(0, 12), rand(-14, 14)], i * 3);
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(pos, 3));
    snowMat = new T.PointsMaterial({ map: glowTexture(), size: 0.13, transparent: true, depthWrite: false, opacity: 0 });
    snow = new T.Points(g, snowMat); snow.frustumCulled = false; scene.add(snow);
  }

  /* photos hang on the tree as HTML buttons, so they also work when opened from disk */
  function buildHolders() {
    const layout = [[1.45, -0.35], [2.0, 0.75], [2.6, -1.35], [3.1, 0.15], [3.6, 1.65], [2.3, -2.35], [4.3, -0.7], [1.6, 2.75]];
    const loads = layout.map(([y, a], i) => {
      const el = document.createElement("button");
      el.type = "button"; el.className = "holder"; el.textContent = "✿";
      el.setAttribute("aria-label", `Photo ${i + 1}: ${PHOTO_CAPTIONS[i]}`);
      el.addEventListener("click", () => openPhoto(i));
      $("holders").appendChild(el);
      const r = radiusAt(y) * 1.12;
      const h = { el, pos: V(Math.sin(a) * r, y, Math.cos(a) * r), normal: V(Math.sin(a), 0, Math.cos(a)), src: null };
      holders.push(h);
      return new Promise(done => {
        const img = new Image(), src = encodeURI(`assets/images/image ${i + 1}.jpg`);
        img.decoding = "async";
        img.onload = () => { h.src = src; el.textContent = ""; el.style.backgroundImage = `url("${src}")`; done(); };
        img.onerror = done;
        img.src = src;
      });
    });
    return Promise.all(loads);
  }

  /* — photo viewer — */
  const overlay = $("photoOverlay");
  let opener = null;
  function openPhoto(i) {
    const h = holders[i];
    opener = h.el;
    $("photoCaption").textContent = PHOTO_CAPTIONS[i];
    $("photoImg").hidden = !h.src; $("photoFallback").hidden = !!h.src;
    if (h.src) { $("photoImg").src = h.src; $("photoImg").alt = PHOTO_CAPTIONS[i]; }
    overlay.querySelector("small").textContent = `add assets/images/image ${i + 1}.jpg`;
    overlay.inert = false; overlay.classList.add("open"); $("photoClose").focus();
  }
  function closePhoto() { overlay.classList.remove("open"); overlay.inert = true; opener && opener.focus(); }
  $("photoClose").addEventListener("click", closePhoto);
  overlay.addEventListener("click", e => e.target === overlay && closePhoto());
  addEventListener("keydown", e => e.key === "Escape" && overlay.classList.contains("open") && closePhoto());

  /* — song (Scene 3 separate Christmas audio: Mistletoe) — */
  const xmasAudio = $("xmasAudio"), btn = $("musicBtn"), seek = $("musicSeek");
  let xmasPaused = false, unlockXmas = null;
  const syncMusic = () => {
    if (xmasAudio.duration) seek.disabled = false;
    btn.textContent = xmasAudio.paused ? "▶" : "❚❚";
    btn.setAttribute("aria-label", xmasAudio.paused ? "Play song" : "Pause song");
  };
  const noSong = () => { btn.disabled = true; $("musicTitle").textContent = "Song unavailable"; $("musicArtist").textContent = "add assets/sounds/MISTLETOE.mp3"; };
  const startXmasSong = () => {
    if (xmasPaused || document.body.dataset.scene !== "3") return;
    xmasAudio.play().then(syncMusic).catch(() => {
      if (unlockXmas) return;
      unlockXmas = () => {
        unlockXmas = null;
        if (!xmasPaused && document.body.dataset.scene === "3") xmasAudio.play().then(syncMusic).catch(() => {});
      };
      addEventListener("pointerdown", unlockXmas, { once: true });
      addEventListener("keydown", unlockXmas, { once: true });
    });
  };
  xmasAudio.addEventListener("error", noSong);
  if (xmasAudio.error || xmasAudio.networkState === 3) noSong();
  if (xmasAudio.readyState >= 1) seek.disabled = false;
  xmasAudio.addEventListener("loadedmetadata", () => { seek.disabled = false; });
  xmasAudio.addEventListener("timeupdate", () => { if (xmasAudio.duration && document.activeElement !== seek) seek.value = xmasAudio.currentTime / xmasAudio.duration * 100; });
  xmasAudio.addEventListener("play", syncMusic);
  xmasAudio.addEventListener("pause", syncMusic);
  btn.addEventListener("click", () => {
    if (xmasAudio.paused) { xmasPaused = false; xmasAudio.play().catch(noSong); }
    else { xmasPaused = true; xmasAudio.pause(); }
  });
  seek.addEventListener("input", () => { if (xmasAudio.duration) xmasAudio.currentTime = seek.value / 100 * xmasAudio.duration; });

  const clampView = () => {
    pitch = T.MathUtils.clamp(pitch, -1.0, 0.45);
  };

  const banner = $("xmasBanner"), bannerText = banner.querySelector(".xmas-text");
  if (bannerText) {
    const chars = [...bannerText.textContent.trim()];
    bannerText.textContent = "";
    chars.forEach((ch, i) => {
      const s = document.createElement("span");
      s.style.setProperty("--i", i);
      if (ch === " ") s.className = "sp";
      else s.textContent = ch;
      bannerText.appendChild(s);
    });
  }
  banner.addEventListener("animationend", e => { if (e.target === banner) banner.classList.remove("fly"); });
  const scheduleBanner = () => {
    clearTimeout(bannerTimer);
    banner.classList.remove("fly");
    bannerTimer = setTimeout(() => {
      if (document.body.dataset.scene === "3") {
        void banner.offsetWidth;
        banner.classList.add("fly");
      }
    }, 3000);
  };

  App.scenes[3] = {
    build() {
      Object.defineProperties(this, { scene: { get: () => scene }, camera: { get: () => camera } });
      scene = new T.Scene();
      scene.fog = new T.Fog(0x8a4a74, 16, 34);
      camera = new T.PerspectiveCamera(52, 1, 0.1, 80);
      scene.add(new T.HemisphereLight(0xd9cfff, 0x3a4a2a, 1.5));
      const moon = new T.DirectionalLight(0xffe6ee, 1.7); moon.position.set(4, 9, 8); scene.add(moon);
      const rim = new T.DirectionalLight(0xf3d4ff, 0.9); rim.position.set(-4, 7, -8); scene.add(rim);
      const warm = new T.PointLight(0xffb45e, 1.6, 9, 0); warm.position.set(0, 1.2, 3.4); scene.add(warm);
      const warmBack = new T.PointLight(0xffb45e, 1.4, 9, 0); warmBack.position.set(0, 1.2, -3.4); scene.add(warmBack);

      buildTree(); decorate(); buildGrass(); buildSnow();
      /* snow and Mistletoe start fast once scene + assets are ready */
      const waitMax = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);
      const audioReady = xmasAudio.readyState >= 2 || xmasAudio.error ? Promise.resolve() : new Promise(done => {
        xmasAudio.addEventListener("canplay", done, { once: true });
        xmasAudio.addEventListener("error", done, { once: true });
      });
      Promise.all([waitMax(buildHolders(), 600), waitMax(document.fonts.ready, 400), waitMax(audioReady, 600)]).then(() => {
        App.renderer.compile(scene, camera);
        requestAnimationFrame(() => {
          ready = true;
          $("loading").classList.add("gone");
          startXmasSong();
          scheduleBanner();
        });
      });
    },
    enter() {
      syncMusic();
      if (ready && xmasAudio.paused) startXmasSong();
      if (ready) scheduleBanner();
    },
    exit() {
      clearTimeout(bannerTimer);
      banner.classList.remove("fly");
      xmasAudio.pause();
      if (unlockXmas) {
        removeEventListener("pointerdown", unlockXmas);
        removeEventListener("keydown", unlockXmas);
        unlockXmas = null;
      }
    },
    resize(w, h) {
      dist = distanceFor(w, h);
      scene.fog.near = dist + 4; scene.fog.far = dist + 24;
    },

    down(e) { drag = { x: e.clientX, y: e.clientY, t: performance.now() }; vYaw = 0; },
    move(e) {
      if (!drag) return;
      const now = performance.now(), dx = (e.clientX - drag.x) / innerWidth * -3.2, dy = (e.clientY - drag.y) / innerHeight * 2.2;
      yaw += dx; pitch += dy; clampView();
      vYaw = dx / Math.max(now - drag.t, 8) * 1000;
      drag = { x: e.clientX, y: e.clientY, t: now };
      $("lookHint").classList.add("gone");
    },
    up() { if (drag && performance.now() - drag.t > 100) vYaw = 0; drag = null; },
    cancel() { drag = null; },
    keydown(e) {
      if (overlay.classList.contains("open") || e.target.tagName === "INPUT") return;
      const m = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key];
      if (m) { e.preventDefault(); yaw += m[0]; pitch += m[1]; clampView(); }
    },

    update(dt, t) {
      if (!drag && !App.reduced) { yaw += vYaw * dt; vYaw *= Math.pow(0.04, dt); clampView(); }
      const eyeY = 3.4;
      camera.position.set(Math.sin(yaw) * dist, eyeY, Math.cos(yaw) * dist);
      const base = Math.atan2(3.2 - eyeY, dist), a = base + pitch;
      camera.lookAt(camera.position.x - Math.sin(yaw) * Math.cos(a), eyeY + Math.sin(a), camera.position.z - Math.cos(yaw) * Math.cos(a));
      camera.updateMatrixWorld();

      if (!App.reduced) {
        wind.value = t;
        star.rotation.y = t * 0.45;
      }
      const pulse = App.reduced ? 0.85 : 0.72 + 0.28 * Math.sin(t * 2.1);
      star.userData.light.intensity = 2.1 + pulse * 0.9;
      star.userData.halo.material.opacity = 0.5 + pulse * 0.3;
      star.userData.flare.material.opacity = 0.45 + pulse * 0.3;
      star.userData.mat.emissiveIntensity = 1.25 + pulse * 0.35;
      lightGroups.forEach((m, i) => { m.opacity = App.reduced ? 0.85 : 0.65 + 0.35 * Math.sin(t * 2.2 + i * Math.PI); });

      if (ready) {
        snowMat.opacity = Math.min(snowMat.opacity + dt * 0.6, 0.95);
        const p = snow.geometry.attributes.position, speed = App.reduced ? 0.25 : 1;
        for (let i = 0; i < p.count; i++) {
          let y = p.getY(i) - dt * speed * (0.55 + (i % 7) * 0.09);
          if (y < 0) y += 12;
          p.setY(i, y);
          p.setX(i, p.getX(i) + Math.sin(t * 0.8 + i) * dt * speed * 0.18);
        }
        p.needsUpdate = true;
      }

      holders.forEach(h => {
        _dir.copy(camera.position).sub(h.pos).setY(0).normalize();
        const facing = h.normal.dot(_dir);
        _proj.copy(h.pos).project(camera);
        const on = facing > 0.3 && _proj.z < 1;
        const s = T.MathUtils.clamp(dist / camera.position.distanceTo(h.pos), 0.72, 1.25) * (Math.min(innerWidth, innerHeight) < 500 ? 0.85 : 1);
        h.el.style.transform = `translate(${(_proj.x + 1) / 2 * innerWidth}px,${(1 - _proj.y) / 2 * innerHeight}px) scale(${s})`;
        h.el.style.opacity = on ? 1 : 0;
        h.el.style.visibility = on ? "visible" : "hidden";
      });
    }
  };
})();
