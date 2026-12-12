/* Stacked Sparring next-gen pass: chiptune suite, second specials, unique fatalities.
   Loaded before the fight engine. The engine calls into window.NG. */
(function (global) {
  "use strict";
  var NG = {};
  var BLOOD = ["#6e0010", "#a30d16", "#e10600", "#ff3b3b", "#3d0008"];

  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  function renderTrack(ac, spec) {
    var sr = ac.sampleRate;
    var beat = 60 / spec.bpm;
    var seconds = spec.beats * beat;
    var len = Math.max(1, Math.floor(sr * seconds));
    var buf = ac.createBuffer(2, len, sr);
    var L = buf.getChannelData(0);
    var R = buf.getChannelData(1);
    function add(ch, t0, dur, freq, type, gain) {
      var i0 = Math.max(0, Math.floor(t0 * sr));
      var n = Math.min(len - i0, Math.floor(dur * sr));
      var prev = 0;
      for (var i = 0; i < n; i++) {
        var t = i / sr;
        var atk = Math.min(1, i / (sr * 0.01));
        var rel = Math.min(1, (n - i) / (sr * 0.028));
        var env = atk * rel * Math.exp(-t * (spec.decay || 2.4));
        var ph = 2 * Math.PI * freq * t;
        var s;
        if (type === "square") s = Math.sin(ph) >= 0 ? 0.72 : -0.72;
        else if (type === "saw") s = 2 * ((freq * t) % 1) - 1;
        else if (type === "tri") s = Math.asin(Math.sin(ph)) * 0.64;
        else if (type === "noise") s = ((((i * 1103515245 + (freq | 0)) >>> 0) % 2000) / 1000) - 1;
        else s = Math.sin(ph);
        if (type === "noise") { s = prev * 0.65 + s * 0.35; prev = s; }
        ch[i0 + i] += s * gain * env;
      }
    }
    (spec.notes || []).forEach(function (n) {
      var t0 = n[0] * beat;
      var dur = Math.max(0.04, n[1] * beat);
      var freq = n[2];
      var type = n[3] || "square";
      var gain = n[4] == null ? 0.16 : n[4];
      var pan = n[5] || 0;
      add(L, t0, dur, freq, type, gain * (pan > 0 ? 1 - pan * 0.65 : 1));
      add(R, t0, dur, freq, type, gain * (pan < 0 ? 1 + pan * 0.65 : 1));
    });
    for (var i = 0; i < len; i++) {
      L[i] = Math.tanh(L[i] * 1.15);
      R[i] = Math.tanh(R[i] * 1.15);
    }
    return { buf: buf, dur: len / sr };
  }

  function arp(scale, from, step, count, dur, wave, gain) {
    var out = [];
    for (var i = 0; i < count; i++) {
      out.push([from + i * step, dur, midi(scale[i % scale.length]), wave, gain, i % 2 ? 0.35 : -0.35]);
    }
    return out;
  }
  function bassline(root, beats, every, wave, gain) {
    var out = [];
    for (var i = 0; i < beats; i += every) out.push([i, every * 0.85, midi(root), wave, gain, 0]);
    return out;
  }
  function hats(beats, gain) {
    var out = [];
    for (var i = 0; i < beats; i++) out.push([i + 0.5, 0.07, 900 + (i % 3) * 400, "noise", gain, 0]);
    return out;
  }
  function join(parts) {
    var out = [];
    parts.forEach(function (p) { out = out.concat(p); });
    return out;
  }

  var TRACKS = [
    { name: "mus_stage_turf", title: "Turf Box", bpm: 136, beats: 16, decay: 2.6, notes: join([
      bassline(45, 16, 2, "square", 0.2),
      arp([57, 60, 64, 67, 72, 67, 64, 60], 0, 0.5, 32, 0.42, "square", 0.11),
      hats(16, 0.05)
    ])},
    { name: "mus_stage_court", title: "Court House", bpm: 124, beats: 16, decay: 2.1, notes: join([
      bassline(50, 16, 2, "tri", 0.22),
      arp([62, 65, 69, 74, 77, 74, 69, 65], 0, 0.5, 32, 0.46, "tri", 0.12),
      hats(16, 0.04)
    ])},
    { name: "mus_stage_olympia", title: "Olympia Stage", bpm: 150, beats: 16, decay: 1.8, notes: join([
      bassline(52, 16, 1, "saw", 0.16),
      arp([64, 67, 71, 76, 79, 76, 71, 67], 0, 0.5, 32, 0.4, "saw", 0.1),
      hats(16, 0.045)
    ])},
    { name: "mus_stage_club", title: "The Club", bpm: 114, beats: 16, decay: 2.8, notes: join([
      bassline(43, 16, 2, "square", 0.22),
      arp([55, 58, 62, 65, 70, 65, 62, 58], 0, 0.5, 32, 0.48, "square", 0.1),
      hats(16, 0.06)
    ])},
    { name: "mus_stage_strip", title: "Neon Strip", bpm: 128, beats: 16, decay: 2.3, notes: join([
      bassline(46, 16, 2, "square", 0.2),
      arp([58, 61, 65, 68, 73, 68, 65, 61], 0, 0.5, 32, 0.4, "square", 0.11),
      hats(16, 0.05)
    ])},
    { name: "mus_stage_iron", title: "Iron Yard", bpm: 146, beats: 16, decay: 2.0, notes: join([
      bassline(40, 16, 2, "saw", 0.2),
      arp([52, 53, 57, 59, 64, 59, 57, 53], 0, 0.5, 32, 0.42, "saw", 0.1),
      hats(16, 0.05)
    ])},
    { name: "mus_stage_night", title: "Night Ring", bpm: 104, beats: 16, decay: 1.6, notes: join([
      bassline(41, 16, 4, "tri", 0.2),
      arp([53, 56, 60, 65, 68, 65, 60, 56], 0, 1, 16, 0.9, "tri", 0.12),
      hats(16, 0.035)
    ])},
    { name: "mus_stage_redline", title: "Redline Pit", bpm: 164, beats: 16, decay: 2.5, notes: join([
      bassline(40, 16, 1, "square", 0.16),
      arp([52, 55, 59, 64, 67, 64, 59, 55], 0, 0.5, 32, 0.36, "square", 0.1),
      hats(16, 0.05)
    ])},
    { name: "mus_yard", title: "Home Gym", bpm: 132, beats: 16, decay: 2.2, notes: join([
      bassline(48, 16, 2, "square", 0.18),
      arp([60, 63, 67, 70, 75, 70, 67, 63], 0, 0.5, 32, 0.42, "square", 0.11),
      hats(16, 0.045)
    ])},
    { name: "mus_select", title: "Fighter Select", bpm: 118, beats: 16, decay: 1.7, notes: join([
      bassline(48, 16, 2, "tri", 0.16),
      arp([60, 64, 67, 72, 76, 72, 67, 64], 0, 0.5, 32, 0.44, "tri", 0.12)
    ])},
    { name: "mus_boss", title: "Boss Ladder", bpm: 170, beats: 16, decay: 2.2, notes: join([
      bassline(38, 16, 1, "saw", 0.18),
      arp([50, 51, 55, 57, 62, 57, 55, 51], 0, 0.5, 32, 0.38, "saw", 0.11),
      hats(16, 0.06)
    ])},
    { name: "mus_ladder", title: "Story Ladder", bpm: 98, beats: 16, decay: 1.5, notes: join([
      bassline(45, 16, 4, "tri", 0.18),
      arp([57, 60, 64, 69, 72, 69, 64, 60], 0, 1, 16, 0.85, "tri", 0.11)
    ])},
    { name: "mus_fatality", title: "Fatality", bpm: 72, beats: 8, decay: 0.85, notes: join([
      [[0, 8, midi(36), "saw", 0.2, 0], [0, 8, midi(43), "square", 0.06, 0]],
      [[0, 0.2, 90, "noise", 0.22, 0], [2, 0.12, 70, "noise", 0.16, 0], [4, 0.2, 90, "noise", 0.22, 0], [6, 0.12, 70, "noise", 0.16, 0]],
      [[1, 0.35, midi(48), "square", 0.1, -0.4], [3, 0.25, midi(42), "square", 0.12, 0.4], [5, 0.35, midi(49), "saw", 0.1, -0.2], [7, 0.5, midi(41), "saw", 0.14, 0.2]]
    ])}
  ];

  var STAGE_TRACK = {
    turf: "mus_stage_turf",
    court: "mus_stage_court",
    olympia: "mus_stage_olympia",
    club: "mus_stage_club",
    strip: "mus_stage_strip",
    iron: "mus_stage_iron",
    night: "mus_stage_night",
    redline: "mus_stage_redline"
  };

  function hooks() { return global.__ngHooks || {}; }

  NG.mountMusic = function (ac, AUD) {
    if (!ac || !AUD || NG._mounted) return;
    NG._mounted = true;
    var meta = global.AUDIO_META || (global.AUDIO_META = {});
    TRACKS.forEach(function (spec) {
      try {
        var made = renderTrack(ac, spec);
        AUD.buf[spec.name] = made.buf;
        meta[spec.name] = { loopStart: 0, loopEnd: Math.max(0.05, made.dur - 0.015), len: made.dur };
      } catch (e) {}
    });
  };

  NG.fightTrack = function () {
    if (global.__sbBoss) return "mus_boss";
    var h = hooks();
    var id = h.stageId ? h.stageId() : "";
    return STAGE_TRACK[id] || "mus_yard";
  };

  NG.variantSrc = function (k, kind) {
    if (!k) return "";
    return kind === "idle" ? ("variants/" + k + "-idle.webp") : ("variants/" + k + ".webp");
  };

  function burst(h, x, y, n) {
    var G = h.G, rr = h.rr, rnd = h.rnd;
    if (!G || !rr || !rnd) return;
    for (var i = 0; i < n; i++) {
      var a = rnd() * Math.PI * 2, s = rr(2, 15);
      G.fx.push({ k: "pix", x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - rr(2, 8), sz: rnd() < 0.45 ? 5 : 3, life: rr(26, 78), max: 78, c: BLOOD[i % BLOOD.length] });
    }
    for (var j = 0; j < n * 0.4; j++) {
      var b = rnd() * Math.PI * 2, v = rr(1, 9);
      G.fx.push({ k: "drop", x: x, y: y, vx: Math.cos(b) * v, vy: Math.sin(b) * v - rr(1, 5), r: rr(2, 6), life: 86, max: 86, c: BLOOD[j % 3] });
    }
  }

  function fx(h, obj) { if (h.G) h.G.fx.push(obj); }

  var FATS = {
    reta: { name: "RAZOR CURTAIN", wind: "crouch", strike: "kick", hit: 66, blood: 100, fx: function (t, w, l, h) {
      if (t >= 34 && t <= 66 && t % 3 === 0) fx(h, { k: "blade", x: l.x + ((t * 47) % 180) - 90, y: h.FLOOR - 460, vx: 0, vy: 22, life: 22, max: 22, c: "#d7f4ff" });
    }},
    tessa: { name: "BAR SNAP", wind: "crouch", strike: "punch", hit: 70, blood: 96, fx: function (t, w, l, h) {
      if (t === 36) fx(h, { k: "bar", x: l.x, y: 40, vx: 0, vy: 8, life: 40, max: 40 });
      if (t === 68) { h.G.shake = 22; fx(h, { k: "bar", x: l.x, y: h.FLOOR - 210, vx: 0, vy: 0, life: 16, max: 16, snap: 1 }); }
    }},
    enclo: { name: "MANE SNAP", wind: "block", strike: "punch", hit: 76, blood: 88, fx: function (t, w, l, h) {
      if (t >= 40 && t < 76 && t % 5 === 0) fx(h, { k: "ring", x: l.x, y: h.FLOOR - 250, r: 20, vr: 7, life: 16, max: 16, c: "#6b1c24", lw: 8 });
      if (t >= 48 && t < 76) { w.x += (l.x - w.face * 150 - w.x) * 0.12; }
    }},
    klowie: { name: "STAR SAW", wind: "idle", strike: "kick", hit: 64, blood: 92, fx: function (t, w, l, h) {
      if (t >= 30 && t <= 64) fx(h, { k: "saw", x: w.x + w.face * (40 + (t - 30) * 8), y: h.FLOOR - 210, life: 8, max: 8, c: "#ff4fb3" });
    }},
    selank: { name: "QUIET PALM", wind: "block", strike: "punch", hit: 78, blood: 70, fx: function (t, w, l, h) {
      if (t === 40) fx(h, { k: "ring", x: w.x + w.face * 40, y: h.FLOOR - 200, r: 16, vr: 3, life: 30, max: 30, c: "#fff3c0", lw: 4 });
      if (t >= 60 && t < 78) w.x += w.face * 3.2;
    }},
    semax: { name: "HARD RESET", wind: "idle", strike: "punch", hit: 68, blood: 84, fx: function (t, w, l, h) {
      if (t >= 36 && t <= 68 && t % 2 === 0) fx(h, { k: "scan", x: l.x, y: h.FLOOR - 40 - ((t * 13) % 280), life: 8, max: 8, c: "#38e8ff" });
    }},
    "nad-max": { name: "REDLINE BURST", wind: "crouch", strike: "kick", hit: 60, blood: 110, fx: function (t, w, l, h) {
      if (t >= 28 && t < 60 && t % 4 === 0) fx(h, { k: "ring", x: l.x, y: h.FLOOR - 160, r: 18, vr: 9, life: 14, max: 14, c: t % 8 ? "#ff8a1a" : "#ff2a2a", lw: 7 });
    }},
    "tan-man": { name: "DRAINED", wind: "idle", strike: "kick", hit: 80, blood: 76, fx: function (t, w, l, h) {
      if (t >= 34) fx(h, { k: "pool", x: l.x, y: h.FLOOR - 8, r: 20 + (t - 34) * 3.2, life: 6, max: 6, c: "#8d1020" });
    }},
    wolverine: { name: "GUT RAKE", wind: "crouch", strike: "punch", hit: 78, blood: 100, fx: function (t, w, l, h) {
      [46, 58, 70].forEach(function (mark, i) {
        if (t === mark) fx(h, { k: "claw", x: l.x - w.face * 10, y: h.FLOOR - 230 + i * 28, dir: w.face, life: 16, max: 16, c: "#ffe23a" });
      });
    }},
    deadpool: { name: "DIRECTOR'S CUT", wind: "idle", strike: "kick", hit: 74, blood: 108, fx: function (t, w, l, h) {
      if (t === 32) fx(h, { k: "sword", x: l.x, y: -40, vx: 0, vy: 11, life: 46, max: 46, c: "#f2f2f2" });
    }},
    "cjc-1295": { name: "PILEDRIVER", wind: "crouch", strike: "punch", hit: 72, blood: 100, fx: function (t, w, l, h) {
      if (t > 28 && t < 58) { l.hover = true; l.h = Math.sin((t - 28) / 30 * Math.PI) * 200; }
      if (t === 58) { l.hover = false; l.h = 0; h.G.shake = 20; }
    }},
    "captain-stacked": { name: "CRUSH STACK", wind: "block", strike: "punch", hit: 76, blood: 90, fx: function (t, w, l, h) {
      if (t >= 36) {
        var gap = Math.max(18, 160 - (t - 36) * 3.4);
        fx(h, { k: "plate", x: l.x, y: h.FLOOR - 250 - gap, life: 4, max: 4, c: "#f2c14e" });
        fx(h, { k: "plate", x: l.x, y: h.FLOOR - 120 + Math.min(80, (t - 36) * 2), life: 4, max: 4, c: "#14224d" });
      }
    }},
    ipamorelin: { name: "FLATLINE", wind: "idle", strike: "punch", hit: 74, blood: 86, fx: function (t, w, l, h) {
      if (t >= 34 && t <= 74 && t % 2 === 0) fx(h, { k: "ekg", x: l.x - 80 + (t - 34) * 4, y: h.FLOOR - 200, life: 10, max: 10, spike: t > 60 ? 0 : 1, c: "#ff8a1a" });
    }},
    "ghk-cu": { name: "COPPER NAILS", wind: "crouch", strike: "kick", hit: 68, blood: 96, fx: function (t, w, l, h) {
      if (t >= 40 && t <= 68 && t % 4 === 0) fx(h, { k: "nail", x: l.x + ((t * 29) % 140) - 70, y: h.FLOOR, life: 28, max: 28, c: "#3fa9ff" });
    }}
  };

  NG.FATS = FATS;

  NG.applyRoster = function (CHAR) {
    var add = {
      reta: { special2: "GLASS RAKE", shout2: "Rake!", sp2: { type: "rush", style: "rake", range: [80, 480], wind: 14, v: 12, dur: 20, hits: 2, gap: 8, reach: 200 } },
      tessa: { special2: "RED HAIR RUSH", shout2: "Hairpin!", sp2: { type: "rush", style: "hair", range: [90, 520], wind: 16, v: 13, dur: 22, hits: 1, gap: 99, reach: 210, launch: true } },
      enclo: { special2: "OX ROAR", shout2: "Roar!", sp2: { type: "proj", style: "roar", wind: 20, vx: 9.5, r: 110 } },
      klowie: { special2: "PINK COMET", shout2: "Comet!", sp2: { type: "rush", style: "comet", range: [100, 640], wind: 14, v: 16, dur: 26, hits: 1, gap: 99, reach: 190 } },
      selank: { special2: "STILL PALM", shout2: "Still.", sp2: { type: "rush", style: "palm", range: [40, 280], wind: 22, v: 6, dur: 16, hits: 1, gap: 99, reach: 170 } },
      semax: { special2: "CALC LANCE", shout2: "Calculated.", sp2: { type: "proj", style: "lance", wind: 16, vx: 15, r: 70 } },
      "nad-max": { special2: "MITO ORBS", shout2: "Overcharge!", sp2: { type: "proj", style: "orbs", wind: 18, vx: 8.5, r: 90 } },
      "tan-man": { special2: "WHISTLE BLAST", shout2: "Whistle!", sp2: { type: "proj", style: "whistle", wind: 14, vx: 12, r: 80, low: true } },
      wolverine: { special2: "CAGE DIVE", shout2: "Dive!", sp2: { type: "rush", style: "dive", range: [120, 560], wind: 16, v: 15, dur: 20, hits: 1, gap: 99, reach: 200, launch: true } },
      deadpool: { special2: "FOURTH WALL", shout2: "Cut!", sp2: { type: "rush", style: "wall", range: [80, 600], wind: 12, v: 17, dur: 18, hits: 1, gap: 99, reach: 220 } },
      "cjc-1295": { special2: "HAUL TRAIN", shout2: "All aboard!", sp2: { type: "rush", style: "train", range: [100, 700], wind: 20, v: 11, dur: 34, hits: 3, gap: 8, reach: 200 } },
      "captain-stacked": { special2: "GOLD RUSH", shout2: "Gold!", sp2: { type: "proj", style: "gold", wind: 18, vx: 10, r: 85 } },
      ipamorelin: { special2: "BEAT NOTE", shout2: "On the beat!", sp2: { type: "proj", style: "beat", wind: 12, vx: 11, r: 75 } },
      "ghk-cu": { special2: "SPIKE PALM", shout2: "Palm!", sp2: { type: "rush", style: "spikes", range: [70, 420], wind: 16, v: 10, dur: 18, hits: 2, gap: 7, reach: 185 } }
    };
    Object.keys(add).forEach(function (k) {
      if (!CHAR[k]) return;
      CHAR[k].special2 = add[k].special2;
      CHAR[k].shout2 = add[k].shout2;
      CHAR[k].sp2 = add[k].sp2;
      CHAR[k].fatality = FATS[k] ? FATS[k].name : "";
    });
  };

  NG.runFatality = function () {
    var h = hooks();
    var G = h.G;
    if (!G || !G.winner || !G.loser) return;
    var w = G.winner, l = G.loser, t = G.phaseT;
    var fat = FATS[w.key] || FATS.reta;
    if (t === 1) {
      G.fatality = true;
      G.fatalityDim = 0.16;
      G.fatalityName = fat.name;
      if (h.playMusic) h.playMusic("mus_fatality");
      if (h.emit) h.emit("fatality", { who: w.key, name: fat.name, unlike: w.c.special });
    }
    G.fatalityDim = Math.min(0.6, (G.fatalityDim || 0) + 0.005);
    if (t < 24) {
      var target = l.x - w.face * 250;
      var dx = target - w.x;
      if (Math.abs(dx) > 8) w.x += Math.sign(dx) * 6.5;
      w.state = "fatpose";
      w.fatKey = "walk";
    } else if (t === 24) {
      h.setState(w, "fatpose");
      w.fatKey = fat.wind || "crouch";
      h.shout(w, fat.name + "!");
      h.sfx(w.key + "_charge");
    }
    if (fat.fx) fat.fx(t, w, l, h);
    if (t === fat.hit) {
      h.setState(w, "fatpose");
      w.fatKey = fat.strike || "kick";
      h.setState(l, "dizzy");
      l.dizzy = true; l.h = 0; l.vx = 0; l.vy = 0; l.hover = false; l.headless = true;
      burst(h, l.x, h.FLOOR - 190, fat.blood || 90);
      G.shake = Math.max(G.shake || 0, 24);
      G.flashScreen = Math.max(G.flashScreen || 0, 8);
      h.sfx("shatter");
      h.sfx("special_impact", 1, 0.76);
      h.banner("FATALITY!", fat.name, 9999, "red");
      h.sfx("ann_stackality");
      h.emit("shatter", { who: l.key, by: w.key, fatality: fat.name });
    }
    if (t > fat.hit && t < fat.hit + 54) {
      var k = (t - fat.hit) / 54;
      l.rot = Math.pow(Math.min(1, k), 1.35) * (l.side === 0 ? -1 : 1) * (l.c.topple || 1.4);
    }
    if (t === fat.hit + 72) {
      h.setState(w, "win");
      h.emit("stackality", { winner: w.key, loser: l.key, fatality: fat.name });
      h.setPhase("done");
      if (h.showEnd) h.showEnd();
    }
  };

  NG.rushFx = function (f, k) {
    var h = hooks();
    if (!h.G) return;
    var sp = f.activeSp || f.c.sp;
    var y = h.FLOOR - f.h;
    var style = sp.style;
    var c = f.c.color;
    if (style === "rake" && k % 2 === 0) {
      fx(h, { k: "spark", x: f.x + f.face * h.rr(40, 150), y: y - h.rr(40, 90), vx: f.face * 8, vy: 0, life: 10, max: 10, c: "#bfeaff" });
    } else if (style === "hair" && k % 2 === 0) {
      fx(h, { k: "spark", x: f.x - f.face * h.rr(10, 80), y: y - h.rr(180, 280), vx: -f.face * h.rr(1, 4), vy: h.rr(-2, 2), life: 14, max: 14, c: "#6a1830" });
    } else if (style === "comet") {
      fx(h, { k: "spark", x: f.x - f.face * 40, y: y - 180, vx: -f.face * 6, vy: h.rr(-2, 2), life: 12, max: 12, c: k % 2 ? "#ff4fb3" : "#fff" });
    } else if (style === "palm" && k % 3 === 0) {
      fx(h, { k: "ring", x: f.x + f.face * 80, y: y - 190, r: 18, vr: 4, life: 12, max: 12, c: "#fff3c0", lw: 4 });
    } else if (style === "dive" && k % 2 === 0) {
      fx(h, { k: "spark", x: f.x, y: y - 40, vx: -f.face * 3, vy: -2, life: 10, max: 10, c: "#ffe23a" });
    } else if (style === "wall" && k % 2 === 0) {
      fx(h, { k: "ring", x: f.x, y: y - 170, r: 30, vr: 6, life: 10, max: 10, c: "#ff2a4a", lw: 5 });
    } else if (style === "train" && k % 3 === 0) {
      fx(h, { k: "spark", x: f.x - f.face * 70, y: y - 30, vx: -f.face * 2, vy: -1, life: 12, max: 12, c: "#ffab2e" });
    } else if (style === "spikes" && k % 2 === 0) {
      fx(h, { k: "nail", x: f.x + f.face * h.rr(30, 120), y: y, life: 12, max: 12, c: "#3fa9ff" });
    }
  };

  NG.rushHitFx = function (f, x, y) {
    var h = hooks();
    if (!h.G) return;
    var style = (f.activeSp || f.c.sp).style;
    fx(h, { k: "ring", x: x, y: y, r: 16, vr: 10, life: 14, max: 14, c: f.c.color, lw: 5 });
    if (style === "rake") fx(h, { k: "blade", x: x, y: y + 40, vx: f.face * 2, vy: 6, life: 12, max: 12, c: "#d7f4ff" });
    if (style === "wall") fx(h, { k: "xcut", x: x, y: y, L: 90, life: 16, max: 16, c: "#ff2a4a", c2: "#fff", lw: 10 });
  };

  NG.drawProj = function (ctx, p, st) {
    var dir = Math.sign(p.vx || p.face || 1);
    var c = p.c || "#fff";
    ctx.save();
    if (st === "roar") {
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = "rgba(120,24,32,0.55)";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(dir * 150, -70);
      ctx.lineTo(dir * 150, 70);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#ffb0b0";
      ctx.lineWidth = 4;
      ctx.stroke();
    } else if (st === "lance") {
      ctx.fillStyle = "#e9fbff";
      ctx.fillRect(dir > 0 ? 0 : -120, -5, 120, 10);
      ctx.fillStyle = "#38e8ff";
      ctx.beginPath();
      ctx.moveTo(dir * 120, 0);
      ctx.lineTo(dir * 78, -16);
      ctx.lineTo(dir * 78, 16);
      ctx.closePath();
      ctx.fill();
    } else if (st === "orbs") {
      for (var i = 0; i < 3; i++) {
        var ox = -dir * i * 28;
        var oy = Math.sin(p.t * 0.3 + i) * 16;
        var g = ctx.createRadialGradient(ox, oy, 2, ox, oy, 22);
        g.addColorStop(0, "#fff6d0");
        g.addColorStop(1, "rgba(255,138,26,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ox, oy, 22, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (st === "whistle") {
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#ff4a2a";
      ctx.fillRect(-8, -8, 16, 16);
      ctx.globalAlpha = 0.7;
      for (var ring = 1; ring <= 3; ring++) {
        ctx.beginPath();
        ctx.arc(dir * ring * 18, 0, 10 + ring * 6, -0.8, 0.8);
        ctx.stroke();
      }
    } else if (st === "gold") {
      ctx.fillStyle = "#f2c14e";
      ctx.strokeStyle = "#14224d";
      ctx.lineWidth = 3;
      for (var b = 0; b < 3; b++) {
        ctx.fillRect(-dir * b * 26 - 16, -10 - b * 4, 34, 16);
        ctx.strokeRect(-dir * b * 26 - 16, -10 - b * 4, 34, 16);
      }
    } else if (st === "beat") {
      ctx.fillStyle = c;
      ctx.fillRect(-6, -28, 10, 36);
      ctx.beginPath();
      ctx.arc(-6, 8, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = c;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(18, -6, 16, -1.2, 1.2);
      ctx.stroke();
    } else {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return true;
  };

  NG.drawFxKind = function (ctx, p, a) {
    if (p.k === "blade") {
      ctx.globalAlpha = Math.min(1, a * 1.6);
      ctx.fillStyle = p.c || "#fff";
      ctx.fillRect(p.x - 2, p.y - 50, 4, 100);
      ctx.fillStyle = "#ff2a2a";
      ctx.fillRect(p.x - 1, p.y - 20, 2, 40);
      return true;
    }
    if (p.k === "bar") {
      ctx.globalAlpha = Math.min(1, a * 1.5);
      ctx.translate(p.x, p.y);
      if (p.snap) ctx.rotate(0.4);
      ctx.fillStyle = "#c8c8c8";
      ctx.fillRect(-70, -6, 140, 12);
      ctx.fillStyle = "#222";
      ctx.fillRect(-78, -16, 18, 32);
      ctx.fillRect(60, -16, 18, 32);
      return true;
    }
    if (p.k === "saw") {
      ctx.globalAlpha = 0.95;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.life * 0.6);
      ctx.fillStyle = p.c || "#ff4fb3";
      ctx.beginPath();
      for (var i = 0; i < 10; i++) {
        var ang = i * Math.PI / 5;
        var rad = i % 2 ? 10 : 28;
        ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      ctx.closePath();
      ctx.fill();
      return true;
    }
    if (p.k === "scan") {
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = p.c || "#38e8ff";
      ctx.fillRect(p.x - 90, p.y, 180, 3);
      return true;
    }
    if (p.k === "pool") {
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = p.c || "#8d1020";
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, Math.max(8, p.r || 20), Math.max(4, (p.r || 20) * 0.28), 0, 0, Math.PI * 2);
      ctx.fill();
      return true;
    }
    if (p.k === "sword") {
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#d0d4dc";
      ctx.fillRect(p.x - 3, p.y - 70, 6, 120);
      ctx.fillStyle = "#f2c14e";
      ctx.fillRect(p.x - 14, p.y + 40, 28, 8);
      return true;
    }
    if (p.k === "plate") {
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = p.c || "#f2c14e";
      ctx.fillRect(p.x - 70, p.y, 140, 16);
      ctx.strokeStyle = "#000";
      ctx.strokeRect(p.x - 70, p.y, 140, 16);
      return true;
    }
    if (p.k === "ekg") {
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = p.c || "#ff8a1a";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + 10, p.y);
      ctx.lineTo(p.x + 16, p.y - (p.spike ? 28 : 2));
      ctx.lineTo(p.x + 24, p.y + (p.spike ? 10 : 0));
      ctx.lineTo(p.x + 36, p.y);
      ctx.stroke();
      return true;
    }
    if (p.k === "nail") {
      ctx.globalAlpha = Math.min(1, a * 1.8);
      ctx.fillStyle = p.c || "#3fa9ff";
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - 8, p.y - 70);
      ctx.lineTo(p.x + 8, p.y - 64);
      ctx.closePath();
      ctx.fill();
      return true;
    }
    return false;
  };

  NG.paintActor = function (ctx, f) {
    if (!f || f.hidden) return;
    var h = hooks();
    var FLOOR = h.FLOOR || 640;
    ctx.save();
    ctx.globalAlpha = 0.33;
    ctx.strokeStyle = (f.c && f.c.color) || "#f2c14e";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(f.x, FLOOR + 2, 72, 12, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    if ((f.state === "punch" || f.state === "kick" || (f.state === "fatpose" && (f.fatKey === "punch" || f.fatKey === "kick"))) && f.t > 2 && f.t < 18) {
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = "#fff4c4";
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      var dir = f.face || 1;
      var y = FLOOR - (f.h || 0) - 190;
      ctx.moveTo(f.x + dir * 30, y + 24);
      ctx.quadraticCurveTo(f.x + dir * 100, y - 36, f.x + dir * 160, y + 10);
      ctx.stroke();
      ctx.restore();
    }
    if (f.state === "special" && f.spAlt && f.t < (f.activeSp && f.activeSp.wind || 16)) {
      ctx.save();
      ctx.globalAlpha = 0.45 + 0.2 * Math.sin(f.t * 0.8);
      ctx.strokeStyle = f.c.color2 || f.c.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(f.x, FLOOR - 170, 46 + f.t * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (f.state === "win") {
      ctx.save();
      ctx.globalAlpha = 0.9;
      for (var i = 0; i < 5; i++) {
        var ang = f.anim * 0.08 + i * 1.25;
        var sx = f.x + Math.cos(ang) * 46;
        var sy = FLOOR - 300 + Math.sin(ang) * 18;
        ctx.fillStyle = i % 2 ? (f.c.color || "#f2c14e") : "#fff";
        ctx.fillRect(sx, sy, 4, 4);
      }
      ctx.restore();
    }
  };

  NG.impact = function (a, hit) {
    var h = hooks();
    if (!h.G || !hit) return;
    var n = hit.kind === "special" ? 8 : 4;
    for (var i = 0; i < n; i++) {
      h.G.fx.push({ k: "spark", x: hit.x + h.rr(-8, 8), y: hit.y + h.rr(-8, 8), vx: h.rr(-7, 7), vy: h.rr(-9, -1), life: 12, max: 12, c: i % 2 ? "#fff" : "#ffe27a" });
    }
  };

  NG.tracks = TRACKS.map(function (t) { return { name: t.name, title: t.title }; });
  global.NG = NG;
})(window);
