/* Bug Blaster — Patriot Pest Control tactical arcade minigame.
 * Left-click / tap: instant precision shot.
 * Right-click / Space / F / FOGGER button: drop a fogger canister that lures
 * nearby bugs for 1.6s, then erupts into an expanding pest-eliminating fog cloud. */
(function () {
  "use strict";
  var canvas = document.getElementById("bugblaster");
  if (!canvas) return;
  var arena = canvas.closest(".bb-arena") || canvas.parentElement;
  var overlay = document.getElementById("bugblaster-start");
  var hud = document.getElementById("bugblaster-hud");
  var ctx = canvas.getContext("2d");

  var fogBtn = document.createElement("button");
  fogBtn.type = "button";
  fogBtn.className = "bb-fog-btn";
  fogBtn.textContent = "FOGGER (READY)";
  if (arena) arena.appendChild(fogBtn);

  var W = 0, H = 0, DPR = 1;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    var r = canvas.getBoundingClientRect();
    W = Math.max(280, Math.floor(r.width));
    H = Math.max(300, Math.floor(r.height));
    canvas.width = W * DPR;
    canvas.height = H * DPR;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  var bugs = [], foggers = [], shots = [], puffs = [], pops = [];
  var running = false, visible = true, last = 0, spawnT = 0;
  var kills = 0, score = 0, wave = 1, combo = 1, comboT = 0, shakeT = 0;
  var fogCooldown = 0, maxFogCd = 4.0, spawnMs = 900;
  var bestScore = parseInt(localStorage.getItem("ppc_bb_best") || "0", 10) || 0;
  var mousePos = { x: -999, y: -999 };
  var audioCtx = null;

  function playSfx(type) {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      var now = audioCtx.currentTime;
      if (type === "shot") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(360, now);
        osc.frequency.exponentialRampToValueAtTime(95, now + 0.08);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.start(now); osc.stop(now + 0.09);
      } else if (type === "die-ant") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(920, now);
        osc.frequency.exponentialRampToValueAtTime(1420, now + 0.05);
        osc.frequency.exponentialRampToValueAtTime(280, now + 0.16);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.start(now); osc.stop(now + 0.17);
      } else if (type === "die-roach") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(250, now);
        osc.frequency.exponentialRampToValueAtTime(72, now + 0.2);
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.start(now); osc.stop(now + 0.21);
      } else if (type === "die-spider") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(1080, now);
        osc.frequency.exponentialRampToValueAtTime(220, now + 0.22);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.start(now); osc.stop(now + 0.23);
      } else if (type === "tick3" || type === "tick2" || type === "tick1") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(type === "tick1" ? 880 : type === "tick2" ? 680 : 520, now);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.start(now); osc.stop(now + 0.07);
      } else if (type === "fog") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.exponentialRampToValueAtTime(48, now + 0.35);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.start(now); osc.stop(now + 0.36);
        var buf = audioCtx.createBuffer(1, audioCtx.sampleRate * 0.45, audioCtx.sampleRate);
        var ch = buf.getChannelData(0);
        for (var ni = 0; ni < ch.length; ni++) ch[ni] = (Math.random() * 2 - 1) * (1 - ni / ch.length);
        var ns = audioCtx.createBufferSource(); ns.buffer = buf;
        var ng = audioCtx.createGain();
        ng.gain.setValueAtTime(0.13, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        ns.connect(ng); ng.connect(audioCtx.destination);
        ns.start(now);
      } else if (type === "combo") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(523, now);
        osc.frequency.setValueAtTime(659, now + 0.06);
        osc.frequency.setValueAtTime(784, now + 0.12);
        gain.gain.setValueAtTime(0.13, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.start(now); osc.stop(now + 0.28);
      }
    } catch (e) {}
  }

  function rand(a, b) { return a + Math.random() * (b - a); }

  function updateHud() {
    if (score > bestScore) {
      bestScore = score;
      try { localStorage.setItem("ppc_bb_best", String(bestScore)); } catch (e) {}
    }
    if (hud) {
      hud.textContent = "WAVE " + wave + "  |  SCORE: " + score + "  |  KILLS: " + kills + "  |  BEST: " + bestScore;
    }
    if (fogCooldown > 0) {
      fogBtn.disabled = true;
      fogBtn.textContent = "FOGGER (" + fogCooldown.toFixed(1) + "s)";
    } else {
      fogBtn.disabled = false;
      fogBtn.textContent = "FOGGER (READY)";
    }
  }

  var SPECIES = ["ant", "roach", "spider"];
  function spawnBug() {
    if (bugs.length >= 34) return;
    var sp = SPECIES[Math.floor(Math.random() * SPECIES.length)];
    var edge = Math.floor(Math.random() * 4), x, y;
    if (edge === 0) { x = rand(0, W); y = -20; }
    else if (edge === 1) { x = W + 20; y = rand(0, H); }
    else if (edge === 2) { x = rand(0, W); y = H + 20; }
    else { x = -20; y = rand(0, H); }
    var tx = W / 2 + rand(-W / 3, W / 3), ty = H / 2 + rand(-H / 3, H / 3);
    var dx = tx - x, dy = ty - y, d = Math.hypot(dx, dy) || 1;
    var baseSpd = sp === "roach" ? rand(65, 98) : sp === "spider" ? rand(38, 60) : rand(45, 72);
    var spd = baseSpd * (1 + (wave - 1) * 0.12);
    bugs.push({
      sp: sp, x: x, y: y, vx: dx / d * spd, vy: dy / d * spd, spd: spd,
      size: sp === "roach" ? rand(15, 19) : sp === "spider" ? rand(14, 18) : rand(12, 16),
      hp: sp === "spider" ? 2 : 1,
      pts: sp === "spider" ? 35 : sp === "roach" ? 20 : 10,
      wob: rand(0, 6.28), dying: false, deathT: 0, alpha: 1
    });
  }

  function killBug(g, viaFog) {
    g.dying = true; g.deathT = 0;
    kills++;
    comboT = 2.2;
    var gained = g.pts * combo;
    score += gained;
    playSfx("die-" + (g.sp || "ant"));
    combo = Math.min(5, combo + 1);
    if (combo >= 3) playSfx("combo");
    pops.push({ x: g.x, y: g.y - 8, life: 0.75, maxLife: 0.75, txt: "+" + gained + (combo > 2 ? " x" + (combo - 1) : "") });
    for (var i = 0; i < (viaFog ? 6 : 10); i++) {
      var a = rand(0, 6.28), sp = rand(40, 160);
      puffs.push({ x: g.x, y: g.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: rand(2, 4.5), life: rand(0.25, 0.55), maxLife: 0.55, col: "#f4772e" });
    }
    var newWave = 1 + Math.floor(kills / 12);
    if (newWave > wave) {
      wave = newWave;
      spawnMs = Math.max(360, 900 - (wave - 1) * 70);
      pops.push({ x: W / 2 - 35, y: H / 2, life: 1.2, maxLife: 1.2, txt: "WAVE " + wave + "!" });
    }
    updateHud();
  }

  function shootAt(x, y) {
    playSfx("shot");
    shots.push({ x: x, y: y, life: 0.22, maxLife: 0.22 });
    var best = null, bestD = 36;
    for (var i = bugs.length - 1; i >= 0; i--) {
      var g = bugs[i];
      if (g.dying) continue;
      var d = Math.hypot(g.x - x, g.y - y);
      if (d <= bestD) { bestD = d; best = g; }
    }
    if (best) {
      best.hp--;
      if (best.hp <= 0) {
        killBug(best, false);
      } else {
        pops.push({ x: best.x, y: best.y - 8, life: 0.5, maxLife: 0.5, txt: "ARMOR HIT" });
      }
    }
  }

  function dropFogger(x, y) {
    if (fogCooldown > 0) return;
    fogCooldown = maxFogCd;
    foggers.push({ x: x, y: y, phase: "bait", t: 0, maxBait: 3.0, maxFog: 2.4, maxR: 135, fogKills: 0, lastSec: 4 });
    updateHud();
  }

  function drawBug(g, t) {
    ctx.save();
    ctx.globalAlpha = g.alpha;
    ctx.translate(g.x, g.y);
    ctx.rotate(Math.atan2(g.vy, g.vx) + (g.dying ? Math.PI : 0));
    var s = g.size, legSwing = Math.sin(t * 15 + g.wob) * s * 0.35;
    var pairs = g.sp === "spider" ? 4 : 3;
    ctx.strokeStyle = g.sp === "spider" ? "#d6cfa8" : "#e08e45";
    ctx.lineWidth = Math.max(1.3, s * 0.1);
    for (var l = 0; l < pairs; l++) {
      var lx = ((l / (pairs - 1)) - 0.5) * s * 0.9;
      var sw = legSwing * (l % 2 === 0 ? 1 : -1);
      ctx.beginPath(); ctx.moveTo(lx, -s * 0.25); ctx.lineTo(lx + sw, -s * 0.9); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(lx, s * 0.25); ctx.lineTo(lx - sw, s * 0.9); ctx.stroke();
    }
    ctx.fillStyle = g.dying ? "#4a3b28" : (g.sp === "roach" ? "#b85d22" : g.sp === "spider" ? "#2e3324" : "#c7843e");
    ctx.strokeStyle = g.dying ? "#6b5a3e" : "#f4bd78";
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(0, 0, s * 0.85, s * 0.52, 0, 0, 6.29); ctx.fill(); ctx.stroke();
    ctx.fillStyle = g.sp === "spider" ? "#f4772e" : "#f4bd78";
    ctx.beginPath(); ctx.arc(s * 0.78, 0, s * 0.28, 0, 6.29); ctx.fill();
    if (g.sp === "spider" && g.hp > 1 && !g.dying) {
      ctx.fillStyle = "#f4772e";
      ctx.beginPath(); ctx.arc(-s * 0.2, 0, s * 0.18, 0, 6.29); ctx.fill();
    }
    ctx.restore();
  }

  function step(dt, t) {
    spawnT += dt * 1000;
    if (spawnT >= spawnMs) { spawnT = 0; spawnBug(); }
    if (comboT > 0) { comboT -= dt; if (comboT <= 0) combo = 1; }
    if (shakeT > 0) shakeT = Math.max(0, shakeT - dt);
    if (fogCooldown > 0) {
      fogCooldown = Math.max(0, fogCooldown - dt);
      updateHud();
    }

    var i, j, g, fg;
    for (i = bugs.length - 1; i >= 0; i--) {
      g = bugs[i];
      if (g.dying) {
        g.deathT += dt;
        g.alpha = Math.max(0, 1 - g.deathT / 0.55);
        if (g.alpha <= 0) bugs.splice(i, 1);
        continue;
      }
      // Lure toward active bait fogger
      for (j = 0; j < foggers.length; j++) {
        fg = foggers[j];
        if (fg.phase === "bait") {
          var dx = fg.x - g.x, dy = fg.y - g.y, d = Math.hypot(dx, dy);
          if (d < 290 && d > 8) {
            g.vx += (dx / d * g.spd * 1.45 - g.vx) * Math.min(1, dt * 4);
            g.vy += (dy / d * g.spd * 1.45 - g.vy) * Math.min(1, dt * 4);
            break;
          }
        }
      }
      g.wob += dt * (g.sp === "roach" ? 6 : 3.2);
      g.x += (g.vx + Math.sin(g.wob) * 16) * dt;
      g.y += (g.vy + Math.cos(g.wob * 0.8) * 16) * dt;
      if (g.x < -45 || g.x > W + 45 || g.y < -45 || g.y > H + 45) bugs.splice(i, 1);
    }

    for (i = foggers.length - 1; i >= 0; i--) {
      fg = foggers[i];
      fg.t += dt;
      if (fg.phase === "bait" && fg.t >= fg.maxBait) {
        fg.phase = "fog"; fg.t = 0; shakeT = 0.22;
        playSfx("fog");
        for (j = 0; j < 26; j++) {
          var a = rand(0, 6.28), sp = rand(35, 130);
          puffs.push({ x: fg.x, y: fg.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: rand(16, 30), life: fg.maxFog * 0.9, maxLife: fg.maxFog, col: "rgba(220,234,200,0.28)" });
        }
      } else if (fg.phase === "fog") {
        var curR = fg.maxR * Math.min(1, 0.35 + (fg.t / fg.maxFog) * 0.9);
        for (j = bugs.length - 1; j >= 0; j--) {
          g = bugs[j];
          if (!g.dying && Math.hypot(g.x - fg.x, g.y - fg.y) <= curR) {
            fg.fogKills++;
            killBug(g, true);
          }
        }
        if (fg.t >= fg.maxFog) {
          if (fg.fogKills >= 3) pops.push({ x: fg.x - 36, y: fg.y - 20, life: 1.0, maxLife: 1.0, txt: "MEGA FOG x" + fg.fogKills + "!" });
          foggers.splice(i, 1);
        }
      }
    }

    for (i = shots.length - 1; i >= 0; i--) { shots[i].life -= dt; if (shots[i].life <= 0) shots.splice(i, 1); }
    for (i = puffs.length - 1; i >= 0; i--) {
      var p = puffs[i]; p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy *= 0.94;
      if (p.life <= 0) puffs.splice(i, 1);
    }
    for (i = pops.length - 1; i >= 0; i--) {
      var pp = pops[i]; pp.life -= dt; pp.y -= 28 * dt;
      if (pp.life <= 0) pops.splice(i, 1);
    }
  }

  function draw(t) {
    ctx.save();
    if (shakeT > 0) ctx.translate(rand(-4, 4), rand(-4, 4));
    ctx.clearRect(-10, -10, W + 20, H + 20);

    // Tactical radar grid
    ctx.strokeStyle = "rgba(138,122,90,0.14)"; ctx.lineWidth = 1;
    for (var gx = 0; gx <= W; gx += 44) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
    for (var gy = 0; gy <= H; gy += 44) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }

    var i;
    for (i = 0; i < bugs.length; i++) drawBug(bugs[i], t);

    for (i = 0; i < foggers.length; i++) {
      var fg = foggers[i];
      if (fg.phase === "bait") {
        var rem = Math.max(0, fg.maxBait - fg.t);
        var sec = Math.ceil(rem);
        if (sec > 0 && sec < (fg.lastSec || 4)) {
          fg.lastSec = sec;
          playSfx("tick" + sec);
        }
        var pFrac = fg.t / fg.maxBait;
        ctx.save();
        ctx.strokeStyle = "rgba(244,179,66,0.7)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(fg.x, fg.y, 16 + (fg.t * 52) % 46, 0, 6.29); ctx.stroke();
        ctx.strokeStyle = "#ffe08a"; ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.arc(fg.x, fg.y, 20, -Math.PI / 2, -Math.PI / 2 + (1 - pFrac) * 6.29); ctx.stroke();
        ctx.fillStyle = "#2b331d"; ctx.strokeStyle = "#f4772e"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(fg.x, fg.y, 14, 0, 6.29); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#fff7e6"; ctx.font = "700 14px IBM Plex Mono, monospace";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(String(Math.max(1, sec)), fg.x, fg.y + 1);
        ctx.restore();
      } else {
        var frac = fg.t / fg.maxFog, curR = fg.maxR * Math.min(1, 0.35 + frac * 0.9);
        ctx.save();
        ctx.strokeStyle = "rgba(244,119,46," + (1 - frac) * 0.75 + ")";
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(fg.x, fg.y, curR, 0, 6.29); ctx.stroke();
        ctx.restore();
      }
    }

    for (i = 0; i < puffs.length; i++) {
      var p = puffs[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.col;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fill();
      ctx.restore();
    }

    for (i = 0; i < shots.length; i++) {
      var sh = shots[i], sa = sh.life / sh.maxLife;
      ctx.save();
      ctx.strokeStyle = "rgba(244,119,46," + sa + ")";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sh.x, sh.y, 6 + (1 - sa) * 26, 0, 6.29); ctx.stroke();
      ctx.restore();
    }

    for (i = 0; i < pops.length; i++) {
      var pp = pops[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, pp.life / pp.maxLife);
      ctx.fillStyle = "#ffb35c";
      ctx.font = "700 13px IBM Plex Mono, monospace";
      ctx.fillText(pp.txt, pp.x, pp.y);
      ctx.restore();
    }
    if (combo >= 2 && comboT > 0) {
      ctx.save();
      var cLabel = combo >= 5 ? combo + " HIT! ULTRA FOG!" : combo === 4 ? "4 HIT! PEST SWEEP!" : combo === 3 ? "3 HIT! COMBO!" : "2 HIT COMBO!";
      ctx.font = "700 16px Black Ops One, IBM Plex Mono, sans-serif";
      ctx.textAlign = "right";
      ctx.fillStyle = "#ffe08a";
      ctx.fillText(cLabel, W - 18, 34);
      ctx.fillStyle = "rgba(244,119,46,0.35)";
      ctx.fillRect(W - 158, 42, 140, 5);
      ctx.fillStyle = "#f4772e";
      ctx.fillRect(W - 158, 42, 140 * Math.min(1, comboT / 2.2), 5);
      ctx.restore();
    }
    ctx.restore();
  }

  function loop(ts) {
    if (!running) return;
    requestAnimationFrame(loop);
    if (!visible || document.hidden) { last = ts; return; }
    var t = ts / 1000, dt = Math.min(0.05, (ts - last) / 1000 || 0.016);
    last = ts;
    step(dt, t);
    draw(t);
  }

  canvas.addEventListener("contextmenu", function (ev) { ev.preventDefault(); });
  canvas.addEventListener("mousemove", function (ev) {
    var r = canvas.getBoundingClientRect();
    mousePos.x = ev.clientX - r.left; mousePos.y = ev.clientY - r.top;
  });
  var bbLpTimer = null, bbLpX = 0, bbLpY = 0;
  function clearBbLp() { if (bbLpTimer) { clearTimeout(bbLpTimer); bbLpTimer = null; } }
  canvas.addEventListener("pointermove", function (ev) {
    if (bbLpTimer && (Math.abs(ev.clientX - bbLpX) > 16 || Math.abs(ev.clientY - bbLpY) > 16)) clearBbLp();
  });
  canvas.addEventListener("pointerup", clearBbLp);
  canvas.addEventListener("pointercancel", clearBbLp);
  canvas.addEventListener("pointerdown", function (ev) {
    if (!running) return;
    ev.preventDefault();
    var r = canvas.getBoundingClientRect();
    var x = ev.clientX - r.left, y = ev.clientY - r.top;
    if (ev.button === 2) {
      dropFogger(x, y);
    } else {
      shootAt(x, y);
      if (ev.pointerType === "touch") {
        clearBbLp();
        bbLpX = ev.clientX; bbLpY = ev.clientY;
        bbLpTimer = setTimeout(function () {
          bbLpTimer = null;
          dropFogger(x, y);
          if (navigator.vibrate) try { navigator.vibrate(25); } catch (err) {}
        }, 380);
      }
    }
  });

  fogBtn.addEventListener("click", function (ev) {
    ev.stopPropagation();
    if (!running) return;
    var fx = mousePos.x > 0 && mousePos.x < W ? mousePos.x : W / 2;
    var fy = mousePos.y > 0 && mousePos.y < H ? mousePos.y : H / 2;
    dropFogger(fx, fy);
  });

  document.addEventListener("keydown", function (ev) {
    if (!running || !visible) return;
    if (ev.code === "Space" || ev.key === "f" || ev.key === "F") {
      ev.preventDefault();
      var fx = mousePos.x > 0 && mousePos.x < W ? mousePos.x : W / 2;
      var fy = mousePos.y > 0 && mousePos.y < H ? mousePos.y : H / 2;
      dropFogger(fx, fy);
    }
  });

  new IntersectionObserver(function (entries) {
    visible = entries[0].isIntersecting;
  }, { threshold: 0.1 }).observe(canvas);

  window.addEventListener("resize", resize);
  resize();
  updateHud();

  if (overlay) {
    var btn = overlay.querySelector("button");
    if (btn) btn.addEventListener("click", function () {
      overlay.style.display = "none";
      running = true;
      last = performance.now();
      requestAnimationFrame(loop);
    });
  }
})();
