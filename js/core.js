/* Shared renderer, scene switching and the 3D sunflower. */
const App = (() => {
  "use strict";
  const canvas = document.getElementById("gl");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  const maxDpr = () => Math.min(window.innerWidth, window.innerHeight) < 700 ? 1.5 : 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, maxDpr()));

  const scenes = {};
  let current = null, last = 0, songIndex = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const audio = document.getElementById("audio");
  const songs = [
    { title: "With A Smile", artist: "Eraserheads", src: "assets/sounds/Eraserheads - With A Smile (Lyrics).mp3" },
    { title: "ILYSB", artist: "LANY", src: "assets/sounds/LANY - ILYSB (Official Lyric Video).mp3" },
    { title: "Prettiest Thing I've Ever Seen", artist: "LANY", src: "assets/sounds/LANY - Prettiest Thing I've Ever Seen (Official Lyric Video).mp3" }
  ];

  function selectSong(index, autoPlay = false) {
    songIndex = ((index % songs.length) + songs.length) % songs.length;
    const song = songs[songIndex];
    const targetSrc = encodeURI(song.src);
    if (!audio.getAttribute("src") || audio.getAttribute("src") !== targetSrc) {
      audio.src = targetSrc;
      audio.load();
    }
    dispatchEvent(new CustomEvent("app:song", { detail: { index: songIndex, song } }));
    if (autoPlay) return audio.play().catch(() => {});
    return Promise.resolve();
  }

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, maxDpr()));
    renderer.setSize(w, h, false);
    if (current) {
      current.camera.aspect = w / h;
      current.camera.updateProjectionMatrix();
      current.resize && current.resize(w, h);
    }
  }

  function show(n) {
    current && current.exit && current.exit();
    document.body.dataset.scene = n;
    current = scenes[n];
    current.build && !current.built && (current.build(), current.built = true);
    resize();
    current.enter && current.enter();
  }

  /* cross-fade through a coloured veil */
  function go(n, color = "#ffd3e3") {
    const veil = document.getElementById("veil");
    veil.style.background = color;
    veil.classList.add("on");
    setTimeout(() => { show(n); setTimeout(() => veil.classList.remove("on"), 150); }, 720);
  }

  function loop(ms) {
    const t = ms / 1000, dt = Math.min(t - last || 0.016, 0.05);
    last = t;
    current.update(dt, t);
    renderer.render(current.scene, current.camera);
    requestAnimationFrame(loop);
  }

  /* pointer events are forwarded to whichever scene is active */
  canvas.addEventListener("pointerdown", e => {
    if (!e.isPrimary || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    current.down && current.down(e);
  });
  canvas.addEventListener("pointermove", e => e.isPrimary && current.move && current.move(e));
  canvas.addEventListener("pointerup", e => e.isPrimary && current.up && current.up(e));
  canvas.addEventListener("pointercancel", e => current.cancel && current.cancel(e));
  addEventListener("keydown", e => current.keydown && current.keydown(e));
  addEventListener("keyup", e => current.keyup && current.keyup(e));
  addEventListener("resize", resize);

  /* ── a real 3D sunflower (used in scene 2 and on top of the tree) ── */
  function petalGeometry(len, wid) {
    const g = new THREE.PlaneGeometry(1, 1, 6, 12);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) * 2, v = p.getY(i) + 0.5;
      const w = wid * Math.pow(Math.sin(Math.PI * (0.08 + 0.92 * v)), 0.75) * (1 - 0.35 * v * v);
      p.setXYZ(i, u * w / 2, v * len,
        Math.sin(v * Math.PI) * 0.16 * len - v * v * 0.14 * len + u * u * w * 0.28 - Math.cos(u * 9) * 0.008);
    }
    g.computeVertexNormals();
    return g;
  }

  function sunflower({ stem = true } = {}) {
    const root = new THREE.Group(), head = new THREE.Group();
    root.add(head);
    const petals = [];
    const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.65, side: THREE.DoubleSide,
      emissive: c, emissiveIntensity: 0.12 });
    [[22, 1.0, 0.34, 0xf7a81b, -0.06], [20, 0.86, 0.3, 0xffca2e, 0.02], [16, 0.62, 0.22, 0xffdb52, 0.08]]
      .forEach(([n, len, wid, col, z], layer) => {
        const geo = petalGeometry(len, wid), m = mat(col);
        for (let i = 0; i < n; i++) {
          const spin = new THREE.Group(), petal = new THREE.Mesh(geo, m);
          spin.rotation.z = (i + layer * 0.5) / n * Math.PI * 2;
          petal.position.set(0, 0.46, z);
          spin.add(petal); head.add(spin);
          petals.push({ petal, phase: i * 0.7 + layer });
        }
      });

    const disc = new THREE.Mesh(new THREE.SphereGeometry(0.55, 32, 16),
      new THREE.MeshStandardMaterial({ color: 0x4a2a12, roughness: 0.9 }));
    disc.scale.z = 0.38; disc.position.z = 0.06; head.add(disc);

    /* seeds on a golden-angle spiral, like a real flower head */
    const N = 260, seeds = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.036, 1),
      new THREE.MeshStandardMaterial({ roughness: 0.55 }), N);
    const d = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const r = 0.52 * Math.sqrt((i + 0.5) / N), a = i * 2.39996;
      d.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.06 + 0.21 * Math.sqrt(1 - (r / 0.55) ** 2));
      d.updateMatrix(); seeds.setMatrixAt(i, d.matrix);
      seeds.setColorAt(i, c.set(r > 0.4 ? 0xb8741f : r > 0.22 ? 0x6b3d18 : 0x3a2410));
    }
    head.add(seeds);

    if (stem) {
      const green = new THREE.MeshStandardMaterial({ color: 0x4f8a3c, roughness: 0.8, side: THREE.DoubleSide });
      const curve = new THREE.CatmullRomCurve3([[0, -0.05, -0.2], [0.02, -1.5, -0.34], [-0.1, -3.4, -0.25], [0.05, -6.2, -0.3], [-0.04, -9.2, -0.34]]
        .map(a => new THREE.Vector3(...a)));
      root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 52, 0.085, 10), green));
      const leaf = petalGeometry(1.25, 0.8);
      [[-1.9, 1.15], [-2.7, -1.2], [-3.6, 0.95], [-4.8, -1.05]].forEach(([y, rz]) => {
        const l = new THREE.Mesh(leaf, green);
        l.position.set(0, y, -0.25); l.rotation.set(-0.35, 0, rz); root.add(l);
      });
      const bract = petalGeometry(0.75, 0.22);
      for (let i = 0; i < 18; i++) {
        const b = new THREE.Mesh(bract, green), a = i / 18 * Math.PI * 2;
        b.position.set(-Math.sin(a) * 0.42, Math.cos(a) * 0.42, -0.14); b.rotation.z = a; head.add(b);
      }
    }

    root.userData.animate = (t, bloom = 1) => {
      const m = reduced ? 0 : 1;
      head.rotation.z = Math.sin(t * 0.5) * 0.05 * m;
      root.rotation.z = Math.sin(t * 0.8 + root.position.x) * 0.028 * m;
      petals.forEach(({ petal, phase }) => {
        petal.rotation.x = Math.sin(t * 1.6 + phase) * 0.07 * m + (1 - bloom) * 1.35;
      });
    };
    root.userData.head = head;
    return root;
  }

  function start() {
    selectSong(0, false);
    const n = +new URLSearchParams(location.search).get("scene") || 1;
    show(scenes[n] ? n : 1);
    requestAnimationFrame(loop);
  }

  return { renderer, canvas, scenes, show, go, start, sunflower, reduced, songs, audio, selectSong, getSongIndex: () => songIndex };
})();
