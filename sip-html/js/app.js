// SIP THEORY: everything that moves. Plain JavaScript + GSAP (loaded from a CDN in index.html).
(function () {
  "use strict";
  gsap.registerPlugin(Draggable, ScrollTrigger);

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const N = FLAVOURS.length;
  const pad = (n) => String(n).padStart(2, "0");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ------------------------------------------------------------------
  // State
  // ------------------------------------------------------------------
  const state = {
    active: 0,                         // flavour on screen
    heroItem: SIGNATURE[FLAVOURS[0].id], // drink shown in the hero
    heroSize: "M",
    playing: !reduced,
    introDone: false,
    lines: [],                         // the bag
  };
  const BAG_KEY = "sip-theory-bag-v1";
  try { state.lines = JSON.parse(localStorage.getItem(BAG_KEY) || "[]"); } catch (e) { state.lines = []; }
  const saveBag = () => { try { localStorage.setItem(BAG_KEY, JSON.stringify(state.lines)); } catch (e) {} };

  function unitPrice(c) {
    const item = itemById(c.itemId);
    let p = item.price + (SIZES.find((s) => s.id === c.size) || { delta: 0 }).delta;
    if (item.milk) p += (MILKS.find((m) => m.id === c.milk) || { delta: 0 }).delta;
    c.toppings.forEach((t) => { p += (TOPPINGS.find((x) => x.id === t) || { delta: 0 }).delta; });
    return Math.round(p * 100) / 100;
  }
  const defaultConfig = (itemId, size) => ({ itemId, size: size || "M", milk: "whole", ice: "Regular", sweet: "50%", toppings: [], qty: 1 });

  // ------------------------------------------------------------------
  // Intro
  // ------------------------------------------------------------------
  const intro = $("#intro");
  $(".intro-word").innerHTML = "SIP THEORY".split("").map((c) => '<span aria-hidden="true">' + (c === " " ? "&nbsp;" : c) + "</span>").join("");
  let introFinished = false;
  function finishIntro() {
    if (introFinished) return;
    introFinished = true;
    gsap.to(intro, { autoAlpha: 0, duration: 0.45, onComplete: () => { intro.remove(); onIntroDone(); } });
  }
  if (reduced) { intro.remove(); introFinished = true; setTimeout(onIntroDone, 0); }
  else {
    gsap.timeline({ onComplete: finishIntro })
      .from(".intro-mark", { scale: 0, rotation: -120, duration: 0.7, ease: "back.out(1.8)" })
      .from(".intro-word span", { yPercent: 110, duration: 0.6, stagger: 0.04, ease: "power4.out" }, "-=0.25")
      .from(".intro-tag", { opacity: 0, y: 10, duration: 0.4 }, "-=0.2")
      .to({}, { duration: 0.5 });
    $("#introSkip").addEventListener("click", finishIntro);
    window.addEventListener("keydown", function k(e) { if (["Escape", "Enter", " "].includes(e.key) && !introFinished) { finishIntro(); window.removeEventListener("keydown", k); } });
  }

  // ------------------------------------------------------------------
  // Hero: build six scenes
  // ------------------------------------------------------------------
  const hero = $("#flavours"), scenesEl = $("#scenes"), stage = $("#stage"), reveal = $("#reveal"), info = $("#info");
  const depthClass = { 1: "back", 2: "mid", 3: "front" };
  const wordSize = (w) => "min(" + Math.round(150 / w.length) + "vw, 26vw, 30svh)";

  scenesEl.innerHTML = FLAVOURS.map((f, i) =>
    '<div class="scene' + (i === 0 ? " on" : "") + '" data-scene="' + i + '">' +
      '<div class="word-box"><h2 class="word" data-word style="font-size:' + wordSize(f.word) + ';color:' + f.colors[2] + '">' + f.word + "</h2></div>" +
      PARTICLE_LAYOUT.map((p, k) =>
        '<div class="p ' + depthClass[p.depth] + (p.desktopOnly ? " desk" : "") + '" data-p data-depth="' + p.depth + '" style="left:' + p.x + "%;top:" + p.y + "%;width:calc(" + p.s + ' * clamp(54px, 7.5vw, 118px))">' +
          '<div data-par="' + ANIM.parallax[p.depth] + '"><div data-float style="transform:rotate(' + (p.r + i * 17) + 'deg)">' + ingSVG(f, f.ingredients[k % f.ingredients.length]) + "</div></div></div>"
      ).join("") +
      '<div class="cup-pos"><div class="cup" data-cup><div class="cup-par" data-par="10"><div class="cup-float" data-float-cup><div class="cup-shadow"></div>' + cupSVG(f, "", true) + "</div></div></div></div>" +
    "</div>"
  ).join("");

  // ambience: rising motes
  $("#motes").innerHTML = Array.from({ length: 18 }, (_, i) =>
    '<span class="mote" style="left:' + ((i * 37) % 100) + "%;width:" + (3 + (i % 4) * 2) + "px;height:" + (3 + (i % 4) * 2) + "px;animation-duration:" + (9 + (i % 6) * 2.5) + "s;animation-delay:" + -((i * 1.7) % 14) + 's"></span>').join("");
  // splash drops
  $("#splash").innerHTML = '<span class="ring"></span>' + Array.from({ length: 18 }, (_, i) => '<span data-drop style="width:' + (10 + (i % 4) * 6) + "px;height:" + (12 + (i % 4) * 7) + 'px"></span>').join("");
  // thumbnails and timeline segments
  $("#thumbs").innerHTML = FLAVOURS.map((f, i) => '<button class="thumb" data-goto="' + i + '" aria-label="Show ' + f.name + '">' + cupSVG(f, "") + "</button>").join("");
  $$(".segs").forEach((s) => { s.innerHTML = FLAVOURS.map((_, i) => '<span><i data-seg="' + i + '"></i></span>').join(""); });

  const scene = (i) => $('[data-scene="' + i + '"]', scenesEl);
  const parts = (el) => ({ cup: $("[data-cup]", el), word: $("[data-word]", el), ps: $$("[data-p]", el) });

  // ---------- hero text, colours and controls for the active flavour ----------
  function paintInfo() {
    const f = FLAVOURS[state.active], item = itemById(state.heroItem);
    hero.style.setProperty("--ink", f.ink);
    document.documentElement.style.setProperty("--accent", f.colors[2]);
    $("#kicker").textContent = f.name + " · " + f.notes.join(" · ");
    $("#heroName").textContent = item.name;
    $("#blurb").textContent = f.blurb;
    $("#sizes").innerHTML = SIZES.map((s) => '<button class="size" role="radio" aria-checked="' + (state.heroSize === s.id) + '" data-size="' + s.id + '" title="' + s.label + " · " + s.ml + ' ml">' + s.id + "</button>").join("") +
      '<span class="price">' + money(unitPrice(defaultConfig(item.id, state.heroSize))) + "</span>";
    $("#counter").textContent = pad(state.active + 1);
    $$("[data-count]").forEach((e) => { e.textContent = pad(state.active + 1) + " / " + pad(N); });
    $("#live").textContent = f.name + ", flavour " + (state.active + 1) + " of " + N;
    $$(".thumb").forEach((t, i) => { t.setAttribute("aria-current", i === state.active); t.style.background = i === state.active ? FLAVOURS[i].colors[1] : ""; });
    $("#quickBtn").setAttribute("aria-label", "Quick add " + item.name + " to bag");
  }
  function paintBars(index) { $$("[data-seg]").forEach((b) => gsap.set(b, { scaleX: Number(b.dataset.seg) < index ? 1 : 0 })); }
  function setActive(i) {
    state.active = i;
    if (itemById(state.heroItem).flavourId !== FLAVOURS[i].id) state.heroItem = SIGNATURE[FLAVOURS[i].id];
    paintInfo();
  }

  // ---------- splash, liquid crown ----------
  function splash(to) {
    if (reduced) return;
    const cols = FLAVOURS[to].colors;
    const drops = $$("[data-drop]");
    drops.forEach((d, i) => {
      const a = (i / drops.length) * Math.PI * 2 + Math.random() * 0.4, dist = 140 + Math.random() * 220;
      gsap.set(d, { x: 0, y: 0, scale: 0.4 + Math.random(), opacity: 1, background: cols[i % 3] });
      gsap.timeline().to(d, { x: Math.cos(a) * dist, y: Math.sin(a) * dist * 0.75 - 60, duration: 0.55, ease: "power2.out" })
        .to(d, { y: "+=160", opacity: 0, scale: 0.2, duration: 0.6, ease: "power2.in" });
    });
    gsap.fromTo(".splash .ring", { scale: 0.2, opacity: 0.8, borderColor: cols[2] }, { scale: 3.2, opacity: 0, duration: 0.9, ease: "power2.out" });
    const crown = $("#crown");
    $$("[data-c1]", crown).forEach((e) => e.setAttribute("fill", cols[1]));
    $$("[data-c2]", crown).forEach((e) => e.setAttribute("fill", cols[2]));
    gsap.timeline()
      .fromTo(crown, { scaleX: 0.4, scaleY: 0.1, opacity: 0.8, y: 0, transformOrigin: "50% 100%" }, { scaleX: 1, scaleY: 0.9, duration: 0.45, ease: "power3.out" })
      .to(crown, { scaleY: 0.6, opacity: 0, y: 30, duration: 0.55, ease: "power2.in" });
  }

  // ---------- the master transition: one timeline, never overlapping ----------
  let cur = 0, busy = false, queued = null, auto = null, onScreen = true;
  function go(dir, target) {
    const from = cur, to = target !== undefined ? target : (from + dir + N) % N;
    if (to === from) return;
    if (busy) { queued = to; return; }
    busy = true;
    if (auto) auto.kill();

    const out = scene(from), inn = scene(to), o = parts(out), n = parts(inn);
    const T = reduced ? 0.45 : ANIM.transition;
    const deep = FLAVOURS[to].colors[0], mid = FLAVOURS[to].colors[1];

    inn.classList.add("on");
    gsap.set(inn, { zIndex: 2 }); gsap.set(out, { zIndex: 1 });
    gsap.set(reveal, {
      background: "radial-gradient(120% 90% at 50% 45%, " + mid + " 0%, " + deep + " 68%)",
      clipPath: reduced ? "inset(0% 0% 0% 0%)" : dir > 0 ? "inset(0% 0% 0% 100%)" : "inset(0% 100% 0% 0%)",
      opacity: reduced ? 0 : 1, visibility: "visible",
    });

    const tl = gsap.timeline({
      defaults: { ease: "power3.inOut" },
      onComplete() {
        out.classList.remove("on");
        gsap.set([o.cup, o.word].concat(o.ps), { clearProps: "transform,opacity,filter" });
        gsap.set(n.cup, { filter: "none" });
        hero.style.setProperty("--bg-deep", deep); hero.style.setProperty("--bg-mid", mid);
        gsap.set(reveal, { visibility: "hidden" });
        cur = to; busy = false;
        startAuto();
        const q = queued; queued = null;
        if (q !== null && q !== to) go(q > to ? 1 : -1, q);
      },
    });

    if (reduced) {
      gsap.set([n.cup, n.word].concat(n.ps), { opacity: 0 });
      tl.to(reveal, { opacity: 1, duration: T, ease: "none" }, 0)
        .to([o.cup, o.word].concat(o.ps), { opacity: 0, duration: T * 0.5 }, 0)
        .to([n.cup, n.word].concat(n.ps), { opacity: 1, duration: T * 0.5 }, T * 0.5);
    } else {
      const W = window.innerWidth;
      gsap.set(n.cup, { x: dir * W * 0.7, rotation: dir * 14, scale: 0.82 });
      gsap.set(n.word, { xPercent: dir * 105 });
      // new ingredients start packed inside the incoming cup, then burst out to their places
      const cr = n.cup.parentElement.getBoundingClientRect();
      const ccx = cr.left + cr.width / 2, ccy = cr.top + cr.height * 0.55;
      n.ps.forEach((p, i) => {
        const r = p.getBoundingClientRect();
        gsap.set(p, { x: ccx - (r.left + r.width / 2), y: ccy - (r.top + r.height / 2), scale: 0.15, opacity: 0, rotation: (i % 2 ? 1 : -1) * (90 + i * 25) });
      });
      // camera punch-in, motion blur and splash: the "cut" between worlds
      tl.to(stage, { scale: 1.05, duration: T * 0.45, ease: "power2.in" }, 0).to(stage, { scale: 1, duration: T * 0.6, ease: "power3.out" }, T * 0.45);
      tl.to(o.cup, { filter: "blur(6px)", duration: T * 0.4, ease: "power1.in" }, 0.05);
      tl.fromTo(n.cup, { filter: "blur(8px)" }, { filter: "blur(0px)", duration: T * 0.55, ease: "power2.out" }, T * 0.4);
      tl.call(() => splash(to), null, T * 0.62);
      // directional background reveal
      tl.to(reveal, { clipPath: "inset(0% 0% 0% 0%)", duration: T * 0.85, ease: "power2.inOut" }, 0);
      // old world leaves in the swipe direction (front layers travel furthest)
      tl.to(o.cup, { x: -dir * W * 0.7, rotation: -dir * 14, scale: 0.82, duration: T * 0.6 }, 0);
      tl.to(o.word, { xPercent: -dir * 105, duration: T * 0.6 }, 0.02);
      o.ps.forEach((p, i) => { const d = +p.dataset.depth; tl.to(p, { x: -dir * W * (0.3 + d * 0.3), rotation: -dir * 50, opacity: 0, duration: T * 0.55, ease: "power2.in" }, i * 0.012); });
      // new cup lands with a little bounce, ingredients burst out
      tl.to(n.cup, { x: 0, rotation: 0, scale: 1, duration: T * 0.75, ease: "back.out(1.5)" }, T * 0.3);
      tl.to(n.word, { xPercent: 0, duration: T * 0.65, ease: "power3.out" }, T * 0.3);
      n.ps.forEach((p, i) => {
        tl.to(p, { opacity: 1, duration: 0.15, ease: "none" }, T * 0.6 + i * 0.02)
          .to(p, { x: 0, y: 0, scale: 1, rotation: 0, duration: T * 0.9, ease: "expo.out" }, T * 0.6 + i * 0.02);
      });
    }
    // product details swap at the midpoint, in step with the colours
    tl.to(info, { opacity: 0, y: 12, duration: T * 0.25, ease: "power2.in" }, 0)
      .call(() => { setActive(to); paintBars(to); }, null, T * 0.4)
      .to(info, { opacity: 1, y: 0, duration: T * 0.35, ease: "power2.out" }, T * 0.45);
  }
  function goTo(i) {
    const from = busy && queued !== null ? queued : cur;
    if (i === from) return;
    const fwd = (i - from + N) % N;
    go(fwd <= N / 2 ? 1 : -1, i);
  }

  // ---------- autoplay: the active segment fills, then cuts to the next world ----------
  const modalOpen = () => !$("#customizer").hidden || !$("#bag").hidden;
  function startAuto() {
    if (auto) auto.kill();
    const bar = $('[data-seg="' + cur + '"]');
    const bars = $$('[data-seg="' + cur + '"]');
    if (!bar || !state.playing || !state.introDone || !onScreen || document.hidden || modalOpen() || reduced || busy) return;
    const from = Number(gsap.getProperty(bar, "scaleX")) || 0;
    auto = gsap.fromTo(bars, { scaleX: from }, { scaleX: 1, duration: ANIM.autoplay * (1 - from), ease: "none", onComplete: () => go(1) });
  }
  function setPlaying(p) {
    state.playing = p;
    $$("[data-play]").forEach((b) => { b.setAttribute("aria-label", p ? "Pause autoplay" : "Play autoplay"); b.setAttribute("aria-pressed", p); });
    $$("[data-playicon]").forEach((e) => { e.textContent = p ? "❚❚" : "▶"; });
    startAuto();
  }

  // ---------- floating, parallax, drag, keyboard ----------
  if (!reduced) {
    $$("[data-float]").forEach((f, i) => gsap.to(f, { y: (i % 2 ? 1 : -1) * (6 + (i % 5) * 2.5), rotation: "+=" + ((i % 3) - 1) * 4, duration: 2.6 + (i % 7) * 0.35, ease: "sine.inOut", yoyo: true, repeat: -1, delay: (i % 5) * 0.3 }));
    $$("[data-float-cup]").forEach((f) => gsap.to(f, { y: -12, rotation: 1.2, duration: 3.2, ease: "sine.inOut", yoyo: true, repeat: -1 }));
    gsap.to("#camera", { scale: 1.035, xPercent: -0.8, yPercent: -0.6, duration: 9, ease: "sine.inOut", yoyo: true, repeat: -1 });
    const movers = $$("[data-par]").map((m) => ({ k: +m.dataset.par, x: gsap.quickTo(m, "x", { duration: 0.8, ease: "power3" }), y: gsap.quickTo(m, "y", { duration: 0.8, ease: "power3" }) }));
    hero.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      const r = hero.getBoundingClientRect(), nx = (e.clientX - r.left) / r.width - 0.5, ny = (e.clientY - r.top) / r.height - 0.5;
      movers.forEach((m) => { m.x(-nx * m.k); m.y(-ny * m.k); });
    });
  }
  const proxy = document.createElement("div");
  Draggable.create(proxy, {
    trigger: stage, type: "x", allowNativeTouchScrolling: true, minimumMovement: 6,
    onDrag() { if (!busy) gsap.set($("[data-cup]", scene(cur)), { x: this.x * 0.35, rotation: this.x * 0.02 }); },
    onRelease() {
      const dx = this.x; gsap.set(proxy, { x: 0 }); this.update();
      if (Math.abs(dx) > ANIM.dragThreshold && !busy) go(dx < 0 ? 1 : -1);
      else gsap.to($("[data-cup]", scene(cur)), { x: 0, rotation: 0, duration: 0.5, ease: "back.out(2)" });
    },
  });
  window.addEventListener("keydown", (e) => {
    if (modalOpen() || e.target.closest("input, textarea, select")) return;
    const r = hero.getBoundingClientRect();
    if (r.bottom < 80 || r.top > window.innerHeight * 0.5) return;
    if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
  });
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; startAuto(); }, { threshold: 0.35 }).observe(hero);
  document.addEventListener("visibilitychange", startAuto);

  // hero buttons
  hero.addEventListener("click", (e) => {
    const t = e.target.closest("button"); if (!t) return;
    if (t.hasAttribute("data-prev")) go(-1);
    else if (t.hasAttribute("data-next")) go(1);
    else if (t.hasAttribute("data-play")) setPlaying(!state.playing);
    else if (t.dataset.goto) goTo(+t.dataset.goto);
    else if (t.dataset.size) { state.heroSize = t.dataset.size; paintInfo(); }
    else if (t.id === "customizeBtn") openCustomizer(defaultConfig(state.heroItem, state.heroSize));
    else if (t.id === "quickBtn") { addLine(defaultConfig(state.heroItem, state.heroSize)); openBag(); }
  });

  // menu picks and cards come back here
  function goToItem(itemId) {
    const item = itemById(itemId), index = FLAVOURS.findIndex((f) => f.id === item.flavourId);
    state.heroItem = itemId;
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
    setTimeout(() => { if (index === cur && !busy) paintInfo(); else goTo(index); }, 450);
  }

  function onIntroDone() {
    state.introDone = true;
    startAuto();
    if (reduced) return;
    const n = parts(scene(0));
    gsap.fromTo(n.cup, { y: 120, scale: 0.7, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: 1.2, ease: "power4.out" });
    gsap.fromTo(n.word, { yPercent: 110 }, { yPercent: 0, duration: 1.1, ease: "power4.out", delay: 0.1 });
    gsap.fromTo(n.ps, { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.9, ease: "back.out(1.6)", stagger: 0.05, delay: 0.25 });
  }

  // ------------------------------------------------------------------
  // Into every sip: pinned sideways scroll
  // ------------------------------------------------------------------
  const track = $("#track");
  track.innerHTML = FLAVOURS.map((f) => {
    const item = itemById(SIGNATURE[f.id]);
    return '<article class="card" data-card style="background:radial-gradient(120% 90% at 50% 40%, ' + f.colors[1] + ", " + f.colors[0] + ' 72%)">' +
      '<p class="card-word" data-cword style="color:' + f.colors[2] + ";font-size:min(" + Math.round(70 / f.word.length) + 'vw, 20svh)">' + f.word + "</p>" +
      f.ingredients.slice(0, 3).map((t, i) => '<div class="card-bit" data-bit style="left:' + [8, 72, 60][i] + "%;top:" + [40, 22, 66][i] + '%">' + ingSVG(f, t) + "</div>").join("") +
      '<div class="card-cup" data-ccup>' + cupSVG(f, "") + "</div>" +
      '<div class="card-foot" style="color:' + f.ink + '"><div><p class="card-notes">' + f.notes.join(" · ") + '</p><h3 class="card-name">' + f.name + '</h3><p class="card-item">' + item.name + " · " + money(item.price) + "</p></div>" +
      '<button class="card-btn" data-item="' + item.id + '" style="background:' + f.ink + '">Step inside</button></div></article>';
  }).join("");
  track.addEventListener("click", (e) => { const b = e.target.closest("[data-item]"); if (b) goToItem(b.dataset.item); });

  if (reduced) {
    $(".worlds-scroller").style.overflowX = "auto";
  } else {
    const worlds = $("#worlds");
    const distance = () => track.scrollWidth - window.innerWidth;
    gsap.from(".worlds-head span", { yPercent: 110, duration: 1, ease: "power4.out", stagger: 0.08, scrollTrigger: { trigger: worlds, start: "top 75%" } });
    const slide = gsap.to(track, { x: () => -distance(), ease: "none", scrollTrigger: { trigger: worlds, start: "top top", end: () => "+=" + distance(), pin: true, scrub: 0.8, invalidateOnRefresh: true, anticipatePin: 1 } });
    $$("[data-card]").forEach((card) => {
      const st = () => ({ trigger: card, containerAnimation: slide, start: "left right", end: "right left", scrub: true });
      gsap.fromTo($("[data-ccup]", card), { y: 90, rotation: -10, scale: 0.85 }, { y: -50, rotation: 8, scale: 1.05, ease: "none", scrollTrigger: st() });
      gsap.fromTo($("[data-cword]", card), { xPercent: 25 }, { xPercent: -25, ease: "none", scrollTrigger: st() });
      $$("[data-bit]", card).forEach((b, i) => gsap.fromTo(b, { y: 120 + i * 40, rotation: -40 * (i % 2 ? 1 : -1) }, { y: -120 - i * 30, rotation: 40 * (i % 2 ? 1 : -1), ease: "none", scrollTrigger: st() }));
    });
  }

  // ------------------------------------------------------------------
  // Menu
  // ------------------------------------------------------------------
  let cat = "All";
  function renderMenu() {
    $("#tabs").innerHTML = ["All"].concat(CATEGORIES).map((c) => '<button class="chip" role="tab" aria-selected="' + (cat === c) + '" data-cat="' + c + '">' + c + "</button>").join("");
    const items = cat === "All" ? MENU : MENU.filter((m) => m.category === cat);
    $("#menuList").innerHTML = items.map((m) => {
      const f = flavourById(m.flavourId);
      return '<li class="menu-item"><button class="menu-cup" data-view="' + m.id + '" style="background:' + f.colors[1] + '" aria-label="See ' + esc(m.name) + ' in its flavour world">' + cupSVG(f, "") + "</button>" +
        '<div class="menu-body"><p class="menu-cat"><i style="background:' + f.colors[0] + '"></i>' + m.category + '</p><h3 class="menu-name">' + esc(m.name) + '</h3><p class="menu-desc">' + esc(m.desc) + "</p>" +
        '<div class="menu-row"><b>' + money(m.price) + '</b><button class="link" data-view="' + m.id + '" style="text-decoration-color:' + f.colors[1] + '">View in hero</button><button class="btn-dark" data-custom="' + m.id + '">Customize</button></div></div></li>';
    }).join("");
  }
  $("#menu").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.cat) { cat = b.dataset.cat; renderMenu(); }
    else if (b.dataset.view) goToItem(b.dataset.view);
    else if (b.dataset.custom) openCustomizer(defaultConfig(b.dataset.custom));
  });
  renderMenu();

  // ------------------------------------------------------------------
  // Ingredient editorial
  // ------------------------------------------------------------------
  $("#editorialRows").innerHTML = FLAVOURS.map((f, i) => {
    const uniq = Array.from(new Set(f.ingredients));
    return '<article class="ed-row' + (i % 2 ? " flip" : "") + '"><div class="wrap ed-grid">' +
      '<div class="ed-art" style="background:radial-gradient(circle at 50% 45%, ' + f.colors[1] + ", " + f.colors[0] + ' 75%)">' +
        f.ingredients.slice(0, 5).map((t, k) => '<div class="drift" data-drift style="left:' + [8, 66, 14, 70, 40][k] + "%;top:" + [12, 8, 62, 58, 74][k] + "%;width:" + [90, 70, 80, 100, 60][k] + 'px">' + ingSVG(f, t) + "</div>").join("") +
        '<div class="ed-cup">' + cupSVG(f, "") + "</div></div>" +
      '<div><p class="ed-word" data-rise style="color:' + f.colors[2] + '">' + f.word + '</p><h3 class="ed-name" data-rise>' + f.name + '</h3><p class="ed-text" data-rise>' + EDITORIAL[f.id] + "</p>" +
        '<ul class="ed-chips" data-rise>' + uniq.map((t) => "<li>" + ingSVG(f, t) + LABEL[t] + "</li>").join("") + "</ul>" +
        '<button class="ed-btn" data-rise data-item="' + SIGNATURE[f.id] + '" style="background:' + f.colors[2] + '">Enter the ' + f.word.toLowerCase() + " world</button></div>" +
    "</div></article>";
  }).join("");
  $("#editorialRows").addEventListener("click", (e) => { const b = e.target.closest("[data-item]"); if (b) goToItem(b.dataset.item); });
  if (!reduced) {
    $$(".ed-row").forEach((row) => {
      gsap.from($$("[data-rise]", row), { y: 50, opacity: 0, duration: 0.9, ease: "power3.out", stagger: 0.08, scrollTrigger: { trigger: row, start: "top 80%" } });
      gsap.to($$("[data-drift]", row), { yPercent: -30, ease: "none", scrollTrigger: { trigger: row, scrub: true } });
    });
  }

  // ------------------------------------------------------------------
  // Dialog helpers (focus trap, Escape, scroll lock)
  // ------------------------------------------------------------------
  let lastFocus = null;
  function openDialog(el) {
    lastFocus = document.activeElement;
    el.hidden = false;
    document.documentElement.style.overflow = "hidden";
    const panel = $(".panel", el);
    if (!reduced) gsap.fromTo(panel, panel.classList.contains("panel-side") ? { x: 60, opacity: 0 } : { y: 40, opacity: 0 }, { x: 0, y: 0, opacity: 1, duration: 0.45, ease: "power3.out" });
    const first = $("button, input", el); if (first) first.focus();
    startAuto();
  }
  function closeDialog(el) {
    el.hidden = true;
    if ($("#customizer").hidden && $("#bag").hidden) document.documentElement.style.overflow = "";
    if (lastFocus && lastFocus.focus) lastFocus.focus();
    startAuto();
  }
  document.addEventListener("keydown", (e) => {
    const open = ["#customizer", "#bag"].map((s) => $(s)).find((d) => !d.hidden);
    if (!open) return;
    if (e.key === "Escape") closeDialog(open);
    if (e.key === "Tab") {
      const f = $$("button, input, a[href]", open).filter((x) => !x.disabled);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });

  // ------------------------------------------------------------------
  // Customizer
  // ------------------------------------------------------------------
  const cz = $("#customizer");
  let cfg = null;
  function openCustomizer(c) { cfg = JSON.parse(JSON.stringify(c)); renderCustomizer(); openDialog(cz); }
  function renderCustomizer() {
    const item = itemById(cfg.itemId), f = flavourById(item.flavourId);
    const group = (label, name, opts) => "<fieldset><legend>" + label + '</legend><div class="chips">' + opts.map((o) => '<button type="button" class="chip" aria-pressed="' + o.on + '" data-' + name + '="' + o.v + '">' + o.label + "</button>").join("") + "</div></fieldset>";
    const tops = TOPPINGS.filter((t) => (!t.coffeeOnly || item.coffee) && (!t.fruitOnly || item.category === "Fruit refreshers"));
    cz.innerHTML = '<div class="backdrop" data-close></div><div class="panel panel-center">' +
      '<div class="cz-main"><div class="cz-side" style="background:radial-gradient(circle at 50% 40%, ' + f.colors[1] + ", " + f.colors[0] + ')">' + cupSVG(f, "") + '<button class="close" data-close aria-label="Close">✕</button></div>' +
      '<div class="cz-body"><div class="cz-head"><div><p class="cz-fl" style="color:' + f.colors[0] + '">' + f.name + '</p><h3 class="cz-name">' + esc(item.name) + '</h3><p class="cz-desc">' + esc(item.desc) + '</p></div><button class="close" data-close aria-label="Close">✕</button></div>' +
        group("Size", "size", SIZES.map((s) => ({ v: s.id, label: s.label + " · " + s.ml + " ml", on: cfg.size === s.id }))) +
        (item.milk ? group("Milk", "milk", MILKS.map((m) => ({ v: m.id, label: m.label + (m.delta ? " +" + money(m.delta) : ""), on: cfg.milk === m.id }))) : "") +
        group("Ice", "ice", ICE.map((v) => ({ v, label: v, on: cfg.ice === v }))) +
        group("Sweetness", "sweet", SWEETNESS.map((v) => ({ v, label: v, on: cfg.sweet === v }))) +
        group("Toppings", "top", tops.map((t) => ({ v: t.id, label: t.label + " +" + money(t.delta), on: cfg.toppings.includes(t.id) }))) +
      "</div></div>" +
      '<div class="cz-foot"><div class="qty"><button data-qty="-1" aria-label="Decrease quantity">−</button><span aria-live="polite">' + cfg.qty + '</span><button data-qty="1" aria-label="Increase quantity">+</button></div>' +
      '<button class="cz-add" data-add style="background:' + f.colors[0] + '">Add to bag <span>' + money(unitPrice(cfg) * cfg.qty) + "</span></button></div></div>";
  }
  cz.addEventListener("click", (e) => {
    const b = e.target.closest("[data-close], button"); if (!b) return;
    if (b.hasAttribute("data-close")) return closeDialog(cz);
    const d = b.dataset;
    if (d.size) cfg.size = d.size;
    else if (d.milk) cfg.milk = d.milk;
    else if (d.ice) cfg.ice = d.ice;
    else if (d.sweet) cfg.sweet = d.sweet;
    else if (d.top) cfg.toppings = cfg.toppings.includes(d.top) ? cfg.toppings.filter((x) => x !== d.top) : cfg.toppings.concat(d.top);
    else if (d.qty) cfg.qty = Math.max(1, Math.min(20, cfg.qty + Number(d.qty)));
    else if (b.hasAttribute("data-add")) { addLine(cfg); closeDialog(cz); openBag(); return; }
    const scroll = $(".cz-body", cz).scrollTop;
    renderCustomizer();
    $(".cz-body", cz).scrollTop = scroll;
    const again = d.size ? '[data-size="' + d.size + '"]' : d.milk ? '[data-milk="' + d.milk + '"]' : d.ice ? '[data-ice="' + d.ice + '"]' : d.sweet ? '[data-sweet="' + d.sweet + '"]' : d.top ? '[data-top="' + d.top + '"]' : d.qty ? '[data-qty="' + d.qty + '"]' : null;
    if (again) { const el = $(again, cz); if (el) el.focus(); }
  });

  // ------------------------------------------------------------------
  // Bag
  // ------------------------------------------------------------------
  const bag = $("#bag");
  let demoDone = false;
  function addLine(c) {
    const rest = { itemId: c.itemId, size: c.size, milk: c.milk, ice: c.ice, sweet: c.sweet, toppings: c.toppings.slice().sort() };
    const key = JSON.stringify(rest), found = state.lines.find((l) => l.key === key);
    if (found) found.qty = Math.min(20, found.qty + c.qty);
    else state.lines.push(Object.assign({}, rest, { qty: c.qty, key, unit: unitPrice(rest) }));
    saveBag(); updateCount();
  }
  function describe(l) {
    const item = itemById(l.itemId), bits = [SIZES.find((s) => s.id === l.size).label];
    if (item.milk) bits.push(MILKS.find((m) => m.id === l.milk).label + " milk");
    bits.push(l.ice + " ice", l.sweet + " sweet");
    l.toppings.forEach((t) => bits.push(TOPPINGS.find((x) => x.id === t).label));
    return bits.join(" · ");
  }
  function updateCount() {
    const n = state.lines.reduce((a, l) => a + l.qty, 0);
    $("#bagCount").textContent = n;
    $("#bagBtn").setAttribute("aria-label", "Open bag, " + n + " items");
  }
  function renderBag() {
    const head = '<div class="backdrop" data-close></div><div class="panel panel-side"><div class="bag-head"><h2>Your bag</h2><button class="close" data-close aria-label="Close bag">✕</button></div>';
    if (demoDone) {
      bag.innerHTML = head + '<div class="bag-empty"><strong>Demo complete</strong><p>This is a demonstration checkout. No payment was taken and no order was placed.</p><button class="btn-dark" data-close>Back to the drinks</button></div></div>';
      return;
    }
    if (!state.lines.length) {
      bag.innerHTML = head + '<div class="bag-empty"><p><b>Your bag is empty.</b></p><p>Swipe through the flavours and add something cold.</p><button class="btn-dark" data-close>Browse flavours</button></div></div>';
      return;
    }
    const sub = Math.round(state.lines.reduce((a, l) => a + l.qty * l.unit, 0) * 100) / 100;
    bag.innerHTML = head + '<ul class="bag-list">' + state.lines.map((l) => {
      const item = itemById(l.itemId), f = flavourById(item.flavourId);
      return '<li class="bag-line"><div class="bag-cup" style="background:' + f.colors[1] + '">' + cupSVG(f, "") + '</div><div class="bag-info"><div class="bag-top"><span>' + esc(item.name) + "</span><span>" + money(l.unit * l.qty) + '</span></div><p class="bag-desc">' + describe(l) + "</p>" +
        '<div class="bag-ctl"><div class="qty"><button data-dec="' + esc(l.key) + '" aria-label="Decrease ' + esc(item.name) + '">−</button><span>' + l.qty + '</span><button data-inc="' + esc(l.key) + '" aria-label="Increase ' + esc(item.name) + '">+</button></div><button class="remove" data-rm="' + esc(l.key) + '">Remove</button></div></div></li>';
    }).join("") + "</ul>" +
      '<div class="bag-foot"><div class="bag-sub"><span>Subtotal</span><span>' + money(sub) + '</span></div><p class="bag-note">Demo prices. Taxes and pickup time would be confirmed at checkout.</p><button class="bag-checkout" data-checkout>Demo checkout</button></div></div>';
  }
  function openBag() { demoDone = false; renderBag(); openDialog(bag); }
  $("#bagBtn").addEventListener("click", openBag);
  bag.addEventListener("click", (e) => {
    const b = e.target.closest("[data-close], button"); if (!b) return;
    if (b.hasAttribute("data-close")) return closeDialog(bag);
    const d = b.dataset, line = (k) => state.lines.find((l) => l.key === k);
    if (d.inc) line(d.inc).qty = Math.min(20, line(d.inc).qty + 1);
    else if (d.dec) line(d.dec).qty = Math.max(1, line(d.dec).qty - 1);
    else if (d.rm) state.lines = state.lines.filter((l) => l.key !== d.rm);
    else if (b.hasAttribute("data-checkout")) { state.lines = []; demoDone = true; }
    saveBag(); updateCount(); renderBag();
    const f = $("button", bag); if (f) f.focus();
  });

  // ------------------------------------------------------------------
  // Nav, newsletter, footer
  // ------------------------------------------------------------------
  const nav = $("#nav"), burger = $("#burger"), navMobile = $("#navMobile");
  const onScroll = () => nav.classList.toggle("solid", window.scrollY > window.innerHeight - 80);
  window.addEventListener("scroll", onScroll, { passive: true }); onScroll();
  burger.addEventListener("click", () => { const open = navMobile.hidden; navMobile.hidden = !open; burger.setAttribute("aria-expanded", open); });
  navMobile.addEventListener("click", (e) => { if (e.target.closest("a")) { navMobile.hidden = true; burger.setAttribute("aria-expanded", "false"); } });

  $("#newsForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const ok = /^\S+@\S+\.\S+$/.test($("#newsEmail").value), msg = $("#newsMsg");
    $("#newsEmail").setAttribute("aria-invalid", !ok);
    msg.style.color = ok ? "#1D6B45" : "#B72C50";
    msg.textContent = ok ? "Thanks! (Demo only: no email was stored or sent.)" : "Please enter a valid email address.";
  });
  $("#year").textContent = new Date().getFullYear();

  // first paint
  paintInfo(); paintBars(0); updateCount(); setPlaying(state.playing);
  window.addEventListener("load", () => ScrollTrigger.refresh());
})();
