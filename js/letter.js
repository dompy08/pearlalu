/* Scene 2: pink room, 3D sunflowers and the letter. */
(() => {
  "use strict";
  const LETTER_TEXT = `Dear Pearl,

I'm so glad I met you. You came into my life when it was at its darkest, and somehow you gave it color. I don't think you know how much that means to me.

With you, I get to show my genuine side. I don't have to pretend or hold back, and I'm really happy I can be that version of myself around you.

We had a rough start, didn't we? But what we have is real. It didn't break. It only grew stronger, and I'm grateful we're still here.

You did well this exam week. I know it was stressful and tiring, but you made it through. And beyond the exams, there are all the struggles you've carried and the battles you've fought quietly. I am so proud of how far you've come.

I hope you like my simple gift. I made it so you'd have somewhere to breathe, somewhere you don't have to be strong all the time.

And whenever you're tired, here I am: a place where you can rest.

Always,
Dom`;
  const BUTTON_DELAY = 5000;

  const $ = id => document.getElementById(id);
  const env = $("envelope"), wrap = $("sheetWrap"), next = $("toXmas"), body = $("letterBody"), more = $("letterMore");
  const songDock = $("songDock"), songBtn = $("songBtn"), songMenu = $("songMenu");
  let scene, camera, flowers = [], petals, age = 0, busy = false, px = 0, py = 0, userPaused = false, unlockPlay = null;

  body.textContent = LETTER_TEXT;

  const syncScroll = () => {
    const canScroll = body.scrollHeight - body.clientHeight > 6;
    const atBottom = body.scrollTop + body.clientHeight >= body.scrollHeight - 8;
    more.hidden = !canScroll || atBottom;
  };
  body.addEventListener("scroll", syncScroll, { passive: true });
  more.addEventListener("click", () => body.scrollBy({ top: Math.max(120, body.clientHeight * 0.55), behavior: "smooth" }));
  addEventListener("resize", () => wrap.classList.contains("open") && syncScroll());

  /* ── song disks ("With A Smile" default, hidden until Play A Song is clicked) ── */
  const songRows = App.songs.map((s, i) => {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "disk-btn";
    item.tabIndex = -1;
    item.setAttribute("role", "menuitemradio");
    item.setAttribute("aria-label", `${s.title} — ${s.artist}`);
    item.title = `${s.title} — ${s.artist}`;
    const arcId = `songArc${i}`;
    item.innerHTML = `<span class="song-disc" aria-hidden="true"><i></i><svg viewBox="0 0 100 100"><defs><path id="${arcId}" d="M 50,50 m 0,34 a 34,34 0 1,1 0,-68 a 34,34 0 1,1 0,68"/></defs><text><textPath href="#${arcId}" startOffset="50%" text-anchor="middle"></textPath></text></svg></span>`;
    item.querySelector("textPath").textContent = s.title;
    item.addEventListener("click", () => {
      if (App.getSongIndex() === i) {
        if (App.audio.paused) { userPaused = false; App.audio.play().catch(() => {}); }
        else { userPaused = true; App.audio.pause(); }
      } else {
        userPaused = false;
        App.selectSong(i, true);
      }
      syncSongs();
    });
    songMenu.appendChild(item);
    return item;
  });

  function syncSongs() {
    const cur = App.getSongIndex(), playing = !App.audio.paused;
    songDock.classList.toggle("playing", playing);
    songRows.forEach((row, i) => {
      const active = i === cur;
      row.classList.toggle("active", active);
      row.classList.toggle("playing", active && playing);
      row.setAttribute("aria-checked", active ? "true" : "false");
    });
  }

  function setMenu(open) {
    songDock.classList.toggle("open", open);
    songMenu.setAttribute("aria-hidden", open ? "false" : "true");
    songBtn.setAttribute("aria-expanded", open ? "true" : "false");
    songRows.forEach(r => { r.tabIndex = open ? 0 : -1; });
  }

  songBtn.addEventListener("click", () => {
    const opening = !songDock.classList.contains("open");
    setMenu(opening);
    if (opening && App.audio.paused && !userPaused) App.audio.play().catch(() => {});
  });
  addEventListener("click", e => { if (songDock.classList.contains("open") && !songDock.contains(e.target)) setMenu(false); });
  addEventListener("keydown", e => { if (e.key === "Escape" && songDock.classList.contains("open")) { setMenu(false); songBtn.focus(); } });
  addEventListener("app:song", syncSongs);
  App.audio.addEventListener("play", syncSongs);
  App.audio.addEventListener("pause", syncSongs);

  function openLetter() {
    if (busy || wrap.classList.contains("open")) return;
    busy = true;
    env.classList.add("open");
    $("envHint").classList.add("gone");
    setTimeout(() => {
      body.scrollTop = 0;
      wrap.inert = false;
      wrap.classList.add("open");
      syncScroll();
      requestAnimationFrame(syncScroll);
      $("sheetClose").focus();
      busy = false;
    }, 950);
  }
  function closeLetter() {
    if (busy || !wrap.classList.contains("open")) return;
    busy = true;
    wrap.classList.remove("open"); wrap.inert = true;
    setTimeout(() => { env.classList.remove("open"); env.focus({ preventScroll: true }); }, 350);
    setTimeout(() => { busy = false; }, 1150);
  }
  env.addEventListener("click", openLetter);
  $("sheetClose").addEventListener("click", closeLetter);
  wrap.addEventListener("click", e => e.target === wrap && closeLetter());
  addEventListener("keydown", e => e.key === "Escape" && wrap.classList.contains("open") && closeLetter());
  next.addEventListener("click", () => {
    next.disabled = true;
    setMenu(false);
    App.audio.pause();
    App.audio.currentTime = 0;
    App.go(3, "#ffffff");
  });
  addEventListener("pointermove", e => { px = e.clientX / innerWidth - 0.5; py = e.clientY / innerHeight - 0.5; });

  App.scenes[2] = {
    build() {
      Object.defineProperties(this, { scene: { get: () => scene }, camera: { get: () => camera } });
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
      camera.position.z = 9;
      scene.add(new THREE.HemisphereLight(0xfff4f8, 0x9a5a70, 1.9));
      const sun = new THREE.DirectionalLight(0xfff0d0, 2); sun.position.set(2, 3, 5); scene.add(sun);
      flowers = [App.sunflower(), App.sunflower(), App.sunflower()];
      scene.add(...flowers);

      /* drifting petals */
      const geo = new THREE.CircleGeometry(0.07, 8); geo.scale(0.6, 1, 1);
      petals = new THREE.Group();
      for (let i = 0; i < 36; i++) {
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
          color: i % 3 ? 0xff9ec4 : 0xffd45a, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }));
        m.position.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 8, -0.3 - Math.random() * 1.1);
        m.userData.s = 0.25 + Math.random() * 0.35;
        petals.add(m);
      }
      scene.add(petals);
    },
    resize(w, h) {
      const tan = Math.tan(THREE.MathUtils.degToRad(20)), aspect = w / h, wide = aspect > 0.9;
      const groundSet = (f, nx, y, z, s, ry) => {
        const halfH = tan * (9 - z), halfW = halfH * aspect;
        const minScale = (y + halfH + 0.6) / 8.8;
        const scale = Math.max(s, minScale);
        f.position.set(nx * halfW, y, z);
        f.scale.setScalar(scale);
        f.rotation.y = ry;
      };
      if (wide) {
        const halfW0 = tan * 10.2 * aspect;
        const s = Math.min(1.05, Math.max(0.65, halfW0 / 5.2));
        groundSet(flowers[0], -0.68, 0.35, -1.2, s, 0.35);
        groundSet(flowers[1], 0.70, -0.85, -1.8, s * 0.82, -0.45);
        groundSet(flowers[2], -0.86, -1.95, -2.4, s * 0.66, 0.5);
      } else {
        const s = Math.max(0.46, Math.min(0.68, aspect * 0.95));
        groundSet(flowers[0], -0.66, -1.35, -1.2, s * 1.05, 0.3);
        groundSet(flowers[1], 0.70, -0.95, -1.8, s * 0.92, -0.4);
        groundSet(flowers[2], -0.30, -2.35, -2.4, s * 0.78, 0.22);
      }
    },
    enter() {
      age = 0; next.hidden = true; next.disabled = false; setMenu(false);
      setTimeout(() => { next.hidden = false; }, BUTTON_DELAY);
      syncSongs();
      const tryPlay = () => {
        if (userPaused) return;
        App.audio.play().then(syncSongs).catch(() => {
          if (unlockPlay) return;
          unlockPlay = () => {
            unlockPlay = null;
            if (!userPaused && document.body.dataset.scene === "2") App.audio.play().then(syncSongs).catch(() => {});
          };
          addEventListener("pointerdown", unlockPlay, { once: true });
          addEventListener("keydown", unlockPlay, { once: true });
        });
      };
      if (App.audio.paused) tryPlay();
    },
    exit() {
      setMenu(false);
      App.audio.pause();
      if (unlockPlay) {
        removeEventListener("pointerdown", unlockPlay);
        removeEventListener("keydown", unlockPlay);
        unlockPlay = null;
      }
    },
    update(dt, t) {
      age += dt;
      flowers.forEach((f, i) => {
        const b = Math.max(0, Math.min((age - i * 0.25) / 1.8, 1));
        f.userData.animate(t + i * 2, 1 - (1 - b) ** 3);
        f.userData.head.rotation.y = px * 0.55;
        f.userData.head.rotation.x = py * 0.35;
      });
      if (App.reduced) return;
      petals.children.forEach((m, i) => {
        m.position.y -= m.userData.s * dt;
        m.position.x += Math.sin(t + i) * dt * 0.2;
        m.rotation.x += dt * m.userData.s * 2; m.rotation.z += dt * 0.6;
        if (m.position.y < -4.5) m.position.y = 4.5;
      });
    }
  };
})();
