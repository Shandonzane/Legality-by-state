/* Cannabis Laws by State – single-page app. No build step required. */
(function () {
  "use strict";

  var REPO_URL = "https://github.com/Shandonzane/Legality-by-state";
  var ATLAS_URL = "https://cdn.jsdelivr.net/npm/us-atlas@3.0.1/states-albers-10m.json";

  var STATUS = {
    recreational: { label: "Recreational + medical", short: "Recreational", color: "#2f7d3b",
      desc: "Adults 21+ can legally possess and use cannabis. Medical use is also legal." },
    medical: { label: "Medical only", short: "Medical", color: "#2f6fb0",
      desc: "Full medical program for qualifying patients. Recreational use is illegal." },
    limited: { label: "Limited medical (low-THC / CBD)", short: "Limited", color: "#d99a1e",
      desc: "Only low-THC or CBD products for a narrow list of conditions. Most cannabis is illegal." },
    illegal: { label: "No medical program", short: "Illegal", color: "#a8443f",
      desc: "No state medical cannabis program. Cannabis is illegal (hemp-derived CBD may be sold)." }
  };
  var STATUS_ORDER = ["recreational", "medical", "limited", "illegal"];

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

  function fillRulings(compact) {
    loadFederal().then(function (f) {
      var slot = document.getElementById("rulings-slot");
      if (slot && f) slot.innerHTML = rulingsBox(f, compact);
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

  route();
})();
