/* ============================================================
   PATRIOT PEST CONTROL - shared behaviour
   Robust & page-agnostic: each feature self-gates on its element.
   ============================================================ */
(function(){
"use strict";
var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- mobile nav: left slide-out drawer ---------- */
var menuBtn = document.getElementById("menu-btn");
var navlinks = document.querySelector(".navlinks");
var navScrim = document.querySelector(".nav-scrim");
if (menuBtn && navlinks){
  var setNav = function(open){
    navlinks.classList.toggle("open", open);
    document.body.classList.toggle("nav-open", open);
    menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
    menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    menuBtn.textContent = open ? "×" : "☰";
  };
  menuBtn.addEventListener("click", function(){
    setNav(!navlinks.classList.contains("open"));
  });
  var dockMenuBtn = document.getElementById("dock-menu-btn");
  if (dockMenuBtn){
    dockMenuBtn.addEventListener("click", function(){
      setNav(!navlinks.classList.contains("open"));
    });
  }
  navlinks.querySelectorAll("a").forEach(function(a){
    a.addEventListener("click", function(){ setNav(false); });
  });
  if (navScrim){
    navScrim.addEventListener("click", function(){ setNav(false); });
  }
  document.addEventListener("keydown", function(e){
    if (e.key === "Escape" && navlinks.classList.contains("open")){ setNav(false); }
  });
}

/* ---------- bug field canvas ---------- */
{
  var cv = document.getElementById("bugfield");
  if (!cv){
    cv = document.createElement("canvas");
    cv.id = "bugfield";
    document.body.appendChild(cv);
  }
  var cx = cv.getContext("2d");
  var W, H, DPR = Math.min(window.devicePixelRatio || 1, 2);
  var mouse = {x:-9999, y:-9999};
  var bugs = [], splats = [], rings = [], pops = [], foggers = [];
  var comboCount = 0, comboResetT = null, comboEl = document.getElementById("combo-banner");
  var bgAudio = null;
  function playBugSfx(kind){
    try {
      if (!bgAudio) bgAudio = new (window.AudioContext || window.webkitAudioContext)();
      if (bgAudio.state === "suspended") bgAudio.resume();
      var now = bgAudio.currentTime;
      var osc = bgAudio.createOscillator();
      var gain = bgAudio.createGain();
      if (kind === "shot"){
        osc.type = "triangle";
        osc.frequency.setValueAtTime(360, now);
        osc.frequency.exponentialRampToValueAtTime(95, now + 0.07);
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.connect(gain); gain.connect(bgAudio.destination);
        osc.start(now); osc.stop(now + 0.08);
      } else if (kind === "die-ant"){
        osc.type = "sine";
        osc.frequency.setValueAtTime(920, now);
        osc.frequency.exponentialRampToValueAtTime(1420, now + 0.05);
        osc.frequency.exponentialRampToValueAtTime(280, now + 0.16);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        osc.connect(gain); gain.connect(bgAudio.destination);
        osc.start(now); osc.stop(now + 0.17);
      } else if (kind === "die-roach"){
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(250, now);
        osc.frequency.exponentialRampToValueAtTime(72, now + 0.2);
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
        osc.connect(gain); gain.connect(bgAudio.destination);
        osc.start(now); osc.stop(now + 0.21);
      } else if (kind === "die-spider"){
        osc.type = "triangle";
        osc.frequency.setValueAtTime(1080, now);
        osc.frequency.exponentialRampToValueAtTime(220, now + 0.22);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
        osc.connect(gain); gain.connect(bgAudio.destination);
        osc.start(now); osc.stop(now + 0.23);
      } else if (kind === "tick3" || kind === "tick2" || kind === "tick1"){
        var freq = kind === "tick1" ? 880 : kind === "tick2" ? 680 : 520;
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
        osc.connect(gain); gain.connect(bgAudio.destination);
        osc.start(now); osc.stop(now + 0.07);
      } else if (kind === "fog"){
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(45, now + 0.35);
        gain.gain.setValueAtTime(0.13, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        osc.connect(gain); gain.connect(bgAudio.destination);
        osc.start(now); osc.stop(now + 0.36);
        var buf = bgAudio.createBuffer(1, bgAudio.sampleRate * 0.45, bgAudio.sampleRate);
        var ch = buf.getChannelData(0);
        for (var ni = 0; ni < ch.length; ni++) ch[ni] = (Math.random() * 2 - 1) * (1 - ni / ch.length);
        var ns = bgAudio.createBufferSource(); ns.buffer = buf;
        var ng = bgAudio.createGain();
        ng.gain.setValueAtTime(0.12, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        ns.connect(ng); ng.connect(bgAudio.destination);
        ns.start(now);
      } else if (kind === "combo"){
        osc.type = "triangle";
        osc.frequency.setValueAtTime(523, now);
        osc.frequency.setValueAtTime(659, now + 0.06);
        osc.frequency.setValueAtTime(784, now + 0.12);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        osc.connect(gain); gain.connect(bgAudio.destination);
        osc.start(now); osc.stop(now + 0.26);
      }
    } catch(err){}
  }
  function registerKill(sp){
    kills++;
    sessionStorage.setItem("ppc_kills", String(kills));
    updateHud(true);
    playBugSfx("die-" + (sp || "ant"));
    comboCount++;
    if (comboResetT) clearTimeout(comboResetT);
    comboResetT = setTimeout(function(){
      comboCount = 0;
      if (comboEl) comboEl.classList.remove("show");
    }, 2600);
    if (comboEl && comboCount >= 2){
      var label = comboCount >= 5 ? comboCount + " HIT! UNSTOPPABLE!" : comboCount === 4 ? "4 HIT! PEST SWEEP!" : comboCount === 3 ? "3 HIT! DOUBLE TROUBLE!" : "2 HIT COMBO!";
      comboEl.textContent = label;
      comboEl.classList.remove("show");
      void comboEl.offsetWidth;
      comboEl.classList.add("show");
      if (comboCount >= 3) playBugSfx("combo");
    }
  }
  var targetCount = window.innerWidth >= 768 ? 5 : 3;
  var kills = parseInt(sessionStorage.getItem("ppc_kills") || "0", 10) || 0;

  var topCount = document.getElementById("bug-count-top");
  var dockCount = document.getElementById("bug-count-dock");
  function updateHud(pulse){
    if (kills > 0){
      document.querySelectorAll(".bug-num").forEach(function(el){ el.textContent = String(kills); });
      [topCount, dockCount].forEach(function(el){
        if (!el) return;
        el.classList.add("has-kills");
        if (pulse){
          el.classList.remove("pulse");
          void el.offsetWidth;
          el.classList.add("pulse");
          setTimeout(function(){ el.classList.remove("pulse"); }, 200);
        }
      });
    }
  }
  updateHud(false);

  function resize(){
    W = window.innerWidth; H = window.innerHeight;
    targetCount = W >= 768 ? 5 : 3;
    cv.width = W * DPR; cv.height = H * DPR;
    cv.style.width = W + "px"; cv.style.height = H + "px";
    cx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  resize();
  window.addEventListener("resize", resize);

  var SPECIES = ["ant", "roach", "spider"];
  function spawnBug(onScreen){
    var sp = SPECIES[Math.floor(Math.random() * SPECIES.length)];
    var x, y, a;
    if (onScreen){
      x = Math.random() * W;
      y = Math.random() * H;
      a = Math.random() * 6.283;
    } else {
      var edge = Math.floor(Math.random() * 4);
      if (edge === 0){ x = -22; y = Math.random() * H; a = (Math.random() - 0.5) * 1.1; }
      else if (edge === 1){ x = W + 22; y = Math.random() * H; a = Math.PI + (Math.random() - 0.5) * 1.1; }
      else if (edge === 2){ x = Math.random() * W; y = -22; a = Math.PI / 2 + (Math.random() - 0.5) * 1.1; }
      else { x = Math.random() * W; y = H + 22; a = -Math.PI / 2 + (Math.random() - 0.5) * 1.1; }
    }
    var baseSpd = sp === "roach" ? 1.2 + Math.random() * 0.55 : sp === "spider" ? 0.8 + Math.random() * 0.45 : 0.9 + Math.random() * 0.5;
    var sc = sp === "roach" ? 1.55 + Math.random() * 0.3 : sp === "spider" ? 1.45 + Math.random() * 0.3 : 1.35 + Math.random() * 0.25;
    return {
      sp: sp, x: x, y: y, a: a, turn: 0,
      spd: baseSpd, curSpd: baseSpd, s: sc,
      gait: Math.random() * 6.283,
      pause: 0,
      antWig: Math.random() * 6.283
    };
  }

  for (var i = 0; i < targetCount; i++) bugs.push(spawnBug(true));

  window.addEventListener("mousemove", function(e){ mouse.x = e.clientX; mouse.y = e.clientY; });

  var suppressClickUntil = 0;
  var lpTimer = null, lpX = 0, lpY = 0;
  function clearLongPress(){ if (lpTimer){ clearTimeout(lpTimer); lpTimer = null; } }
  window.addEventListener("pointermove", function(e){
    if (lpTimer && (Math.abs(e.clientX - lpX) > 14 || Math.abs(e.clientY - lpY) > 14)) clearLongPress();
  }, { passive: true });
  window.addEventListener("pointerup", clearLongPress, true);
  window.addEventListener("pointercancel", clearLongPress, true);
  window.addEventListener("click", function(e){
    if (Date.now() < suppressClickUntil){
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  window.addEventListener("pointerdown", function(e){
    if (e.button === 2){
      e.preventDefault();
      e.stopPropagation();
      if (foggers.length < 2){
        foggers.push({x: e.clientX, y: e.clientY, phase: "bait", t: 0, maxBait: 3.0, maxFog: 2.2, lastSec: 4, r: 135, puffs: []});
      }
      return;
    }
    if (e.button && e.button !== 0) return;
    if (e.target && e.target.closest && e.target.closest(".top-nav, .floating-dock, .navlinks, .ppc-consent, #bugblaster-sec, .bb-arena")) return;
    if (e.pointerType === "touch" && !(e.target && e.target.closest && e.target.closest("a, button, input, textarea, select"))){
      clearLongPress();
      lpX = e.clientX; lpY = e.clientY;
      lpTimer = setTimeout(function(){
        lpTimer = null;
        if (foggers.length < 2){
          foggers.push({x: lpX, y: lpY, phase: "bait", t: 0, maxBait: 3.0, maxFog: 2.2, lastSec: 4, r: 135, puffs: []});
          suppressClickUntil = Date.now() + 450;
          if (navigator.vibrate) try { navigator.vibrate(25); } catch(err){}
        }
      }, 420);
    }
    var px = e.clientX, py = e.clientY;
    var hitR = e.pointerType === "touch" ? 44 : 30;
    var hitIdx = -1, bestD2 = hitR * hitR;
    for (var i = bugs.length - 1; i >= 0; i--){
      var dx = bugs[i].x - px, dy = bugs[i].y - py;
      var d2 = dx * dx + dy * dy;
      if (d2 <= bestD2){ bestD2 = d2; hitIdx = i; }
    }
    if (hitIdx !== -1){
      clearLongPress();
      e.preventDefault();
      e.stopPropagation();
      suppressClickUntil = Date.now() + 350;
      playBugSfx("shot");
      var b = bugs.splice(hitIdx, 1)[0];
      registerKill(b.sp);
      splats.push({x: b.x, y: b.y, t: 1, r: 9 * b.s});
      rings.push({x: b.x, y: b.y, t: 1, r: 8});
      pops.push({x: b.x, y: b.y - 10, t: 1, txt: "+1"});
      setTimeout(function(){
        if (bugs.length < targetCount) bugs.push(spawnBug(false));
      }, 2000 + Math.random() * 2500);
    }
  }, true);

  function drawLegs(nPairs, bodyLen, spread, phase, color){
    cx.strokeStyle = color;
    cx.lineWidth = 1.15;
    cx.lineCap = "round";
    for (var p = 0; p < nPairs; p++){
      var frac = nPairs === 1 ? 0 : (p / (nPairs - 1)) - 0.5;
      var bx = frac * bodyLen;
      for (var side = -1; side <= 1; side += 2){
        var tripod = ((p + (side > 0 ? 0 : 1)) % 2 === 0) ? 1 : -1;
        var swing = Math.sin(phase + tripod * 1.57) * 2.6;
        var kx = bx + swing * 0.6;
        var ky = side * spread * 0.55;
        var fx = bx + swing - (p === 0 ? -1.5 : 1.5);
        var fy = side * spread;
        cx.beginPath();
        cx.moveTo(bx, side * 1.5);
        cx.lineTo(kx, ky);
        cx.lineTo(fx, fy);
        cx.stroke();
      }
    }
  }

  function drawBugBody(b, shadow){
    var col = shadow ? "rgba(0,0,0,0.34)" : (b.sp === "roach" ? "#c96b2b" : b.sp === "spider" ? "#383d2c" : "#d4924c");
    var rim = shadow ? null : (b.sp === "roach" ? "#f2bd78" : b.sp === "spider" ? "#e6d8a8" : "#f5d5a8");
    var legCol = shadow ? "rgba(0,0,0,0.28)" : (b.sp === "roach" ? "#e08e45" : b.sp === "spider" ? "#d6cfa8" : "#d4924c");
    cx.fillStyle = col;
    if (rim){ cx.strokeStyle = rim; cx.lineWidth = 0.9; }
    if (b.sp === "ant"){
      drawLegs(3, 6 * b.s, 7.5 * b.s, b.gait, legCol);
      cx.beginPath(); cx.ellipse(-5.5 * b.s, 0, 3.8 * b.s, 2.5 * b.s, 0, 0, 6.283); cx.fill(); if (rim) cx.stroke();
      cx.beginPath(); cx.ellipse(0, 0, 2.5 * b.s, 1.7 * b.s, 0, 0, 6.283); cx.fill(); if (rim) cx.stroke();
      cx.beginPath(); cx.ellipse(4.5 * b.s, 0, 2.3 * b.s, 2.0 * b.s, 0, 0, 6.283); cx.fill(); if (rim) cx.stroke();
    } else if (b.sp === "roach"){
      drawLegs(3, 8 * b.s, 9 * b.s, b.gait, legCol);
      cx.beginPath(); cx.ellipse(-1.2 * b.s, 0, 7.2 * b.s, 3.8 * b.s, 0, 0, 6.283); cx.fill(); if (rim) cx.stroke();
      cx.beginPath(); cx.ellipse(5.5 * b.s, 0, 2.6 * b.s, 2.4 * b.s, 0, 0, 6.283); cx.fill(); if (rim) cx.stroke();
    } else {
      drawLegs(4, 5.5 * b.s, 11 * b.s, b.gait, legCol);
      cx.beginPath(); cx.ellipse(-3.5 * b.s, 0, 4.2 * b.s, 3.4 * b.s, 0, 0, 6.283); cx.fill(); if (rim) cx.stroke();
      cx.beginPath(); cx.ellipse(2.5 * b.s, 0, 2.5 * b.s, 2.3 * b.s, 0, 0, 6.283); cx.fill(); if (rim) cx.stroke();
      if (!shadow){ cx.fillStyle = "#f4772e"; cx.beginPath(); cx.arc(-3.5 * b.s, 0, 1.1 * b.s, 0, 6.283); cx.fill(); }
    }
    if (!shadow && (b.sp === "ant" || b.sp === "roach")){
      var aw = Math.sin(b.antWig) * 1.8;
      cx.strokeStyle = legCol;
      cx.lineWidth = 0.9;
      for (var s = -1; s <= 1; s += 2){
        cx.beginPath();
        cx.moveTo(6 * b.s, s * 1.2 * b.s);
        cx.quadraticCurveTo(10 * b.s, s * (3.5 + aw * 0.4) * b.s, 13 * b.s, s * (2.5 + aw) * b.s);
        cx.stroke();
      }
    }
  }

  function drawBug(b){
    cx.save();
    cx.translate(b.x + 2, b.y + 3);
    cx.rotate(b.a);
    drawBugBody(b, true);
    cx.restore();

    cx.save();
    cx.translate(b.x, b.y);
    cx.rotate(b.a);
    drawBugBody(b, false);
    cx.restore();
  }

  var gameSec = document.getElementById("bugblaster-sec");
  function loop(){
    cx.clearRect(0, 0, W, H);
    cx.save();
    if (gameSec){
      var gr = gameSec.getBoundingClientRect();
      if (gr.bottom > 0 && gr.top < H && gr.right > 0 && gr.left < W){
        cx.beginPath();
        cx.rect(0, 0, W, H);
        cx.rect(gr.left, gr.top, gr.width, gr.height);
        cx.clip("evenodd");
      }
    }
    while (bugs.length < targetCount) bugs.push(spawnBug(false));

    for (var i = 0; i < bugs.length; i++){
      var b = bugs[i];
      b.antWig += 0.18;
      if (b.pause > 0){
        b.pause--;
        b.curSpd *= 0.8;
      } else {
        if (Math.random() < 0.008) b.pause = 18 + Math.floor(Math.random() * 35);
        b.turn += (Math.random() - 0.5) * 0.08;
        b.turn *= 0.88;
        var lured = false;
        for (var fi = 0; fi < foggers.length; fi++){
          var fg = foggers[fi];
          if (fg.phase === "bait"){
            var fdx = fg.x - b.x, fdy = fg.y - b.y, fd2 = fdx * fdx + fdy * fdy;
            if (fd2 < 144400 && fd2 > 25){
              var tow = Math.atan2(fdy, fdx);
              var tdiff = Math.atan2(Math.sin(tow - b.a), Math.cos(tow - b.a));
              b.a += tdiff * 0.16;
              b.curSpd = b.spd * 1.35;
              lured = true;
              break;
            }
          }
        }
        var dx = b.x - mouse.x, dy = b.y - mouse.y, d2 = dx * dx + dy * dy;
        if (!lured && d2 < 10000 && d2 > 4){
          var away = Math.atan2(dy, dx);
          var diff = Math.atan2(Math.sin(away - b.a), Math.cos(away - b.a));
          b.a += diff * 0.12;
          b.curSpd = b.spd * 1.25;
        } else if (!lured) {
          b.a += b.turn;
          b.curSpd += (b.spd - b.curSpd) * 0.1;
        }
        b.x += Math.cos(b.a) * b.curSpd;
        b.y += Math.sin(b.a) * b.curSpd;
        b.gait += b.curSpd * 0.48;
      }
      if (b.x < -30) b.x = W + 28;
      else if (b.x > W + 30) b.x = -28;
      if (b.y < -30) b.y = H + 28;
      else if (b.y > H + 30) b.y = -28;
      drawBug(b);
    }

    for (var j = splats.length - 1; j >= 0; j--){
      var s = splats[j]; s.t -= 0.015;
      if (s.t <= 0){ splats.splice(j, 1); continue; }
      cx.fillStyle = "rgba(180,45,28," + (s.t * 0.65) + ")";
      cx.beginPath(); cx.arc(s.x, s.y, s.r * (1.4 - s.t * 0.4), 0, 6.283); cx.fill();
      cx.beginPath(); cx.arc(s.x + s.r * 0.9, s.y - s.r * 0.5, s.r * 0.42, 0, 6.283); cx.fill();
      cx.beginPath(); cx.arc(s.x - s.r * 0.7, s.y + s.r * 0.6, s.r * 0.34, 0, 6.283); cx.fill();
      cx.beginPath(); cx.arc(s.x - s.r * 0.5, s.y - s.r * 0.8, s.r * 0.28, 0, 6.283); cx.fill();
    }

    for (var k = rings.length - 1; k >= 0; k--){
      var rg = rings[k]; rg.t -= 0.045;
      if (rg.t <= 0){ rings.splice(k, 1); continue; }
      cx.strokeStyle = "rgba(244,119,46," + rg.t + ")";
      cx.lineWidth = 2;
      cx.beginPath(); cx.arc(rg.x, rg.y, rg.r + (1 - rg.t) * 24, 0, 6.283); cx.stroke();
    }

    for (var p = pops.length - 1; p >= 0; p--){
      var pp = pops[p]; pp.t -= 0.025; pp.y -= 0.7;
      if (pp.t <= 0){ pops.splice(p, 1); continue; }
      cx.fillStyle = "rgba(244,119,46," + pp.t + ")";
      cx.font = "700 13px IBM Plex Mono, monospace";
      cx.fillText(pp.txt, pp.x + 8, pp.y);
    }

    for (var fi = foggers.length - 1; fi >= 0; fi--){
      var fg = foggers[fi];
      fg.t += 0.016;
      if (fg.phase === "bait"){
        var rem = Math.max(0, fg.maxBait - fg.t);
        var sec = Math.ceil(rem);
        if (sec > 0 && sec < (fg.lastSec || 4)){
          fg.lastSec = sec;
          playBugSfx("tick" + sec);
        }
        var pFrac = fg.t / fg.maxBait;
        cx.save();
        cx.strokeStyle = "rgba(244,179,66," + (0.75 - pFrac * 0.35) + ")";
        cx.lineWidth = 1.6;
        cx.beginPath(); cx.arc(fg.x, fg.y, 16 + (fg.t * 52) % 46, 0, 6.283); cx.stroke();
        // Countdown arc
        cx.strokeStyle = "#ffe08a";
        cx.lineWidth = 2.6;
        cx.beginPath();
        cx.arc(fg.x, fg.y, 19, -Math.PI / 2, -Math.PI / 2 + (1 - pFrac) * 6.283);
        cx.stroke();
        // Canister + countdown digit
        cx.fillStyle = "#2b331d"; cx.strokeStyle = "#f4772e"; cx.lineWidth = 1.8;
        cx.beginPath(); cx.arc(fg.x, fg.y, 13, 0, 6.283); cx.fill(); cx.stroke();
        cx.fillStyle = "#fff7e6";
        cx.font = "700 13px IBM Plex Mono, monospace";
        cx.textAlign = "center"; cx.textBaseline = "middle";
        cx.fillText(String(Math.max(1, sec)), fg.x, fg.y + 1);
        cx.restore();
        if (fg.t >= fg.maxBait){
          fg.phase = "fog"; fg.t = 0;
          playBugSfx("fog");
          for (var pf = 0; pf < 18; pf++){
            var pa = Math.random() * 6.283, ps = 1.2 + Math.random() * 2.8;
            fg.puffs.push({x: fg.x, y: fg.y, vx: Math.cos(pa) * ps, vy: Math.sin(pa) * ps, rad: 16 + Math.random() * 22});
          }
        }
      } else {
        var fFrac = fg.t / fg.maxFog;
        var curR = fg.r * Math.min(1, 0.35 + fFrac * 0.9);
        cx.save();
        for (var pf = 0; pf < fg.puffs.length; pf++){
          var pfObj = fg.puffs[pf];
          pfObj.x += pfObj.vx; pfObj.y += pfObj.vy;
          pfObj.vx *= 0.95; pfObj.vy *= 0.95;
          pfObj.rad += 0.35;
          cx.fillStyle = "rgba(224,235,205," + ((1 - fFrac) * 0.24) + ")";
          cx.beginPath(); cx.arc(pfObj.x, pfObj.y, pfObj.rad, 0, 6.283); cx.fill();
        }
        cx.strokeStyle = "rgba(244,119,46," + ((1 - fFrac) * 0.5) + ")";
        cx.lineWidth = 1.5;
        cx.beginPath(); cx.arc(fg.x, fg.y, curR, 0, 6.283); cx.stroke();
        cx.restore();
        for (var bi = bugs.length - 1; bi >= 0; bi--){
          var bg = bugs[bi];
          if ((bg.x - fg.x) * (bg.x - fg.x) + (bg.y - fg.y) * (bg.y - fg.y) <= curR * curR){
            bugs.splice(bi, 1);
            registerKill(bg.sp);
            splats.push({x: bg.x, y: bg.y, t: 1, r: 9 * bg.s});
            pops.push({x: bg.x, y: bg.y - 10, t: 1, txt: "+1"});
            setTimeout(function(){
              if (bugs.length < targetCount) bugs.push(spawnBug(false));
            }, 2000 + Math.random() * 2500);
          }
        }
        if (fg.t >= fg.maxFog) foggers.splice(fi, 1);
      }
    }

    cx.restore();
    requestAnimationFrame(loop);
  }
  loop();
}

/* ---------- global crosshair ---------- */
if (window.matchMedia("(pointer:fine)").matches){
  var xhv=document.getElementById("xh-v"), xhh=document.getElementById("xh-h"), xhr=document.getElementById("xh-ring");
  if (!xhv){ xhv=document.createElement("div"); xhv.id="xh-v"; }
  if (!xhh){ xhh=document.createElement("div"); xhh.id="xh-h"; }
  if (!xhr){ xhr=document.createElement("div"); xhr.id="xh-ring"; }
  [xhv, xhh, xhr].forEach(function(el){
    if (el.parentNode !== document.body) document.body.appendChild(el);
  });
  window.addEventListener("mousemove", function(e){
    if (document.body.classList.contains("nav-open") || (e.target && e.target.closest && e.target.closest(".top-nav, .floating-dock, .navlinks, .ppc-consent"))){
      document.documentElement.classList.remove("has-crosshair");
      return;
    }
    xhv.style.left=e.clientX+"px"; xhh.style.top=e.clientY+"px";
    xhr.style.left=e.clientX+"px"; xhr.style.top=e.clientY+"px";
    document.documentElement.classList.add("has-crosshair");
  });
  document.addEventListener("mouseleave", function(){
    document.documentElement.classList.remove("has-crosshair");
  });
}

/* ---------- HUD clock ---------- */
var clock = document.getElementById("hud-clock");
if (clock){
  var tickClock = function(){
    var d=new Date();
    clock.textContent = String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0")+":"+String(d.getSeconds()).padStart(2,"0")+" LOCAL";
  };
  tickClock(); setInterval(tickClock,1000);
}

/* ---------- typewriter mission brief ---------- */
var briefEl = document.getElementById("brief-lines");
if (briefEl){
  var BRIEF = briefEl.dataset.lines ? JSON.parse(briefEl.dataset.lines) : [
    "OPERATION ......... PEST-FREE HOME",
    "COMMANDER ......... VET. SKYLER ROSE",
    "THEATER ........... WA / ID / OR",
    "RESPONSE .......... SAME-DAY SERVICE",
    "WARRANTY .......... 90 DAYS + FREE RE-TREATS",
    "COLLATERAL ........ FAMILY & PET SAFE WHEN DRY",
    "STATUS ............ >> GO FOR LAUNCH"
  ];
  if (reduced){
    briefEl.innerHTML = BRIEF.map(function(l){return '<div class="line">'+l+'</div>';}).join("");
  } else {
    var li=0, ci=0, cur=null;
    function typeStep(){
      if(li>=BRIEF.length){ var c=briefEl.querySelector(".caret"); if(c)c.remove(); return; }
      if(ci===0){ cur=document.createElement("div"); cur.className="line"; briefEl.appendChild(cur); }
      ci+=2; cur.textContent = BRIEF[li].slice(0,ci);
      if(ci>=BRIEF[li].length){ li++; ci=0; setTimeout(typeStep,240); } else setTimeout(typeStep,14);
    }
    briefEl.innerHTML='<span class="caret"></span>';
    setTimeout(typeStep,600);
  }
}

/* ---------- ticker ---------- */
var tick = document.getElementById("ticker-track");
if (tick && !tick.children.length){
  var CITIES = ["Spokane","Spokane Valley","Cheney","Liberty Lake","Airway Heights","Medical Lake","Deer Park","Mead","Coeur d'Alene","Post Falls","Hayden","Rathdrum","Hermiston","Milton-Freewater"];
  var seq = CITIES.map(function(c){return "<span><i>▸</i>"+c.toUpperCase()+" - NOW SERVING</span>";}).join("") + "<span><i>▸</i>SAME-DAY SERVICE - CALL (509) 471-5767</span>";
  tick.innerHTML = seq + seq;
}

/* ---------- FAQ accordion ---------- */
document.querySelectorAll(".faq-q").forEach(function(btn){
  btn.addEventListener("click", function(){
    var item = btn.closest(".faq-item");
    var ans = item.querySelector(".faq-a");
    var open = item.classList.toggle("open");
    ans.style.maxHeight = open ? ans.scrollHeight+"px" : "0";
  });
});

/* ---------- GSAP ---------- */
if (window.gsap && window.ScrollTrigger){
  gsap.registerPlugin(ScrollTrigger);

  if (!reduced && window.Lenis){
    var lenis = new Lenis({duration:1.15, smoothWheel:true});
    window.__lenis = lenis;
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(function(t){ lenis.raf(t*1000); });
    gsap.ticker.lagSmoothing(0);
  }

  /* progress bar */
  var prog = document.getElementById("progress");
  if (prog){
    gsap.to(prog,{scaleX:1,ease:"none",scrollTrigger:{trigger:document.body,start:"top top",end:"bottom bottom",scrub:.3}});
  }

  /* reveals */
  gsap.utils.toArray("[data-reveal]").forEach(function(el){
    gsap.to(el,{opacity:1,y:0,duration:.9,ease:"power3.out",scrollTrigger:{trigger:el,start:"top 90%",once:true}});
  });

  /* counters */
  gsap.utils.toArray("[data-count]").forEach(function(el){
    var target = parseInt(el.dataset.count,10);
    ScrollTrigger.create({trigger:el,start:"top 88%",once:true,onEnter:function(){
      gsap.to({v:0},{v:target,duration:1.6,ease:"power2.out",onUpdate:function(){ el.textContent=Math.round(this.targets()[0].v); }});
    }});
  });

  /* threat meters (home) */
  var threats = document.getElementById("threats");
  if (threats){
    ScrollTrigger.create({trigger:threats,start:"top 70%",once:true,onEnter:function(){
      document.querySelectorAll(".meter .fill").forEach(function(f,i){
        setTimeout(function(){ f.style.width=f.dataset.lvl+"%"; },200+i*90);
      });
    }});
  }

  /* horizontal threat scroll (home, desktop) */
  var track = document.getElementById("threat-track");
  if (track){
    var mm = gsap.matchMedia();
    mm.add("(min-width: 900px) and (prefers-reduced-motion: no-preference)", function(){
      var getScroll = function(){ return Math.max(0, track.scrollWidth - window.innerWidth + 60); };
      gsap.to(track,{x:function(){return -getScroll();},ease:"none",
        scrollTrigger:{trigger:"#threats",start:"top top",end:function(){return "+="+getScroll();},scrub:1,pin:true,anticipatePin:1,invalidateOnRefresh:true}});
    });
  }

  /* hero strike line */
  var strike = document.querySelector("#hero h1 .strike");
  if (strike){
    gsap.fromTo(strike,{opacity:0,x:-30},{opacity:1,x:0,duration:.8,delay:.3,ease:"power3.out"});
    ScrollTrigger.create({trigger:strike,start:"top 85%",once:true,onEnter:function(){
      var st=document.createElement("style");
      st.textContent="#hero h1 .strike::after{transform:scaleX(1)!important;transition:transform .5s .5s cubic-bezier(.2,.8,.2,1)}";
      document.head.appendChild(st);
    }});
  }

  ScrollTrigger.refresh();
} else {
  /* ---------- no-gsap fallback: content must NEVER stay hidden ----------
     If gsap or ScrollTrigger failed to load (CDN down, offline, blocked),
     reveal everything immediately so the page is never blank. */
  document.querySelectorAll("[data-reveal]").forEach(function (el) {
    el.style.opacity = "1";
    el.style.transform = "none";
  });
  document.querySelectorAll(".meter .fill").forEach(function (f) {
    if (f.dataset.lvl) f.style.width = f.dataset.lvl + "%";
  });
}
/* ---------- threat board carousel controls ---------- */
var threatTrack = document.getElementById("threat-track");
var threatPrev = document.getElementById("threat-prev");
var threatNext = document.getElementById("threat-next");
if (threatTrack && threatPrev && threatNext){
  threatPrev.addEventListener("click", function(){
    threatTrack.scrollBy({ left: -Math.max(320, threatTrack.clientWidth * 0.65), behavior: "smooth" });
  });
  threatNext.addEventListener("click", function(){
    threatTrack.scrollBy({ left: Math.max(320, threatTrack.clientWidth * 0.65), behavior: "smooth" });
  });
}

/* ---------- disable right-click ---------- */
document.addEventListener("contextmenu", function(e){ e.preventDefault(); });

/* ---------- signup plan pre-selection ---------- */
var planSel = document.getElementById("plan");
if (planSel){
  try {
    var qp = new URLSearchParams(window.location.search).get("plan");
    if (qp){
      for (var oi = 0; oi < planSel.options.length; oi++){
        if (planSel.options[oi].value === qp){ planSel.value = qp; break; }
      }
    }
  } catch(e){}
}

})();
