/* Cannabis Laws by State – single-page app. No build step required. */
(function () {
  "use strict";

  var REPO_URL = "https://github.com/Shandonzane/Legality-by-state";
  var ATLAS_URL = "https://cdn.jsdelivr.net/npm/us-atlas@3.0.1/states-albers-10m.json";

  var STATUS = {
    recreational: { label: "Recreational + medical", short: "Recreational", color: "#3a9a4b",
      desc: "Adults 21+ can legally possess and use cannabis. Medical use is also legal." },
    medical: { label: "Medical only", short: "Medical", color: "#3d7fc9",
      desc: "Full medical program for qualifying patients. Recreational use is illegal." },
    limited: { label: "Limited medical (low-THC / CBD)", short: "Limited", color: "#e0a23a",
      desc: "Only low-THC or CBD products for a narrow list of conditions. Most cannabis is illegal." },
    illegal: { label: "No medical program", short: "Illegal", color: "#c4564d",
      desc: "No state medical cannabis program. Cannabis is illegal (hemp-derived CBD may be sold)." }
  };
  var STATUS_ORDER = ["recreational", "medical", "limited", "illegal"];

  var HEMP = {
    banned:    { label: "Banned", color: "#c4564d", desc: "Delta-8 and similar converted hemp THC can't be sold." },
    licensed:  { label: "Licensed cannabis stores only", color: "#7a63c7", desc: "Only licensed marijuana businesses may sell intoxicating hemp THC." },
    regulated: { label: "Allowed with rules", color: "#e0a23a", desc: "Sold with age limits, licenses, testing or THC caps." },
    unclear:   { label: "Unclear", color: "#8b9097", desc: "State law doesn't clearly settle whether retail sales are allowed." },
    none:      { label: "No specific rule", color: "#b9bcc1", desc: "No state law specifically names delta-8." }
  };
  var HEMP_ORDER = ["banned", "licensed", "regulated", "unclear", "none"];

  // Equal-size tile layout [col, row]
  var TILES = {
    AK:[0,0], ME:[11,0],
    WI:[6,1], VT:[10,1], NH:[11,1],
    WA:[1,2], ID:[2,2], MT:[3,2], ND:[4,2], MN:[5,2], IL:[6,2], MI:[7,2], NY:[9,2], MA:[10,2],
    OR:[1,3], NV:[2,3], WY:[3,3], SD:[4,3], IA:[5,3], IN:[6,3], OH:[7,3], PA:[8,3], NJ:[9,3], CT:[10,3], RI:[11,3],
    CA:[1,4], UT:[2,4], CO:[3,4], NE:[4,4], MO:[5,4], KY:[6,4], WV:[7,4], VA:[8,4], MD:[9,4], DE:[10,4],
    AZ:[2,5], NM:[3,5], KS:[4,5], AR:[5,5], TN:[6,5], NC:[7,5], SC:[8,5], DC:[9,5],
    OK:[4,6], LA:[5,6], MS:[6,6], AL:[7,6], GA:[8,6],
    HI:[0,7], TX:[4,7], FL:[9,7]
  };

  var FIPS = {
    "01":"AL","02":"AK","04":"AZ","05":"AR","06":"CA","08":"CO","09":"CT","10":"DE","11":"DC","12":"FL",
    "13":"GA","15":"HI","16":"ID","17":"IL","18":"IN","19":"IA","20":"KS","21":"KY","22":"LA","23":"ME",
    "24":"MD","25":"MA","26":"MI","27":"MN","28":"MS","29":"MO","30":"MT","31":"NE","32":"NV","33":"NH",
    "34":"NJ","35":"NM","36":"NY","37":"NC","38":"ND","39":"OH","40":"OK","41":"OR","42":"PA","44":"RI",
    "45":"SC","46":"SD","47":"TN","48":"TX","49":"UT","50":"VT","51":"VA","53":"WA","54":"WV","55":"WI","56":"WY"
  };

  var app = document.getElementById("app");
  var state = { index: null, byCode: {}, cache: {}, atlas: null, atlasFailed: false,
    view: readPref("view", "map"), filter: null, search: "" };

  document.getElementById("issue-link").href = REPO_URL + "/issues/new";

  // ---------- helpers ----------
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c];
    });
  }
  function readPref(k, d) { try { return localStorage.getItem("clbs-" + k) || d; } catch (e) { return d; } }
  function writePref(k, v) { try { localStorage.setItem("clbs-" + k, v); } catch (e) {} }
  function fmtDate(iso) {
    if (!iso) return "";
    var p = String(iso).split("-");
    var months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
    if (p.length === 1) return p[0];
    if (p.length === 2) return months[+p[1] - 1] + " " + p[0];
    return months[+p[1] - 1] + " " + (+p[2]) + ", " + p[0];
  }
  function getJSON(url) {
    return fetch(url, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error(url + " → HTTP " + r.status);
      return r.json();
    });
  }
  function badge(status) {
    var s = STATUS[status];
    return '<span class="badge" style="--c:' + s.color + '">' + esc(s.label) + "</span>";
  }
  function decrimBadge() {
    return '<span class="badge badge-outline" title="Possessing a small amount is a civil fine, not a crime">Decriminalized</span>';
  }

  // ---------- federal rulings box ----------
  var federalPromise = null;
  function loadFederal() {
    if (!federalPromise) federalPromise = getJSON("data/federal.json").catch(function () { federalPromise = null; return null; });
    return federalPromise;
  }
  function rulingStatus(r) {
    var today = new Date().toISOString().slice(0, 10);
    if (r.status === "pending") return { cls: "pending", label: "Pending" };
    if (String(r.date).length >= 10 && r.date > today) return { cls: "upcoming", label: "Upcoming" };
    return { cls: "in-effect", label: "In effect" };
  }
  function rulingsBox(f, compact) {
    if (!f || !f.rulings) return "";
    return '<section class="rulings' + (compact ? " compact" : "") + '" aria-label="Federal rulings">' +
      '<div class="rulings-head"><h2>Federal rulings &amp; changes</h2>' +
      '<a href="#/federal">How federal law works →</a></div>' +
      (compact ? '<p class="small muted">These federal rules apply in every state, including this one.</p>' : "") +
      '<ul>' + f.rulings.map(function (r) {
        var st = rulingStatus(r);
        return '<li><div class="ruling-top"><span class="chip chip-' + st.cls + '">' + esc(st.label) + "</span>" +
          '<span class="ruling-date">' + esc(fmtDate(r.date)) + "</span></div>" +
          "<h3>" + esc(r.title) + "</h3>" + (compact ? "" : "<p>" + esc(r.text) + "</p>") +
          (r.source ? '<a class="small" href="' + esc(r.source.url) + '" target="_blank" rel="noopener">Source: ' + esc(r.source.name) + "</a>" : "") +
          "</li>";
      }).join("") + "</ul>" +
      '<p class="small muted">Cannabis is still illegal on federal land and across state lines, even between two legal states. Last checked ' + esc(fmtDate(f.lastVerified)) + ".</p></section>";
  }

  function fedPanel(f, compact) {
    if (!f || !f.rulings) return "";
    var upcoming = f.rulings.filter(function (r) { return rulingStatus(r).cls !== "in-effect"; }).length;
    return '<details class="fed-panel" id="fed-panel"><summary><span class="fed-dot" aria-hidden="true"></span>Federal rulings &amp; changes' +
      '<span class="count">' + f.rulings.length + " updates" + (upcoming ? " · " + upcoming + " coming up" : "") + "</span></summary>" +
      rulingsBox(f, compact) + '<p class="small" style="margin:0 14px 12px"><a href="#/federal">How federal law works →</a></p></details>';
  }
  function fillRulings(compact) {
    loadFederal().then(function (f) {
      var slot = document.getElementById("rulings-slot");
      if (slot && f) slot.innerHTML = fedPanel(f, compact);
    });
  }
  function openFedPanel() {
    var d = document.getElementById("fed-panel");
    if (d) { d.open = true; d.scrollIntoView({ behavior: "smooth", block: "center" }); return true; }
    return false;
  }

  // ---------- federal ribbon ----------
  function renderRibbon() {
    var el = document.getElementById("ribbon");
    if (!el) return;
    loadFederal().then(function (f) {
      if (!f || !f.rulings) return;
      var items = f.rulings.map(function (r) {
        var st = rulingStatus(r);
        return '<a href="#/federal" data-ribbon><span class="chip chip-' + st.cls + '">' + esc(st.label) + "</span>" +
          '<span class="r-date">' + esc(fmtDate(r.date)) + '</span><span class="r-title">' + esc(r.title) + "</span></a>";
      }).join("");
      el.innerHTML = '<div class="ribbon" role="region" aria-label="Federal updates">' +
        '<button class="ribbon-label" type="button" aria-label="Show federal updates">Federal updates</button>' +
        '<div class="ribbon-track"><div class="ribbon-items">' + items + '<span aria-hidden="true" style="display:contents">' + items.replace(/<a /g, '<a tabindex="-1" ') + "</span></div></div></div>";
      el.querySelector(".ribbon-label").addEventListener("click", function () {
        if (!openFedPanel()) location.hash = "#/federal";
      });
    });
  }

  // ---------- data ----------
  function loadIndex() {
    if (state.index) return Promise.resolve(state.index);
    return getJSON("data/index.json").then(function (d) {
      state.index = d;
      d.states.forEach(function (s) { state.byCode[s.code] = s; });
      return d;
    });
  }
  function loadState(code) {
    if (state.cache[code]) return Promise.resolve(state.cache[code]);
    return getJSON("data/states/" + code + ".json").then(function (d) { state.cache[code] = d; return d; });
  }
  function loadAtlas() {
    if (state.atlas || state.atlasFailed) return Promise.resolve(state.atlas);
    return getJSON(ATLAS_URL).then(function (topo) {
      state.atlas = topoFeatures(topo, "states");
      return state.atlas;
    }).catch(function () { state.atlasFailed = true; return null; });
  }

  // ---------- router ----------
  function route() {
    var h = location.hash.replace(/^#\/?/, "");
    var parts = h.split("/").filter(Boolean);
    window.scrollTo(0, 0);
    if (parts[0] === "state" && parts[1]) return renderState(parts[1].toUpperCase(), parts[2] === "history" ? "history" : "laws");
    if (parts[0] === "federal") return renderFederal();
    if (parts[0] === "about") return renderAbout();
    if (parts[0] === "thc") return renderThc();
    return renderHome();
  }
  window.addEventListener("hashchange", route);

  function fail(err) {
    app.innerHTML = '<div class="error"><h2>Something went wrong</h2><p>' + esc(err.message) +
      '</p><p class="muted">If you opened <code>index.html</code> directly from your computer, your browser may block the data files. ' +
      'Run a local web server instead (see the README), or view the site on GitHub Pages.</p></div>';
  }

  // ---------- home ----------
  function renderHome() {
    document.title = "Cannabis Laws by State – Interactive Map";
    loadIndex().then(function (idx) {
      var counts = {};
      STATUS_ORDER.forEach(function (k) { counts[k] = 0; });
      var decrim = 0;
      idx.states.forEach(function (s) { counts[s.status]++; if (s.decriminalized) decrim++; });

      app.innerHTML =
        '<section class="hero">' +
          '<h1>Where is cannabis legal?</h1>' +
          '<p class="lede">Tap or click any state to see its current marijuana laws in plain language, ' +
          'the official statutes, and how legalization happened there.</p>' +
          '<p class="muted small">Information last updated ' + esc(fmtDate(idx.updated)) + '. 50 states + Washington, DC.</p>' +
        '</section>' +
        '<section class="map-card">' +
          '<div class="map-toolbar">' +
            '<div class="legend" role="group" aria-label="Filter by status">' +
              STATUS_ORDER.map(function (k) {
                return '<button class="legend-item' + (state.filter === k ? " active" : "") + '" data-filter="' + k + '" aria-pressed="' + (state.filter === k) + '" title="' + esc(STATUS[k].desc) + '">' +
                  '<span class="swatch" style="background:' + STATUS[k].color + '"></span>' +
                  '<span>' + esc(STATUS[k].label) + '</span><span class="count">' + counts[k] + '</span></button>';
              }).join("") +
              '<button class="legend-item' + (state.filter === "decrim" ? " active" : "") + '" data-filter="decrim" aria-pressed="' + (state.filter === "decrim") + '" title="Not legal, but small amounts bring a fine instead of jail">' +
                '<span class="swatch swatch-stripe"></span><span>Decriminalized (not legal)</span><span class="count">' + decrim + '</span></button>' +
            '</div>' +
            '<div class="view-toggle" role="group" aria-label="Map style">' +
              '<button data-view="map" aria-pressed="' + (state.view === "map") + '">Map</button>' +
              '<button data-view="tiles" aria-pressed="' + (state.view === "tiles") + '">Tiles</button>' +
            '</div>' +
          '</div>' +
          '<div id="map" class="map-wrap" aria-label="Map of the United States"></div>' +
          '<div id="tooltip" class="tooltip" role="status" hidden></div>' +
        '</section>' +
        '<div id="rulings-slot"></div>' +
        '<section class="nation" id="nation" aria-labelledby="nation-h"><h2 id="nation-h">Where the country stands</h2>' +
          '<p class="muted small">How many states allow cannabis, how many people live in them, and how fast that has changed.</p><div id="nation-body"><p class="muted">Loading…</p></div></section>' +
        '<section class="list-card">' +
          '<div class="list-head"><h2>All states</h2>' +
          '<input id="search" type="search" placeholder="Search states…" aria-label="Search states" value="' + esc(state.search) + '"></div>' +
          '<div id="list"></div>' +
        '</section>';

      app.querySelectorAll("[data-filter]").forEach(function (b) {
        b.addEventListener("click", function () {
          var f = b.getAttribute("data-filter");
          state.filter = state.filter === f ? null : f;
          renderHome();
        });
      });
      app.querySelectorAll("[data-view]").forEach(function (b) {
        b.addEventListener("click", function () {
          state.view = b.getAttribute("data-view");
          writePref("view", state.view);
          app.querySelectorAll("[data-view]").forEach(function (x) { x.setAttribute("aria-pressed", x === b); });
          drawMap();
        });
      });
      var search = document.getElementById("search");
      search.addEventListener("input", function () { state.search = search.value; drawList(); });

      drawMap();
      drawList();
      fillRulings(false);
      drawNation();
    }).catch(fail);
  }

  function matchesFilter(s) {
    if (!state.filter) return true;
    if (state.filter === "decrim") return !!s.decriminalized;
    return s.status === state.filter;
  }

  function svgDefs() {
    return '<defs><pattern id="stripes" patternUnits="userSpaceOnUse" width="7" height="7" patternTransform="rotate(45)">' +
      '<rect width="7" height="7" fill="transparent"/><line x1="0" y1="0" x2="0" y2="7" stroke="rgba(255,255,255,.75)" stroke-width="2.4"/></pattern></defs>';
  }

  function drawMap() {
    var el = document.getElementById("map");
    if (!el) return;
    if (state.view === "tiles") return drawTiles(el);
    el.innerHTML = '<p class="muted map-loading">Loading map…</p>';
    loadAtlas().then(function (features) {
      if (!document.getElementById("map")) return;
      if (!features) {
        el.innerHTML = '<p class="notice">The geographic map could not load (it comes from cdn.jsdelivr.net). Showing the tile view instead.</p>';
        var d = document.createElement("div"); el.appendChild(d); drawTiles(d, true); return;
      }
      var path = d3.geoPath();
      var svg = '<svg viewBox="0 0 975 610" class="us-map" role="img" aria-label="Color-coded map of state cannabis laws">' + svgDefs();
      features.forEach(function (f) {
        var code = FIPS[f.id]; var s = state.byCode[code]; if (!s) return;
        var d = path(f);
        var dim = matchesFilter(s) ? "" : " dim";
        svg += '<g class="state' + dim + '" data-code="' + code + '" tabindex="0" role="link" aria-label="' + esc(s.name + ": " + STATUS[s.status].label + (s.decriminalized ? ", decriminalized" : "")) + '">' +
          '<path d="' + d + '" fill="' + STATUS[s.status].color + '"/>' +
          (s.decriminalized ? '<path d="' + d + '" fill="url(#stripes)" class="stripe"/>' : "") +
          '</g>';
      });
      // DC is too small to click on the map, so add a marker
      var dc = state.byCode.DC;
      if (dc) {
        svg += '<g class="state dc-marker' + (matchesFilter(dc) ? "" : " dim") + '" data-code="DC" tabindex="0" role="link" aria-label="Washington, DC: ' + esc(STATUS[dc.status].label) + '">' +
          '<line x1="805" y1="243" x2="842" y2="268" stroke="#666" stroke-width="1"/>' +
          '<circle cx="848" cy="272" r="9" fill="' + STATUS[dc.status].color + '" stroke="#fff" stroke-width="2"/>' +
          '<text x="862" y="277" class="dc-label">DC</text></g>';
      }
      svg += "</svg>";
      el.innerHTML = svg;
      bindStates(el);
    });
  }

  function drawTiles(el, keep) {
    var size = 56, gap = 4, cols = 12, rows = 8;
    var W = cols * (size + gap), H = rows * (size + gap);
    var svg = '<svg viewBox="0 0 ' + W + " " + H + '" class="tile-map" role="img" aria-label="Tile map of state cannabis laws">' + svgDefs();
    Object.keys(TILES).forEach(function (code) {
      var s = state.byCode[code]; if (!s) return;
      var x = TILES[code][0] * (size + gap), y = TILES[code][1] * (size + gap);
      svg += '<g class="state' + (matchesFilter(s) ? "" : " dim") + '" data-code="' + code + '" tabindex="0" role="link" aria-label="' + esc(s.name + ": " + STATUS[s.status].label + (s.decriminalized ? ", decriminalized" : "")) + '">' +
        '<rect x="' + x + '" y="' + y + '" width="' + size + '" height="' + size + '" rx="7" fill="' + STATUS[s.status].color + '"/>' +
        (s.decriminalized ? '<rect x="' + x + '" y="' + y + '" width="' + size + '" height="' + size + '" rx="7" fill="url(#stripes)" class="stripe"/>' : "") +
        '<text x="' + (x + size / 2) + '" y="' + (y + size / 2 + 6) + '" text-anchor="middle" class="tile-label">' + code + "</text></g>";
    });
    svg += "</svg>";
    if (keep) el.innerHTML = svg; else el.innerHTML = svg;
    bindStates(el);
  }

  function bindStates(el) {
    var tip = document.getElementById("tooltip");
    el.querySelectorAll(".state").forEach(function (g) {
      var code = g.getAttribute("data-code");
      var s = state.byCode[code];
      function go() { location.hash = "#/state/" + code; }
      g.addEventListener("click", go);
      g.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
      g.addEventListener("mousemove", function (e) {
        tip.hidden = false;
        tip.innerHTML = "<strong>" + esc(s.name) + "</strong><br>" + esc(STATUS[s.status].label) +
          (s.decriminalized ? "<br><em>Small amounts decriminalized</em>" : "") +
          (s.headline ? '<br><span class="muted">' + esc(s.headline) + "</span>" : "");
        var r = el.parentNode.getBoundingClientRect();
        var x = e.clientX - r.left + 14, y = e.clientY - r.top + 14;
        if (x + 260 > r.width) x = e.clientX - r.left - 270;
        tip.style.left = x + "px"; tip.style.top = y + "px";
      });
      g.addEventListener("mouseleave", function () { tip.hidden = true; });
    });
  }

  function drawList() {
    var el = document.getElementById("list"); if (!el) return;
    var q = state.search.trim().toLowerCase();
    var rows = state.index.states.filter(function (s) {
      return matchesFilter(s) && (!q || s.name.toLowerCase().indexOf(q) >= 0 || s.code.toLowerCase() === q);
    });
    if (!rows.length) { el.innerHTML = '<p class="muted">No states match.</p>'; return; }
    el.innerHTML = '<ul class="state-list">' + rows.map(function (s) {
      return '<li><a href="#/state/' + s.code + '">' +
        '<span class="dot" style="background:' + STATUS[s.status].color + '"></span>' +
        '<span class="name">' + esc(s.name) + '</span>' +
        '<span class="meta">' + esc(STATUS[s.status].short) + (s.decriminalized ? " · decriminalized" : "") + "</span>" +
        '<span class="headline">' + esc(s.headline || "") + "</span></a></li>";
    }).join("") + "</ul>";
  }

  // ---------- national picture ----------
  var nationalPromise = null;
  function loadNational() {
    if (!nationalPromise) nationalPromise = getJSON("data/national.json").catch(function () { nationalPromise = null; return null; });
    return nationalPromise;
  }
  function listJoin(a) { return a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; }
  function pct(n, d) { return d ? Math.round((n / d) * 1000) / 10 : 0; }
  function fmtPct(v) { return (Math.round(v) === v ? v : v.toFixed(1)) + "%"; }

  function stackBar(parts, total, unit) {
    return '<div class="stackbar" role="img" aria-label="' + esc(parts.map(function (p) { return p.label + " " + fmtPct(pct(p.value, total)); }).join(", ")) + '">' +
      parts.filter(function (p) { return p.value > 0; }).map(function (p) {
        return '<span data-tip="' + esc("<strong>" + p.label + "</strong><br>" + fmtPct(pct(p.value, total)) + " · " + p.display) + '" style="flex:' + p.value + ";background:" + p.color + '"></span>';
      }).join("") + "</div>" +
      '<div class="stack-legend">' + parts.map(function (p) {
        return '<span><i class="swatch" style="background:' + p.color + '"></i>' + esc(p.short || p.label) + " <b>" + fmtPct(pct(p.value, total)) + "</b></span>";
      }).join("") + "</div>";
  }

  // simple multi-series line chart with end labels and a hover crosshair
  function lineChart(el, cfg) {
    var W = 400, H = 230, m = { t: 14, r: 100, b: 28, l: 38 };
    var xs = cfg.x, n = xs.length, ymax = cfg.ymax;
    function X(i) { return m.l + (i / (n - 1)) * (W - m.l - m.r); }
    function Y(v) { return m.t + (1 - v / ymax) * (H - m.t - m.b); }
    var svg = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(cfg.label) + '">';
    svg += '<g class="grid">' + cfg.ticks.map(function (v) { return '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y(v) + '" y2="' + Y(v) + '"/>'; }).join("") + "</g>";
    svg += '<g class="axis">' + cfg.ticks.map(function (v) { return '<text x="' + (m.l - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + v + (cfg.suffix || "") + "</text>"; }).join("");
    xs.forEach(function (x, i) { if (cfg.xTicks.indexOf(x) >= 0) svg += '<text x="' + X(i) + '" y="' + (H - 6) + '" text-anchor="middle">' + x + "</text>"; });
    svg += "</g>";
    var ends = [];
    cfg.series.forEach(function (s) {
      var d = s.values.map(function (v, i) { return (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1); }).join("");
      svg += '<path d="' + d + '" fill="none" stroke="' + s.color + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
      ends.push({ y: Y(s.values[n - 1]), s: s });
    });
    // keep end labels apart
    ends.sort(function (a, b) { return a.y - b.y; });
    for (var k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 34) ends[k].y = ends[k - 1].y + 34;
    ends.forEach(function (e) {
      var v = e.s.values[n - 1];
      svg += '<circle cx="' + X(n - 1) + '" cy="' + Y(v) + '" r="4" fill="' + e.s.color + '" stroke="#fff" stroke-width="2"/>';
      svg += '<text x="' + (X(n - 1) + 10) + '" y="' + (e.y - 2) + '" font-size="14" font-weight="700" fill="#26302b">' + v + (cfg.suffix || "") + "</text>";
      svg += '<text x="' + (X(n - 1) + 10) + '" y="' + (e.y + 13) + '" font-size="12" fill="#69736e">' + esc(e.s.name) + "</text>";
    });
    svg += '<line class="xhair" x1="0" x2="0" y1="' + m.t + '" y2="' + (H - m.b) + '" stroke="#9aa19d" stroke-dasharray="3 3" visibility="hidden"/>';
    svg += '<rect x="' + m.l + '" y="' + m.t + '" width="' + (W - m.l - m.r) + '" height="' + (H - m.t - m.b) + '" fill="transparent" class="hit"/>';
    svg += "</svg>";
    el.innerHTML = svg + '<div class="chart-tip" hidden></div>';
    var s = el.querySelector("svg"), hit = el.querySelector(".hit"), xh = el.querySelector(".xhair"), tip = el.querySelector(".chart-tip");
    function show(ev) {
      var r = s.getBoundingClientRect(); var px = (ev.clientX - r.left) * (W / r.width);
      var i = Math.max(0, Math.min(n - 1, Math.round((px - m.l) / (W - m.l - m.r) * (n - 1))));
      xh.setAttribute("x1", X(i)); xh.setAttribute("x2", X(i)); xh.setAttribute("visibility", "visible");
      tip.hidden = false;
      tip.innerHTML = "<strong>" + xs[i] + "</strong><br>" + cfg.series.map(function (sr) {
        return '<i class="swatch" style="background:' + sr.color + ';width:10px;height:10px"></i> ' + esc(sr.name) + ": <b>" + sr.values[i] + (cfg.suffix || "") + "</b>";
      }).join("<br>") + (cfg.note && cfg.note[xs[i]] ? '<br><span class="muted">' + esc(cfg.note[xs[i]]) + "</span>" : "");
      var left = X(i) / W * r.width + 12; if (left + 200 > r.width) left = X(i) / W * r.width - 210;
      tip.style.left = left + "px"; tip.style.top = "8px";
    }
    hit.addEventListener("mousemove", show);
    hit.addEventListener("mouseleave", function () { tip.hidden = true; xh.setAttribute("visibility", "hidden"); });
  }

  function bindTips(root) {
    var tip = root.querySelector(".chart-tip.shared");
    root.querySelectorAll("[data-tip]").forEach(function (seg) {
      seg.addEventListener("mousemove", function (e) {
        var r = root.getBoundingClientRect();
        tip.hidden = false; tip.innerHTML = seg.getAttribute("data-tip");
        var x = e.clientX - r.left + 12; if (x + 220 > r.width) x = e.clientX - r.left - 220;
        tip.style.left = x + "px"; tip.style.top = (e.clientY - r.top + 14) + "px";
      });
      seg.addEventListener("mouseleave", function () { tip.hidden = true; });
    });
  }

  function drawNation() {
    var body = document.getElementById("nation-body"); if (!body) return;
    loadNational().then(function (nat) {
      if (!nat || !document.getElementById("nation-body")) { body.innerHTML = '<p class="muted">Could not load the national figures.</p>'; return; }
      var idx = state.index, N = nat.states, year = +String(idx.updated).slice(0, 4);
      var totalPop = 0, byStatus = {}, popBy = {};
      STATUS_ORDER.forEach(function (k) { byStatus[k] = 0; popBy[k] = 0; });
      idx.states.forEach(function (s) { var p = (N[s.code] || {}).pop || 0; totalPop += p; byStatus[s.status]++; popBy[s.status] += p; });
      var legalPop = popBy.recreational + popBy.medical;
      var changed = idx.states.filter(function (s) { return s.changesThisYear > 0; }).length;
      var pending = idx.states.filter(function (s) { return s.pending; }).length;
      var recYears = idx.states.map(function (s) { return (N[s.code] || {}).recreational; }).filter(Boolean);
      var lastRec = Math.max.apply(null, recYears);
      var lastNames = idx.states.filter(function (s) { return (N[s.code] || {}).recreational === lastRec; }).map(function (s) { return s.name; });

      // time series
      var years = []; for (var y = 1996; y <= year; y++) years.push(y);
      function cum(key) { return years.map(function (yr) { return idx.states.filter(function (s) { var v = (N[s.code] || {})[key]; return v && v <= yr; }).length; }); }
      var medOrRec = years.map(function (yr) { return idx.states.filter(function (s) { var d = N[s.code] || {}; return (d.medical && d.medical <= yr) || (d.recreational && d.recreational <= yr); }).length; });
      var rec = cum("recreational");
      var recPop = years.map(function (yr) { var p = 0; idx.states.forEach(function (s) { var d = N[s.code] || {}; if (d.recreational && d.recreational <= yr) p += d.pop; }); return Math.round(p / totalPop * 100); });
      var medPop = years.map(function (yr) { var p = 0; idx.states.forEach(function (s) { var d = N[s.code] || {}; if ((d.medical && d.medical <= yr) || (d.recreational && d.recreational <= yr)) p += d.pop; }); return Math.round(p / totalPop * 100); });

      var parts = STATUS_ORDER.map(function (k) { return { label: STATUS[k].label, short: STATUS[k].short, color: STATUS[k].color, value: byStatus[k], display: byStatus[k] + " of 51" }; });
      var pparts = STATUS_ORDER.map(function (k) { return { label: STATUS[k].label, short: STATUS[k].short, color: STATUS[k].color, value: popBy[k], display: "about " + Math.round(popBy[k]) + " million people" }; });

      body.innerHTML =
        '<div class="stats">' +
          '<div class="stat"><div class="stat-v">' + fmtPct(pct(popBy.recreational, totalPop)) + '</div><div class="stat-k">of Americans live where adults can legally use cannabis</div></div>' +
          '<div class="stat"><div class="stat-v">' + (byStatus.recreational + byStatus.medical) + ' of 51</div><div class="stat-k">states + DC have a full medical or recreational program (' + fmtPct(pct(legalPop, totalPop)) + ' of people)</div></div>' +
          '<div class="stat"><div class="stat-v">' + changed + '</div><div class="stat-k">states + DC changed cannabis laws or rules in ' + year + "</div></div>" +
          '<div class="stat"><div class="stat-v">' + lastRec + '</div><div class="stat-k">last year a new state legalized recreational use (' + esc(listJoin(lastNames)) + ")</div></div>" +
        "</div>" +
        '<div class="chart-wrap" id="share-wrap"><h3>Share of states (including DC)</h3>' + stackBar(parts, 51) +
        "<h3>Share of the U.S. population</h3>" + stackBar(pparts, totalPop) + '<div class="chart-tip shared" hidden></div></div>' +
        '<div class="two-col">' +
          '<div><h3>Number of states with legal cannabis</h3><div class="chart-wrap" id="count-chart"></div></div>' +
          '<div><h3>Share of Americans covered</h3><div class="chart-wrap" id="pop-chart"></div></div>' +
        "</div>" +
        '<h3>Momentum</h3><p class="small" style="margin:0">From 2012 to ' + lastRec + ", a new recreational state was added almost every year. No state has joined since " + esc(listJoin(lastNames)) + " in " + lastRec +
        ", and recent ballot measures in several states failed. Most " + year + " changes expanded programs that already existed: higher possession limits, new medical access, and tighter rules on hemp THC. " +
        pending + " jurisdictions have a scheduled or pending change on their History tab.</p>" +
        '<p class="caveat">Counts use the year each law was approved, by voters or lawmakers. Population is approximate (U.S. Census Bureau, 2024 estimates). ' +
        '“Limited” states allow only low-THC or CBD products. See each state’s History tab for exact dates.</p>';

      bindTips(document.getElementById("share-wrap"));
      lineChart(document.getElementById("count-chart"), {
        label: "Line chart of the number of states with legal medical or recreational cannabis, 1996 to " + year,
        x: years, ymax: 51, ticks: [0, 10, 20, 30, 40, 50], xTicks: [1996, 2006, 2016, year].filter(function (v, i, a) { return a.indexOf(v) === i; }),
        series: [
          { name: "Medical or rec.", color: STATUS.medical.color, values: medOrRec },
          { name: "Recreational", color: STATUS.recreational.color, values: rec }
        ]
      });
      lineChart(document.getElementById("pop-chart"), {
        label: "Line chart of the share of Americans living in states with legal cannabis, 1996 to " + year,
        x: years, ymax: 100, suffix: "%", ticks: [0, 25, 50, 75, 100], xTicks: [1996, 2006, 2016, year].filter(function (v, i, a) { return a.indexOf(v) === i; }),
        series: [
          { name: "Medical or rec.", color: STATUS.medical.color, values: medPop },
          { name: "Recreational", color: STATUS.recreational.color, values: recPop }
        ]
      });
    });
  }

  // ---------- THC & concentrates ----------
  function hempChip(st) {
    var h = HEMP[st]; if (!h) return "";
    return '<span class="hemp-chip" style="background:' + h.color + (st === "none" ? ";color:#26302b" : "") + '">' + esc(h.label) + "</span>";
  }
  function federalHempLine() {
    var today = new Date().toISOString().slice(0, 10);
    return (today < "2026-12-11" ? "Starting December 11, 2026" : "Since December 11, 2026") +
      ", federal law no longer counts converted cannabinoids such as delta-8, or finished hemp products with more than 0.4 mg of total THC per container, as legal hemp — no matter what a state allows.";
  }
  function thcBox(s) {
    if (!s.thc) return "";
    return '<section class="thc-box"><h3>Concentrates &amp; THC products</h3>' +
      "<p><strong>Concentrates (wax, oil, vape cartridges):</strong> " + esc(s.thc.concentrates) + "</p>" +
      "<p><strong>Hemp-derived THC (delta-8, THCA and similar):</strong> " + hempChip(s.thc.hemp.status) + " " + esc(s.thc.hemp.text) + "</p>" +
      '<p class="small muted">' + esc(federalHempLine()) + ' <a href="#/thc">What these terms mean →</a></p></section>';
  }

  function renderThc() {
    document.title = "THC, Concentrates & Hemp Products – Cannabis Laws by State";
    loadIndex().then(function (idx) {
      return Promise.all(idx.states.map(function (s) { return loadState(s.code); })).then(function (all) {
        var counts = {}; HEMP_ORDER.forEach(function (k) { counts[k] = 0; });
        all.forEach(function (s) { if (s.thc) counts[s.thc.hemp.status]++; });
        var parts = HEMP_ORDER.map(function (k) { return { label: HEMP[k].label, color: HEMP[k].color, value: counts[k], display: counts[k] + " of 51" }; });
        var filter = state.hempFilter || null;
        var src = (all[0].thc || {}).source;
        app.innerHTML = '<a class="back" href="#/">← Back to map</a><article class="state-page">' +
          '<header class="state-head" style="--c:#7a63c7"><div><p class="eyebrow">Explainer</p><h1>THC, concentrates &amp; hemp products</h1></div></header>' +
          '<p class="summary">Cannabis laws usually set separate, smaller limits for concentrates. Meanwhile, “hemp” products such as delta-8 and THCA flower have been sold in many states that don’t allow marijuana at all. Those rules changed fast in 2026.</p>' +
          '<div class="terms">' +
            '<div class="term"><h3>Concentrates</h3><p>Wax, shatter, oil, rosin and vape cartridges made by pulling THC out of the plant. They are far stronger than flower, so legal states cap them at a few grams, and many other states treat them as a felony.</p></div>' +
            '<div class="term"><h3>Delta-9 THC</h3><p>The main intoxicating compound in marijuana. Federal hemp law has long allowed up to 0.3% by dry weight.</p></div>' +
            '<div class="term"><h3>THCA</h3><p>The raw form of THC in the plant. Heat turns it into delta-9, so “THCA flower” acts like marijuana. Laws that measure <em>total</em> THC count it.</p></div>' +
            '<div class="term"><h3>Delta-8, delta-10 and similar</h3><p>Intoxicating THC variants, usually made in a lab by chemically converting CBD from hemp. Many states ban or restrict them.</p></div>' +
            '<div class="term"><h3>Synthetic cannabinoids</h3><p>Compounds the plant doesn’t make naturally, such as THC-O. Federal law dropped them from the definition of hemp on November 12, 2026.</p></div>' +
            '<div class="term"><h3>Total THC</h3><p>Delta-9 plus THCA and other THC forms. The new federal limit is 0.4 mg total THC per container for finished hemp products.</p></div>' +
          "</div>" +
          '<section class="thc-box"><h3>Federal changes</h3><p>' + esc(federalHempLine()) + '</p><p class="small muted">On November 12, 2026, synthetic cannabinoids were removed from the federal hemp definition. See <a href="#/federal">Federal law</a> for sources.</p></section>' +
          '<h2 class="section-h">Hemp-derived THC (delta-8) by state</h2>' +
          '<div class="chart-wrap" id="hemp-wrap">' + stackBar(parts, 51) + '<div class="chart-tip shared" hidden></div></div>' +
          '<div class="legend" role="group" aria-label="Filter by hemp THC status" style="margin-top:12px">' + HEMP_ORDER.map(function (k) {
            return '<button class="legend-item' + (filter === k ? " active" : "") + '" data-hemp="' + k + '" aria-pressed="' + (filter === k) + '" title="' + esc(HEMP[k].desc) + '"><span class="swatch" style="background:' + HEMP[k].color + '"></span>' + esc(HEMP[k].label) + '<span class="count">' + counts[k] + "</span></button>";
          }).join("") + "</div>" +
          '<div style="overflow-x:auto"><table class="thc-table"><thead><tr><th>State</th><th>Concentrates</th><th>Hemp-derived THC</th></tr></thead><tbody>' +
          all.filter(function (s) { return s.thc && (!filter || s.thc.hemp.status === filter); }).map(function (s) {
            return '<tr><td><a href="#/state/' + s.code + '"><span class="dot" style="background:' + STATUS[s.status].color + '"></span> ' + esc(s.name) + "</a></td><td>" + esc(s.thc.concentrates) +
              "</td><td>" + hempChip(s.thc.hemp.status) + '<div class="small" style="margin-top:4px">' + esc(s.thc.hemp.text) + "</div></td></tr>";
          }).join("") + "</tbody></table></div>" +
          '<p class="caveat">Hemp-THC categories follow a state-by-state table that cites each state’s statute or rule' + (src ? ' (<a href="' + esc(src.url) + '" target="_blank" rel="noopener">' + esc(src.name) + "</a>)" : "") +
          '. Hemp rules change quickly and enforcement varies. Concentrate limits come from each state’s cannabis law. Not legal advice.</p></article>';
        bindTips(document.getElementById("hemp-wrap"));
        app.querySelectorAll("[data-hemp]").forEach(function (b) {
          b.addEventListener("click", function () { var k = b.getAttribute("data-hemp"); state.hempFilter = state.hempFilter === k ? null : k; var y = window.scrollY; renderThc(); setTimeout(function () { window.scrollTo(0, y); }, 0); });
        });
      });
    }).catch(fail);
  }

  // ---------- state page ----------
  function renderState(code, tab) {
    Promise.all([loadIndex(), loadState(code)]).then(function (r) {
      var s = r[1];
      document.title = s.name + " Cannabis Laws – Cannabis Laws by State";
      var g = s.glance || {};
      var glance = [
        ["Recreational (21+)", g.recreational], ["Medical", g.medical], ["Possession limit", g.possession],
        ["Home growing", g.homeGrow], ["Where to buy", g.purchase], ["Decriminalized?", g.decriminalized]
      ].filter(function (x) { return x[1]; });

      var lawsTab =
        '<section class="glance">' + glance.map(function (x) {
          return '<div class="glance-item"><div class="glance-k">' + esc(x[0]) + '</div><div class="glance-v">' + esc(x[1]) + "</div></div>";
        }).join("") + "</section>" +
        (s.sections || []).map(function (sec) {
          return '<section class="rule"><h3>' + esc(sec.title) + "</h3><ul>" +
            sec.items.map(function (it) { return "<li>" + esc(it) + "</li>"; }).join("") + "</ul></section>";
        }).join("") +
        thcBox(s) +
        '<section class="sources"><h3>Official laws &amp; sources</h3><ul>' +
          (s.laws || []).map(function (l) {
            return '<li><a href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.name) + "</a>" +
              '<span class="citation">' + esc(l.citation) + "</span>" +
              (l.note ? '<span class="muted small">' + esc(l.note) + "</span>" : "") + "</li>";
          }).join("") +
          (s.agency ? '<li><a href="' + esc(s.agency.url) + '" target="_blank" rel="noopener">' + esc(s.agency.name) + '</a><span class="citation">State agency that runs the program</span></li>' : "") +
        "</ul></section>" +
        (s.verification && s.verification.sources && s.verification.sources.length ?
          '<section class="sources checks"><h3>Independently cross-checked</h3><p class="small muted">On ' + esc(fmtDate(s.verification.date)) +
          ", this page was compared against these additional sources:</p><ul>" +
          s.verification.sources.map(function (v) {
            return '<li><a href="' + esc(v.url) + '" target="_blank" rel="noopener">' + esc(v.name) + "</a>" +
              (v.confirmed ? '<span class="muted small">Confirmed: ' + esc(v.confirmed) + "</span>" : "") + "</li>";
          }).join("") + "</ul></section>" : "") +
        '<div id="rulings-slot"></div>';

      var historyTab =
        '<ol class="timeline">' + (s.history || []).map(function (h) {
          return '<li class="tl-item' + (h.type ? " tl-" + esc(h.type) : "") + '"><div class="tl-date">' + esc(fmtDate(h.date)) + "</div>" +
            '<div class="tl-body"><h3>' + esc(h.title) + "</h3>" + (h.text ? "<p>" + esc(h.text) + "</p>" : "") + "</div></li>";
        }).join("") + "</ol>" +
        (s.outlook ? '<section class="outlook"><h3>What’s next</h3><p>' + esc(s.outlook) + "</p></section>" : "");

      app.innerHTML =
        '<a class="back" href="#/">← Back to map</a>' +
        '<article class="state-page">' +
          '<header class="state-head" style="--c:' + STATUS[s.status].color + '">' +
            '<div><p class="eyebrow">' + esc(s.code) + "</p><h1>" + esc(s.name) + "</h1>" +
            '<div class="badges">' + badge(s.status) + (s.decriminalized ? decrimBadge() : "") + "</div></div>" +
          "</header>" +
          '<p class="summary">' + esc(s.summary) + "</p>" +
          '<p class="verified">Last checked: ' + esc(fmtDate(s.lastVerified)) + "</p>" +
          '<div class="tabs" role="tablist">' +
            '<a role="tab" href="#/state/' + code + '" aria-selected="' + (tab === "laws") + '">Laws &amp; rules</a>' +
            '<a role="tab" href="#/state/' + code + '/history" aria-selected="' + (tab === "history") + '">History</a>' +
          "</div>" +
          '<div class="tab-panel" role="tabpanel">' + (tab === "history" ? historyTab : lawsTab) + "</div>" +
        "</article>" + neighborsNav(code);
      fillRulings(true);
    }).catch(fail);
  }

  function neighborsNav(code) {
    var list = state.index.states; var i = list.findIndex(function (s) { return s.code === code; });
    if (i < 0) return "";
    var prev = list[(i - 1 + list.length) % list.length], next = list[(i + 1) % list.length];
    return '<nav class="pager"><a href="#/state/' + prev.code + '">← ' + esc(prev.name) + '</a><a href="#/state/' + next.code + '">' + esc(next.name) + " →</a></nav>";
  }

  // ---------- federal ----------
  function renderFederal() {
    document.title = "Federal Cannabis Law – Cannabis Laws by State";
    loadFederal().then(function (f) {
      if (!f) throw new Error("Could not load federal law data.");
      app.innerHTML = '<a class="back" href="#/">← Back to map</a><article class="state-page">' +
        '<header class="state-head" style="--c:#555"><div><p class="eyebrow">United States</p><h1>Federal law</h1></div></header>' +
        '<p class="summary">' + esc(f.summary) + "</p>" +
        '<p class="verified">Last checked: ' + esc(fmtDate(f.lastVerified)) + "</p>" +
        rulingsBox(f, false).replace('<a href="#/federal">How federal law works →</a>', "") +
        '<p class="small"><a href="#/thc">How the hemp THC changes work →</a></p>' +
        (f.sections || []).map(function (sec) {
          return '<section class="rule"><h3>' + esc(sec.title) + "</h3><ul>" + sec.items.map(function (it) { return "<li>" + esc(it) + "</li>"; }).join("") + "</ul></section>";
        }).join("") +
        '<section class="sources"><h3>Official sources</h3><ul>' + f.laws.map(function (l) {
          return '<li><a href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.name) + '</a><span class="citation">' + esc(l.citation) + "</span></li>";
        }).join("") + "</ul></section>" +
        '<h2 class="section-h">Timeline</h2><ol class="timeline">' + f.history.map(function (h) {
          return '<li class="tl-item"><div class="tl-date">' + esc(fmtDate(h.date)) + '</div><div class="tl-body"><h3>' + esc(h.title) + "</h3>" + (h.text ? "<p>" + esc(h.text) + "</p>" : "") + "</div></li>";
        }).join("") + "</ol></article>";
    }).catch(fail);
  }

  // ---------- about ----------
  function renderAbout() {
    document.title = "About – Cannabis Laws by State";
    app.innerHTML = '<a class="back" href="#/">← Back to map</a><article class="state-page prose">' +
      "<h1>About this map</h1>" +
      "<p>This site shows the current state of recreational and medical marijuana law in all 50 states and Washington, DC, written in plain language. Each state page links to the official statutes so you can read the actual law.</p>" +
      "<h2>What the colors mean</h2><ul>" + STATUS_ORDER.map(function (k) {
        return '<li><span class="dot" style="background:' + STATUS[k].color + '"></span> <strong>' + esc(STATUS[k].label) + ":</strong> " + esc(STATUS[k].desc) + "</li>";
      }).join("") + '<li><span class="dot dot-stripe"></span> <strong>Decriminalized (striped):</strong> Cannabis is still illegal, but having a small amount brings a civil fine instead of arrest or jail. Legal states are not marked this way.</li></ul>' +
      "<h2>Important limits</h2><ul>" +
      "<li>This is general information, not legal advice. Laws change every legislative session, and local (city or county) rules can be stricter.</li>" +
      "<li>Cannabis remains illegal under federal law in most situations, including on federal land, at the border, and across state lines — even between two legal states.</li>" +
      "<li>Each page shows when its information was last checked. Always confirm with the official sources.</li></ul>" +
      "<h2>Help keep it accurate</h2><p>All state information lives in simple JSON files in the <code>data/states</code> folder of the " +
      '<a href="' + REPO_URL + '" target="_blank" rel="noopener">GitHub repository</a>. Corrections and updates are welcome as issues or pull requests.</p></article>';
  }

  // theme buttons in the footer
  function syncTheme() {
    var cur = document.documentElement.getAttribute("data-theme") || "sage";
    document.querySelectorAll("[data-theme-set]").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-theme-set") === cur); });
  }
  document.querySelectorAll("[data-theme-set]").forEach(function (b) {
    b.addEventListener("click", function () {
      var t = b.getAttribute("data-theme-set");
      if (t === "sage") document.documentElement.removeAttribute("data-theme"); else document.documentElement.setAttribute("data-theme", t);
      writePref("theme", t); syncTheme();
    });
  });
  syncTheme();

  renderRibbon();
  route();
})();
