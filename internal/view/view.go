// Package view renders the public landing site: the shared page shell (SEO head,
// nav, footer) wrapping each page template. Customer, staff and admin
// dashboards are served by the AlphaFlux platform; this site links out to it.
package view

import (
	"bytes"
	"encoding/json"
	"fmt"
	"html/template"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/David2024patton/patriot-pest-go/internal/data"
	custommw "github.com/David2024patton/patriot-pest-go/internal/middleware"
)

// ---- Sign-in placeholder ---------------------------------------------
// The top-nav "Sign In" button is intentionally inert (a disabled span, not a
// link) until the AlphaFlux platform is ready to host accounts. When it is,
// replace the .signin-soon span in the nav with a real link and re-add the
// destination here.

// ---- FuncMap (stateless helpers; per-request values come in the data map) ----

var funcMap = template.FuncMap{
	"asset":  func(p string) string { return "/assets/" + p },
	"upper":  strings.ToUpper,
	"lower":  strings.ToLower,
	"ucfirst": func(s string) string {
		if s == "" {
			return s
		}
		return strings.ToUpper(s[:1]) + s[1:]
	},
	"p3": func(n int) string { return fmt.Sprintf("%03d", n) },
	"raw":  func(v any) template.HTML { return template.HTML(fmt.Sprintf("%v", v)) },
	// mask hides secrets in admin surfaces: first 4 + last 4 chars visible.
	"mask": func(v any) string {
		s := fmt.Sprintf("%v", v)
		if len(s) <= 10 {
			return "••••••"
		}
		return s[:4] + "••••••" + s[len(s)-4:]
	},
	// jld marshals a value to JSON-LD for a <script type="application/ld+json">
	// block. It must return template.JS, not template.HTML: html/template
	// treats script element contents as a JS context and re-escapes
	// template.HTML values into quoted JS strings (double-encoded JSON that
	// schema parsers cannot read). encoding/json already escapes <, >, and &
	// as unicode sequences, so a literal </script> in the data cannot break
	// out of the block.
	"jld":  func(v any) template.JS { b, _ := json.Marshal(v); return template.JS(string(b)) },
	"json": func(v any) template.HTML { b, _ := json.Marshal(v); return template.HTML(string(b)) },
	// date formats for published_at / created strings
	"dateMD": func(s string) string {
		t := parseDate(s)
		if t.IsZero() {
			return ""
		}
		return t.Format("Jan 2")
	},
	"dateMDY": func(s string) string {
		t := parseDate(s)
		if t.IsZero() {
			return ""
		}
		return t.Format("Jan 2, 2006")
	},
	"dateFM": func(s string) string {
		t := parseDate(s)
		if t.IsZero() {
			return ""
		}
		return t.Format("January 2, 2006")
	},
	"int": func(v any) int {
		switch x := v.(type) {
		case int:
			return x
		case float64:
			return int(x)
		}
		return 0
	},
	"sub":  func(a, b int) int { return a - b },
	"add":  func(a, b int) int { return a + b },
	"cityslug": data.CitySlug,
	"pestimg":  func(f string) string { return "/assets/img/pests/" + f },
	// Category-specific copy for the pest threat file (see pages_pest.go).
	"pestcopy": PestCopyFor,
	// Slug-specific copy (audit F5/F6); falls back to the category copy.
	"pestcopy2": pestCopyForSlug,
}

func parseDate(s string) time.Time {
	if s == "" {
		return time.Time{}
	}
	for _, l := range []string{"2006-01-02 15:04:05", "2006-01-02T15:04:05", "2006-01-02"} {
		if t, err := time.Parse(l, s); err == nil {
			return t
		}
	}
	return time.Time{}
}

// ---- layout + page templates ----

// The layout shell (from templates/layouts/main.php). .PageBody is the
// pre-rendered page-body HTML (see render); .Page names the active page.
const layoutHTML = `<!DOCTYPE html>
<html lang="en">
<head>
  {{template "analytics" .}}
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{{.Title}}</title>
  {{if .Description}}<meta name="description" content="{{.Description}}">{{end}}
  {{if .Keywords}}<meta name="keywords" content="{{.Keywords}}">{{end}}
  <meta name="robots" content="{{.Robots}}">
  <link rel="canonical" href="{{.Canonical}}">
  <link rel="manifest" href="/manifest.webmanifest">
  <meta name="theme-color" content="#1c2415">
  <link rel="apple-touch-icon" href="/assets/icons/apple-touch-icon.png">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Patriot Pest Control">
  <meta property="og:title" content="{{.Title}}">
  <meta property="og:description" content="{{.Description}}">
  <meta property="og:url" content="{{.Canonical}}">
  <meta property="og:image" content="{{.OGImage}}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="{{.Title}}">
  <meta name="twitter:description" content="{{.Description}}">
  {{range .JSONLD}}<script type="application/ld+json">{{jld .}}</script>
  {{end}}
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Black+Ops+One&family=Barlow:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/assets/styles.css?v=20261208-dock2">
  {{if .AppUI}}<link rel="stylesheet" href="/assets/admin.css">{{end}}
  <link rel="stylesheet" href="/assets/beacon.css">
  <link rel="stylesheet" href="/assets/pwa-install.css">
  <link rel="icon" href="/assets/img/pests/ants.jpg" type="image/jpeg">
</head>
<body{{if .BodyClass}} class="{{.BodyClass}}"{{end}}>

<nav class="top-nav" aria-label="Main navigation">
  <div class="top-nav-left">
    <button id="menu-btn" aria-label="Open menu" aria-expanded="false" aria-controls="navlinks">☰</button>
    <a class="brand" href="/"><span class="star">★</span> PATRIOT PEST CONTROL</a>
  </div>
  <span class="bug-counter" id="bug-count-top" aria-label="Bugs eliminated" title="Bugs eliminated"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/></svg><b class="bug-num">0</b></span>
  <div class="top-nav-right">
    <a class="top-game-btn" href="/#bugblaster-sec"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 12h4M8 10v4"/><path d="M15 13h.01M18 11h.01"/></svg> Play Game</a>
    <a class="nav-cta top-cta" href="{{.PhoneHref}}"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/></svg> {{.PhoneDisplay}}</a>
  </div>
</nav>
<div class="navlinks" id="navlinks">
    <a class="nl{{if eq .Page "home"}} active{{end}}" href="/"><span class="nl-name">Home</span><span class="nl-desc">Front page &amp; highlights</span></a>
    <a class="nl" href="/about"><span class="nl-name">About</span><span class="nl-desc">Our veteran-owned story</span></a>
    <a class="nl" href="/services"><span class="nl-name">Services</span><span class="nl-desc">Every pest we treat</span></a>
    <a class="nl" href="/prices"><span class="nl-name">Prices</span><span class="nl-desc">Plans &amp; honest pricing</span></a>
    <a class="nl" href="/service-areas"><span class="nl-name">Areas</span><span class="nl-desc">Towns &amp; cities we cover</span></a>
    <a class="nl" href="/blogs"><span class="nl-name">Blog</span><span class="nl-desc">Pest tips &amp; field guides</span></a>
    <a class="nl" href="/faqs"><span class="nl-name">FAQs</span><span class="nl-desc">Common questions, answered</span></a>
    <a class="nl" href="/contact"><span class="nl-name">Contact</span><span class="nl-desc">Get your free quote</span></a>
    <a class="nl" href="/#bugblaster-sec"><span class="nl-name"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 12h4M8 10v4"/><path d="M15 13h.01M18 11h.01"/></svg> Bug Blaster</span><span class="nl-desc">Play the bug bomb game</span></a>
    <a class="nl" href="/links"><span class="nl-name"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg> All Links</span><span class="nl-desc">Every page in one list</span></a>
    {{/* Sign In is intentionally inert until the AlphaFlux platform is ready. */}}
    <a class="nl" href="/signup"><span class="nl-name">Sign Up</span><span class="nl-desc">Pick a plan &amp; get started</span></a>
    <span class="nl signin-soon" aria-disabled="true" title="Online accounts are coming soon"><span class="nl-name">Sign In</span><span class="nl-desc">Accounts coming soon</span></span>
    <a class="nav-cta" href="{{.PhoneHref}}"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/></svg> {{.PhoneDisplay}}</a>
</div>
<div class="nav-scrim" aria-hidden="true"></div>
<div id="combo-banner" aria-live="polite"></div>

<main>
{{if and .Crumb (gt (len .Crumb) 1)}}
  <div class="wrap" style="padding-top:1.4rem">
    <nav class="crumb" aria-label="Breadcrumb">
      {{range $i, $c := .Crumb}}{{if $i}}<span class="sep">/</span> {{end}}{{if lt $i (sub (len $.Crumb) 1)}}<a href="{{index $c 1}}">{{index $c 0}}</a>{{else}}<span>{{index $c 0}}</span>{{end}}{{end}}
    </nav>
  </div>
{{end}}
{{.PageBody}}
</main>

<!-- Floating bottom dock (desktop & mobile) -->
<nav class="floating-dock" aria-label="Primary navigation">
  <a class="{{if eq .Page "home"}}active{{end}}" href="/">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>
    <span>Home</span>
  </a>
  <a class="{{if eq .Page "services"}}active{{end}}" href="/services">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
    <span>Services</span>
  </a>
  <a class="{{if eq .Page "prices"}}active{{end}}" href="/prices">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><circle cx="7" cy="7" r="1.5"/></svg>
    <span>Prices</span>
  </a>
  <a class="{{if eq .Page "areas"}}active{{end}}" href="/service-areas">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
    <span>Areas</span>
  </a>
  <a class="{{if eq .Page "contact"}}active{{end}}" href="/contact">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
    <span>Contact</span>
  </a>
  <button type="button" id="dock-menu-btn" aria-label="Open menu">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
    <span>More</span>
  </button>
  <span class="dock-bug-badge" id="bug-count-dock" aria-label="Bugs eliminated"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="7"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/></svg><b class="bug-num">0</b></span>
</nav>

<footer class="site-footer">
  <div class="wrap">
    <div class="foot-grid">
      <div>
        <div class="foot-brand"><span style="color:var(--orange)">★</span> PATRIOT PEST CONTROL</div>
        <p>Veteran-owned pest control for homes &amp; businesses across Washington, Idaho &amp; Oregon. Founded by U.S. Military Veteran Skyler Rose. Eco-friendly, family &amp; pet safe, 100% satisfaction guaranteed.</p>
      </div>
      <div>
        <h3>Quick Links</h3>
        <a href="/about">About Us</a><a href="/services">Services</a>
        <a href="/prices">Pricing</a><a href="/blogs">Blog</a>
        <a href="/faqs">FAQs</a><a href="/referral">Referral Program</a>
        <a href="/help">Help Center</a>
      </div>
      <div>
        <h3>Top Services</h3>
        <a href="/pest/ants">Ant Control</a><a href="/pest/termites">Termite Control</a>
        <a href="/pest/bed-bugs">Bed Bug Treatment</a><a href="/pest/rodents">Rodent Control</a>
        <a href="/pest/mosquitoes">Mosquito Control</a><a href="/pest/wasps">Wasp Removal</a>
      </div>
      <div>
        <h3>Contact</h3>
        <a href="{{.PhoneHref}}">{{.PhoneDisplay}} - {{.PhoneLabel}}</a>
        <a href="{{.OtherTel}}">{{.OtherDisplay}} - {{.OtherLabel}}</a>
        <a href="mailto:info@patriotpest.pro">info@patriotpest.pro</a>
        <a href="/contact">Deer Park, WA 99006, United States</a>
        <a href="/socials">Social Media</a>
      </div>
    </div>
    <div class="foot-bottom">
      <span>© {{.Year}} PATRIOT PEST CONTROL CO · ALL RIGHTS RESERVED</span>
      <span><a href="/privacy-policy">PRIVACY</a> · <a href="/terms-of-use">TERMS</a> · <a href="/sitemap">SITEMAP</a></span>
      <span><svg width="1.2em" height="1.2em" viewBox="0 0 24 24" style="vertical-align:-.22em" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="1.5" fill="#b31942"/><path d="M2 5.85h20M2 8.3h20M2 10.76h20M2 13.2h20M2 15.66h20M2 18.1h20" stroke="#fff" stroke-width="1.23"/><rect x="2" y="4" width="9" height="8.6" fill="#0a3161"/></svg> VETERAN-OWNED AMERICAN COMPANY</span>
    </div>
  </div>
</footer>

<script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/ScrollTrigger.min.js"></script>
<script src="/assets/main.js?v=20261208-dock2"></script>
{{if .Track}}<script src="/assets/js/tracker.js" defer></script>{{end}}
{{template "install-banner" .}}
<script src="/assets/pwa-install.js"></script>
{{if .AppUI}}
<!-- Phase 2: Global Command Bar (Ctrl+K) + SSE live feed HUD -->
<div id="cmdk-overlay" hidden>
  <div id="cmdk-box" role="dialog" aria-label="Command bar">
    <input id="cmdk-input" type="text" placeholder="Search customers, pests, pages…  (Esc to close)" autocomplete="off">
    <div id="cmdk-results"></div>
  </div>
</div>
<div id="hud-toasts" aria-live="polite"></div>
<style>
#cmdk-overlay{position:fixed;inset:0;background:rgba(10,14,7,.72);backdrop-filter:blur(3px);z-index:9999;display:flex;justify-content:center;padding-top:12vh}
#cmdk-overlay[hidden]{display:none}
#cmdk-box{width:min(640px,92vw);height:fit-content;background:var(--olive-900);border:1px solid var(--olive-700);border-radius:12px;box-shadow:0 24px 64px rgba(0,0,0,.5);overflow:hidden}
#cmdk-input{width:100%;padding:1rem 1.2rem;background:transparent;border:0;outline:0;color:var(--cream);font:600 1rem var(--body)}
#cmdk-results{max-height:52vh;overflow-y:auto;border-top:1px solid var(--olive-700)}
.cmdk-group{padding:.5rem 1.2rem .2rem;font:600 .6rem var(--mono);letter-spacing:.2em;color:var(--olive-300)}
.cmdk-item{display:block;padding:.55rem 1.2rem;color:var(--khaki);text-decoration:none;border-left:3px solid transparent}
.cmdk-item:hover,.cmdk-item.sel{background:var(--olive-800);color:var(--cream);border-left-color:var(--orange)}
.cmdk-item small{display:block;color:var(--olive-300);font-family:var(--mono);font-size:.66rem}
#hud-toasts{position:fixed;right:1rem;bottom:1rem;display:flex;flex-direction:column;gap:.5rem;z-index:9998}
.hud-toast{background:var(--olive-800);border:1px solid var(--olive-500);border-left:4px solid var(--orange);color:var(--cream);padding:.65rem .9rem;border-radius:8px;font-size:.82rem;box-shadow:0 8px 24px rgba(0,0,0,.4);animation:hudin .25s ease}
.hud-toast small{display:block;color:var(--olive-300);font-family:var(--mono)}
@keyframes hudin{from{opacity:0;transform:translateX(24px)}to{opacity:1;transform:none}}
</style>
<script>
(function () {
  var ov = document.getElementById('cmdk-overlay');
  var input = document.getElementById('cmdk-input');
  var results = document.getElementById('cmdk-results');
  var items = [], sel = 0, timer = null;

  function open() { ov.hidden = false; input.value = ''; results.innerHTML = ''; items = []; sel = 0; input.focus(); }
  function close() { ov.hidden = true; }

  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); ov.hidden ? open() : close(); }
    if (e.key === 'Escape' && !ov.hidden) close();
    if (!ov.hidden && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % (items.length || 1);
      items.forEach(function (el, i) { el.classList.toggle('sel', i === sel); });
    }
    if (!ov.hidden && e.key === 'Enter' && items[sel]) window.location = items[sel].href;
  });
  ov.addEventListener('click', function (e) { if (e.target === ov) close(); });

  function render(data) {
    results.innerHTML = ''; items = []; sel = 0;
    var groups = [['customers', 'CUSTOMERS'], ['pests', 'PESTS'], ['posts', 'BLOG'], ['pages', 'PAGES']];
    groups.forEach(function (g) {
      var list = data[g[0]] || [];
      if (!list.length) return;
      var h = document.createElement('div'); h.className = 'cmdk-group'; h.textContent = g[1];
      results.appendChild(h);
      list.forEach(function (row) {
        var a = document.createElement('a');
        a.className = 'cmdk-item';
        // Only http(s) or site-relative URLs: never let API data plant a javascript: href.
        if (typeof row.url === 'string' && /^(https?:|\/)/i.test(row.url)) a.href = row.url;
        var sp = document.createElement('span'); sp.textContent = row.title || '';
        a.appendChild(sp);
        if (row.sub) { var sm = document.createElement('small'); sm.textContent = row.sub; a.appendChild(sm); }
        results.appendChild(a); items.push(a);
      });
    });
    if (!items.length) {
      results.innerHTML = '<div class="cmdk-group">NO MATCHES</div>';
    } else {
      items[0].classList.add('sel');
    }
  }

  input.addEventListener('input', function () {
    clearTimeout(timer);
    var q = input.value.trim();
    if (!q) { results.innerHTML = ''; items = []; return; }
    timer = setTimeout(function () {
      fetch('/api/command?q=' + encodeURIComponent(q)).then(function (r) { return r.json(); }).then(render).catch(function () {});
    }, 180);
  });

  // SSE live feed HUD (staff surfaces).
  if (window.EventSource) {
    var es = new EventSource('/api/staff/events');
    function toast(ev) {
      var box = document.getElementById('hud-toasts');
      if (!box) return;
      var t = document.createElement('div');
      t.className = 'hud-toast';
      // textContent only: event text comes from the SSE stream and must never
      // be parsed as HTML.
      var meta = document.createElement('small');
      meta.textContent = (ev.at || '') + ' · ' + String(ev.type || 'info').toUpperCase();
      t.appendChild(meta);
      var body = document.createElement('div');
      body.textContent = ev.text || '';
      t.appendChild(body);
      box.appendChild(t);
      setTimeout(function () { t.remove(); }, 6000);
    }
    ['message', 'move', 'call', 'lead'].forEach(function (k) {
      es.addEventListener(k, function (e) { try { toast(JSON.parse(e.data)); } catch (_) {} });
    });
    es.onmessage = function (e) { try { toast(JSON.parse(e.data)); } catch (_) {} };
  }
})();
</script>
{{end}}
</body>
</html>
`

// Named sub-templates that must exist in the set.
const namedTemplates = `
{{define "analytics"}}{{if .AnalyticsOn}}
<style>
.ppc-consent{position:fixed;left:16px;right:16px;bottom:calc(92px + env(safe-area-inset-bottom));z-index:1120;background:#fff;color:#1c2415;border:2px solid #1c2415;border-radius:16px;box-shadow:0 14px 34px rgba(0,0,0,.28);padding:18px 20px;max-width:560px;margin:0 auto;font-family:inherit}
.ppc-consent-text{margin:0 0 12px;font-size:15px;line-height:1.5}
.ppc-consent-row{display:flex;gap:10px;flex-wrap:wrap}
.ppc-consent-accept{background:#1c2415;color:#fff;border:none;border-radius:999px;padding:11px 26px;font-weight:800;cursor:pointer}
.ppc-consent-decline{background:#fff;color:#1c2415;border:2px solid rgba(28,36,21,.35);border-radius:999px;padding:11px 26px;font-weight:800;cursor:pointer}
/* At widths where a fixed bottom nav bar is on screen (the classic bar
   up to 960px, the pop bar up to 760px), bottom:16px leaves the button
   row underneath that bar, where no tap can land. Float the banner just
   above the bar instead, the same lift the install banner uses.
   Desktop rendering is unchanged. */

</style>
<script>
/* Cookie consent gate (W3-10): every analytics loader on this site runs
   only after the visitor accepts. The choice is remembered in
   localStorage on the visitor device under ppc-consent-v1. Decline, or
   no choice yet, means no gtag, no Facebook pixel, and no Clarity. */
(function () {
  var KEY = "ppc-consent-v1";
  function choice() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function save(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }
  function loadAnalytics() {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { dataLayer.push(arguments); };
    gtag('js', new Date());
    {{if .GTag}}gtag('config', "{{.GTag}}", { 'send_page_view': true, 'anonymize_ip': true });{{end}}
    {{if .GAds}}gtag('config', "{{.GAds}}");{{end}}
    {{if .GTag}}var gt = document.createElement('script'); gt.async = true; gt.src = "https://www.googletagmanager.com/gtag/js?id={{.LoaderID}}"; document.head.appendChild(gt);{{end}}
    {{if .FBPixel}}!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
    fbq('init', "{{.FBPixel}}");
    fbq('track', 'PageView');{{end}}
    {{if .Clarity}}(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src='https://www.clarity.ms/tag/'+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,'clarity','script',"{{.Clarity}}");{{end}}
    document.querySelectorAll('a[href^="tel:"]').forEach(function (link) {
      link.addEventListener('click', function () {
        if (window.gtag) { gtag('event', 'phone_call', { 'event_category': 'engagement', 'event_label': 'Phone Click' }); }
        if (window.fbq) { fbq('track', 'Contact', { 'contact_method': 'phone' }); }
      });
    });
    document.querySelectorAll('a[href^="mailto:"]').forEach(function (link) {
      link.addEventListener('click', function () {
        if (window.fbq) { fbq('track', 'Contact', { 'contact_method': 'email' }); }
      });
    });
    document.querySelectorAll('[data-track]').forEach(function (el) {
      el.addEventListener('click', function () { if (window.gtag) { gtag('event', el.dataset.track, { 'event_category': 'engagement' }); } });
    });
  }
  var c = choice();
  if (c === "accepted") { loadAnalytics(); return; }
  if (c === "declined") { return; }
  function showBanner() {
    var bar = document.createElement('div');
    bar.className = 'ppc-consent'; bar.id = 'ppc-consent';
    bar.setAttribute('role', 'dialog'); bar.setAttribute('aria-label', 'Cookie choices');
    var txt = document.createElement('p'); txt.className = 'ppc-consent-text';
    txt.textContent = 'Patriot Pest Control uses cookies and tracking pixels to see how visitors use this site and to measure ads. No pixel runs until you say yes.';
    bar.appendChild(txt);
    var row = document.createElement('div'); row.className = 'ppc-consent-row';
    var a = document.createElement('button'); a.type = 'button'; a.className = 'ppc-consent-accept'; a.id = 'ppc-consent-accept'; a.textContent = 'Accept';
    var d = document.createElement('button'); d.type = 'button'; d.className = 'ppc-consent-decline'; d.id = 'ppc-consent-decline'; d.textContent = 'Decline';
    a.addEventListener('click', function () { save('accepted'); bar.remove(); loadAnalytics(); });
    d.addEventListener('click', function () { save('declined'); bar.remove(); });
    row.appendChild(a); row.appendChild(d); bar.appendChild(row);
    document.body.appendChild(bar);
  }
  if (document.body) { showBanner(); } else { document.addEventListener('DOMContentLoaded', showBanner); }
})();
</script>
{{end}}{{end}}
{{define "install-banner"}}
<div class="ppc-install" id="ppc-install-banner" role="dialog" aria-live="polite" aria-label="Install app">
  <div class="ppc-install-card">
    <img class="ppc-install-ico" src="/assets/icons/icon-192.png" alt="" width="48" height="48">
    <div class="ppc-install-copy">
      <span class="ppc-install-tag">APP</span>
      <strong>Install Patriot Pest</strong>
      <span>One tap adds it to your home screen for instant access.</span>
    </div>
    <div class="ppc-install-actions">
      <button type="button" class="ppc-install-btn" id="ppc-install-btn">Install</button>
      <button type="button" class="ppc-install-x" id="ppc-install-dismiss" aria-label="Dismiss install prompt">&times;</button>
    </div>
  </div>
</div>
{{end}}
`

// pageTemplates holds every marketing page body, keyed by the .Page name.
var pageTemplates = map[string]string{}

// RegisterPageTemplate defines a page body template by name.
func RegisterPageTemplate(name, content string) {
	pageTemplates[name] = "{{define \"" + name + "\"}}" + content + "{{end}}"
}

// compile builds the shared template set (layout + all pages + named parts).
// With pop=true it swaps the layout for the Pop UI layout (pop.patriotpest.pro).
func compile(popFlags ...bool) (*template.Template, error) {
	pop := len(popFlags) > 0 && popFlags[0]
	var b strings.Builder
	b.WriteString(namedTemplates)
	if pop {
		b.WriteString(layoutPopHTML)
	} else {
		b.WriteString(layoutHTML)
	}
	for _, t := range pageTemplates {
		b.WriteString("\n")
		b.WriteString(t)
	}
	return template.New("root").Funcs(funcMap).Parse(b.String())
}

// withBase merges base SEO/nav fields + phone into a data map for a page.
func withBase(r *http.Request, page, title, description, keywords string) map[string]any {
	ph := PhoneFor(r)
	robots := "index, follow, max-snippet:-1"
	if IsPopHost(r.Host) {
		// The Pop UI twin is a preview surface: keep it out of search indexes
		// so it never competes with the canonical site.
		robots = "noindex, nofollow"
	}
	d := map[string]any{
		"Page":         page,
		"Title":        title,
		"Description":  description,
		"Keywords":     keywords,
		"Robots":       robots,
		"Pop":          IsPopHost(r.Host),
		"Canonical":    canonical(r),
		"OGImage":      "https://www.patriotpest.pro/assets/img/og.png",
		"JSONLD":       []any{},
		// tel: links are wrapped in template.URL so Go 1.26's context-aware
		// href filter (http/https/mailto only) passes them through untouched.
		"PhoneDisplay": ph.Display,
		"PhoneHref":    template.URL(ph.Tel),
		"PhoneLabel":   ph.Label,
		"OtherDisplay": ph.Other.Display,
		"OtherTel":     template.URL("tel:" + ph.Other.Tel),
		"OtherLabel":   ph.Other.Label,
		"IsAZ":         ph.IsAZ,
		"Year":         time.Now().Year(),
		"IsAdmin":      false,
		"AppUI":        false,
		"BodyClass":    "",
		"Track":        true,
		"Crumb":        [][2]string{},
	}
	return d
}

// canonicalHosts are the only Host values trusted for canonical/OG URLs.
// Anything else (e.g. a forged Host header) falls back to the primary domain.
var canonicalHosts = map[string]bool{
	"patriotpest.pro":      true,
	"www.patriotpest.pro":  true,
	"go.patriotpest.pro":   true,
	"test.patriotpest.pro": true,
}

// canonical builds the absolute canonical URL for the current request.
func canonical(r *http.Request) string {
	host := strings.ToLower(r.Host)
	if !canonicalHosts[host] {
		host = "www.patriotpest.pro"
	}
	// The site is HTTPS-only; the scheme is never taken from the
	// client-supplied X-Forwarded-Proto header.
	scheme := "https"
	return scheme + "://" + host + r.URL.Path
}

// SiteBase returns the trusted absolute base URL (scheme + host) for the
// current request — used by robots.txt, sitemap.xml and llms.txt so they
// always advertise the real domain even under a forged Host header.
func SiteBase(r *http.Request) string {
	host := strings.ToLower(r.Host)
	if !canonicalHosts[host] {
		host = "www.patriotpest.pro"
	}
	// The site is HTTPS-only; the scheme is never taken from the
	// client-supplied X-Forwarded-Proto header.
	scheme := "https"
	return scheme + "://" + host
}

// render runs the layout for a page, merging page-specific data into base.
// Go 1.26's template parser only accepts static names in {{template ...}}, so
// the page body is rendered first via ExecuteTemplate and embedded as raw HTML.
func render(w http.ResponseWriter, r *http.Request, d map[string]any, status int) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	tpl, err := compile(IsPopHost(r.Host))
	if err != nil {
		slog.Error("template compile failed", "err", err.Error(), "request_id", requestIDOf(r))
		http.Error(w, "Internal Server Error", http.StatusInternalServerError)
		return
	}
	page, _ := d["Page"].(string)
	var buf bytes.Buffer
	if err := tpl.ExecuteTemplate(&buf, page, d); err != nil {
		slog.Error("template execute failed", "page", page, "err", err.Error(), "request_id", requestIDOf(r))
		http.Error(w, "Internal Server Error", http.StatusInternalServerError)
		return
	}
	d["PageBody"] = template.HTML(buf.String())
	if status != http.StatusOK {
		w.WriteHeader(status)
	}
	if err := tpl.Execute(w, d); err != nil {
		slog.Error("template layout exec failed", "page", page, "err", err.Error(), "request_id", requestIDOf(r))
	}
}

// requestIDOf pulls the request ID the middleware stashed in the context.
// It never touches the inbound header: RequestID is the only writer.
func requestIDOf(r *http.Request) string {
	return custommw.RequestIDFromContext(r.Context())
}
