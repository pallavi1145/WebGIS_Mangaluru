/* Manguluru Temporal WebGIS (Leaflet 1.9). Configuration mirrors data/years.json & data/indices.json. */
const YEARS = [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];
const TWO_YEAR_EPOCHS = [2018, 2026];
const BOUNDS = [[12.828396, 74.784133], [13.048262, 75.012329]];
const BANDS = {
  TCC: 'Red B4, Green B3, Blue B2 (natural colour)',
  FCC: 'Red B8, Green B4, Blue B3 (near infrared shows plants in red)',
  NDVI: '(B8 − B4) / (B8 + B4) — January vegetation greenness & canopy density (2018, 2026)',
  NDWI: '(B3 − B11) / (B3 + B11) — January open water & estuary delineation (2018, 2026)',
  NDBI: '(B11 − B8) / (B11 + B8) — January built-up & impervious surface intensity (2018, 2026)',
  BSI: '((B11 + B4) − (B8 + B2)) / sum — January bare soil, quarries & laterite (2018, 2026)',
  LULC: 'Land Use / Land Cover classification (2018, 2026)',
  CHANGE: 'LULC Change Detection across Manguluru (2018–2026)'
};
const isIndex = p => ['NDVI', 'NDWI', 'NDBI', 'BSI'].includes(p);
const isLulc = p => p === 'LULC';
const isChange = p => p === 'CHANGE';
const validYears = p => (isChange(p) ? [] : (isIndex(p) || isLulc(p)) ? TWO_YEAR_EPOCHS : YEARS);
const DETAIL_ZOOM = 13;                       // at or above this zoom (and paused) the full-size image is used
const imgPath = (p, y, s) => {
  if (isIndex(p)) return `data/indices/MANGLORE_${p}_JAN/MANGLORE_${p}_JAN_${y}_${s}.webp`;
  if (isLulc(p)) return `data/LULC/MANGLORE_LULC_${y}_${s}.webp`;
  if (isChange(p)) return `data/CHANGE_DETECTION/MANGLORE_CHANGE_2018to2026_${s}.webp`;
  return `data/${p}/${p}_${y}_${s}.webp`;
};
const $ = s => document.querySelector(s);

/* ---------- Hero: cycles TCC then FCC through all years ---------- */
(function hero() {
  const img = $('#heroImg'), plate = $('#heroPlate');
  let i = 0, autoTimer = null;
  const tick = () => {
    const p = i < YEARS.length ? 'TCC' : 'FCC', y = YEARS[i % YEARS.length], n = new Image();
    img.classList.add('is-swapping');
    n.onload = () => {
      img.src = n.src;
      $('#heroYear').textContent = y;
      $('#heroTag').textContent = p;
      requestAnimationFrame(() => img.classList.remove('is-swapping'));
    };
    n.src = imgPath(p, y, 'med');
    i = (i + 1) % (YEARS.length * 2);
  };
  tick();
  const startAuto = () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    clearInterval(autoTimer);
    autoTimer = setInterval(tick, 2400);
  };
  startAuto();
  if (plate) {
    plate.addEventListener('click', () => { tick(); startAuto(); });
    plate.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tick(); startAuto(); }
    });
  }
})();

/* ---------- Map ---------- */
const map = L.map('map', { zoomSnap: 0.25, minZoom: 9, maxBounds: L.latLngBounds(BOUNDS).pad(1.5) });
const fit = () => map.fitBounds(BOUNDS, { padding: [10, 10] });
fit();
L.control.scale({ imperial: false }).addTo(map);

const bases = {
  Satellite: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 18, attribution: 'Esri, Maxar, Earthstar Geographics' }),
  Streets: L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }),
  None: null
};
let base = bases.Satellite.addTo(map);
$('#base').onchange = e => { if (base) map.removeLayer(base); base = bases[e.target.value]; if (base) base.addTo(map).bringToBack(); };

map.createPane('bnd').style.zIndex = 450;     // boundary sits above the imagery
const boundary = L.geoJSON(BOUNDARY, { pane: 'bnd', interactive: false, style: { color: '#fff', weight: 1.5, fill: false } }).addTo(map);
$('#bnd').onchange = e => e.target.checked ? boundary.addTo(map) : map.removeLayer(boundary);
$('#reset').onclick = fit;
map.on('mousemove', e => $('#coords').textContent = `${e.latlng.lat.toFixed(4)}° N, ${e.latlng.lng.toFixed(4)}° E`);

/* ---------- Imagery state and display ---------- */
const st = { p: 'TCC', y: YEARS[0], op: 1, playing: false };
const cache = {}; let cur = null, timer = null;
const viewerEl = $('.viewer');

function show() {
  const size = (st.playing || map.getZoom() < DETAIL_ZOOM) ? 'med' : 'full';
  const key = isChange(st.p) ? `${st.p}${size}` : `${st.p}${st.y}${size}`;
  if (cur && cur.key === key) return;
  const o = cache[key] || (cache[key] = L.imageOverlay(imgPath(st.p, st.y, size), BOUNDS, { opacity: 0 }));
  o.key = key; cur = o; o.addTo(map);
  const el = o.getElement();
  const done = () => {                          // cross-fade once the new image is ready
    if (cur !== o) return;
    if (viewerEl) viewerEl.classList.remove('is-loading');
    o.setOpacity(st.op);
    Object.values(cache).forEach(l => {
      if (l !== o && map.hasLayer(l)) { l.setOpacity(0); setTimeout(() => { if (l !== cur) map.removeLayer(l); }, 500); }
    });
  };
  if (el.complete && el.naturalWidth) {
    done();
  } else {
    if (viewerEl) viewerEl.classList.add('is-loading');
    el.addEventListener('load', done, { once: true });
    el.addEventListener('error', () => { if (viewerEl) viewerEl.classList.remove('is-loading'); }, { once: true });
  }
}

const LEGENDS = {
  LULC: {
    title: 'LULC Classification',
    subtitle: '5 Land Use / Land Cover classes',
    items: [
      { label: 'Built-up', color: '#FF4040' },
      { label: 'Agriculture', color: '#99CC2B' },
      { label: 'Greenarea', color: '#218C21' },
      { label: 'Waterbodies', color: '#6391ED' },
      { label: 'Barrenland', color: '#B07D4F' }
    ]
  },
  CHANGE: {
    title: 'Change Detection',
    subtitle: '21 LULC transition classes (2018 → 2026)',
    scrollable: true,
    items: [
      { label: 'Built-up → Agriculture', color: '#D73027' },
      { label: 'Built-up → Greenarea', color: '#B2182B' },
      { label: 'Built-up → Waterbodies', color: '#7F0000' },
      { label: 'Built-up → Barrenland', color: '#E6550D' },
      { label: 'Agriculture → Built-up', color: '#FEC44F' },
      { label: 'Agriculture → Greenarea', color: '#FED976' },
      { label: 'Agriculture → Waterbodies', color: '#E6AB02' },
      { label: 'Agriculture → Barrenland', color: '#FDD49E' },
      { label: 'Greenarea → Built-up', color: '#238B45' },
      { label: 'Greenarea → Agriculture', color: '#41AB5D' },
      { label: 'Greenarea → Waterbodies', color: '#006D2C' },
      { label: 'Greenarea → Barrenland', color: '#74C476' },
      { label: 'Waterbodies → Built-up', color: '#2B8CBE' },
      { label: 'Waterbodies → Agriculture', color: '#4EB3D3' },
      { label: 'Waterbodies → Greenarea', color: '#0868AC' },
      { label: 'Waterbodies → Barrenland', color: '#7BCCC4' },
      { label: 'Barrenland → Built-up', color: '#8C510A' },
      { label: 'Barrenland → Agriculture', color: '#BF812D' },
      { label: 'Barrenland → Greenarea', color: '#A6611A' },
      { label: 'Barrenland → Waterbodies', color: '#DFC27D' },
      { label: 'No Change', color: '#BDBDBD' }
    ]
  },
  TCC: {
    title: 'True Colour Composite',
    subtitle: 'R: B4 · G: B3 · B: B2 (natural colour)',
    items: [
      { label: 'Healthy vegetation', sub: 'Dark to mid green', color: '#2f5a2a' },
      { label: 'Sparse or stressed vegetation', sub: 'Olive to brown', color: '#8a7b4a' },
      { label: 'Water', sub: 'Dark blue to teal', color: '#2c5b6b' },
      { label: 'Built-up land', sub: 'Grey, light tones', color: '#8c8a86' },
      { label: 'Bare soil, quarries', sub: 'Tan to light brown', color: '#b79a73' }
    ]
  },
  FCC: {
    title: 'False Colour Composite',
    subtitle: 'R: B8 (NIR) · G: B4 · B: B3',
    items: [
      { label: 'Healthy vegetation', sub: 'Bright red', color: '#d6264a' },
      { label: 'Sparse or stressed vegetation', sub: 'Dull pink to tan', color: '#b7826f' },
      { label: 'Water', sub: 'Very dark blue to black', color: '#0b1230' },
      { label: 'Built-up land', sub: 'Blue-grey to cyan', color: '#7d8ea1' },
      { label: 'Bare soil, quarries', sub: 'Pale tan to cyan', color: '#c6b9a4' }
    ]
  },
  NDVI: {
    title: 'NDVI',
    subtitle: '(B8 − B4) / (B8 + B4) · Vegetation greenness & canopy density',
    items: [
      { label: 'Dense vegetation', color: '#199741' },
      { label: 'Moderate vegetation', color: '#78C979' },
      { label: 'Water, built-up & bare land', color: '#D9F0A6' }
    ],
    missingNote: 'Raster colours match the rendered NDVI map; exact numeric break thresholds are not documented in the project metadata.'
  },
  NDWI: {
    title: 'NDWI',
    subtitle: '(B3 − B11) / (B3 + B11) · Open water & estuary delineation',
    items: [
      { label: 'Waterbodies & estuaries', color: '#08519A' },
      { label: 'Built-up & dry impervious surfaces', color: '#E7E7E7' },
      { label: 'Vegetated & non-water land', color: '#A6D86A' }
    ],
    missingNote: 'Raster colours match the rendered NDWI map; exact numeric break thresholds are not documented in the project metadata.'
  },
  NDBI: {
    title: 'NDBI',
    subtitle: '(B11 − B8) / (B11 + B8) · Built-up & impervious surface intensity',
    items: [
      { label: 'Built-up & impervious surfaces', color: '#D61B1C' },
      { label: 'Vegetation & water', color: '#A6D86A' }
    ],
    missingNote: 'Raster colours match the rendered NDBI map; exact numeric break thresholds are not documented in the project metadata.'
  },
  BSI: {
    title: 'BSI',
    subtitle: '((B11 + B4) − (B8 + B2)) / sum · Bare soil, quarries & laterite',
    items: [
      { label: 'Exposed soil, laterite & built-up', color: '#A2631B' },
      { label: 'Moderate / transitional bare surfaces', color: '#FFDD8B' },
      { label: 'Vegetation & water', color: '#A9D66A' }
    ],
    missingNote: 'Raster colours match the rendered BSI map; exact numeric break thresholds are not documented in the project metadata.'
  }
};

function renderLegend() {
  const cfg = LEGENDS[st.p];
  const titleEl = $('#legendTitle'), metaEl = $('#legendMeta'), bodyEl = $('#legendBody');
  if (!cfg || !titleEl || !metaEl || !bodyEl) return;

  titleEl.textContent = cfg.title;
  metaEl.textContent = isChange(st.p) ? '2018–2026' : (isIndex(st.p) ? `Jan ${st.y}` : `${st.y}`);
  bodyEl.replaceChildren();

  if (cfg.subtitle) {
    const p = document.createElement('p');
    p.className = 'legend-formula';
    p.textContent = cfg.subtitle;
    bodyEl.appendChild(p);
  }

  if (cfg.items && cfg.items.length) {
    const ul = document.createElement('ul');
    ul.className = cfg.scrollable ? 'legend-list is-scrollable' : 'legend-list';
    cfg.items.forEach(item => {
      const li = document.createElement('li');
      li.className = 'legend-item';

      const sw = document.createElement('span');
      sw.className = 'legend-swatch';
      sw.style.backgroundColor = item.color;
      sw.setAttribute('aria-hidden', 'true');

      const txt = document.createElement('span');
      txt.className = 'legend-label';
      txt.textContent = item.label;
      if (item.sub) {
        const sub = document.createElement('span');
        sub.className = 'legend-sub';
        sub.textContent = item.sub;
        txt.appendChild(sub);
      }

      li.append(sw, txt);
      ul.appendChild(li);
    });
    bodyEl.appendChild(ul);
  }
  if (cfg.missingNote) {
    const note = document.createElement('p');
    note.className = 'legend-note';
    note.textContent = cfg.missingNote;
    bodyEl.appendChild(note);
  }
}

const legendPanel = $('#legendPanel'), legendToggle = $('#legendToggle'), legendBody = $('#legendBody');
if (legendPanel && legendToggle && legendBody) {
  legendToggle.addEventListener('click', () => {
    const collapsed = legendPanel.classList.toggle('is-collapsed');
    legendBody.hidden = collapsed;
    legendToggle.setAttribute('aria-expanded', String(!collapsed));
    legendToggle.textContent = collapsed ? 'Show' : 'Hide';
  });
}

/* ---------- Map Measurement Tool (Distance & Area) ---------- */
map.createPane('measure').style.zIndex = 470;
const measureGroup = L.layerGroup().addTo(map);
const mSt = { mode: null, active: false, points: [], shape: null, preview: null };
const mEls = {
  distBtn: $('#measureDistBtn'),
  areaBtn: $('#measureAreaBtn'),
  undoBtn: $('#measureUndoBtn'),
  clearBtn: $('#measureClearBtn'),
  badge: $('#measureModeBadge'),
  hint: $('#measureHint'),
  metrics: $('#measureMetrics')
};

function calcDistanceMeters(pts) {
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) total += map.distance(pts[i], pts[i + 1]);
  return total;
}

function calcPolygonAreaSqMeters(pts) {
  if (pts.length < 3) return 0;
  const R = 6371008.8;
  const rad = d => d * Math.PI / 180;
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const p1 = pts[i], p2 = pts[(i + 1) % pts.length];
    area += rad(p2.lng - p1.lng) * (2 + Math.sin(rad(p1.lat)) + Math.sin(rad(p2.lat)));
  }
  return Math.abs(area * R * R / 2);
}

function fmtNum(n, dec) {
  return n.toLocaleString(undefined, { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

function renderMeasurement() {
  measureGroup.clearLayers();
  mSt.shape = null;
  mSt.preview = null;

  const isDist = mSt.mode === 'distance', isArea = mSt.mode === 'area';
  const stroke = isArea ? '#38bdf8' : '#fbbf24';

  if (isDist && mSt.points.length >= 2) {
    mSt.shape = L.polyline(mSt.points, { pane: 'measure', interactive: false, color: stroke, weight: 3, dashArray: '6 4' }).addTo(measureGroup);
  } else if (isArea && mSt.points.length >= 3) {
    mSt.shape = L.polygon(mSt.points, { pane: 'measure', interactive: false, color: stroke, weight: 2.5, fillColor: stroke, fillOpacity: 0.22 }).addTo(measureGroup);
  } else if (isArea && mSt.points.length === 2) {
    mSt.shape = L.polyline(mSt.points, { pane: 'measure', interactive: false, color: stroke, weight: 2, dashArray: '4 4' }).addTo(measureGroup);
  }

  mSt.points.forEach(pt => {
    L.circleMarker(pt, { pane: 'measure', interactive: false, radius: 4.5, color: stroke, weight: 2, fillColor: '#fff', fillOpacity: 1 }).addTo(measureGroup);
  });

  if (mEls.undoBtn) mEls.undoBtn.disabled = mSt.points.length === 0;
  if (mEls.clearBtn) mEls.clearBtn.disabled = mSt.points.length === 0 && !mSt.active;

  if (!mEls.hint || !mEls.metrics) return;
  mEls.metrics.replaceChildren();

  const rows = [];
  if (isDist) {
    if (mSt.points.length < 2) {
      mEls.hint.hidden = false;
      mEls.hint.textContent = mSt.points.length === 0
        ? 'Single-click on the map to add points · Double-click to stop.'
        : 'Click another point to measure distance · Double-click to stop.';
      mEls.metrics.hidden = true;
    } else {
      const m = calcDistanceMeters(mSt.points);
      mEls.hint.hidden = !mSt.active;
      if (mSt.active) mEls.hint.textContent = 'Single-click to add points · Double-click to stop.';
      mEls.metrics.hidden = false;
      rows.push(['Distance (m)', `${fmtNum(m, m < 100 ? 2 : 1)} m`]);
      rows.push(['Distance (km)', `${fmtNum(m / 1000, 3)} km`]);
      rows.push(['Points', `${mSt.points.length}`]);
    }
  } else if (isArea) {
    if (mSt.points.length < 3) {
      mEls.hint.hidden = false;
      mEls.hint.textContent = mSt.points.length === 0
        ? 'Single-click on the map to add vertices · Double-click to stop.'
        : `Click ${3 - mSt.points.length} more point${3 - mSt.points.length > 1 ? 's' : ''} for area · Double-click to stop.`;
      mEls.metrics.hidden = true;
    } else {
      const m2 = calcPolygonAreaSqMeters(mSt.points);
      mEls.hint.hidden = !mSt.active;
      if (mSt.active) mEls.hint.textContent = 'Single-click to add vertices · Double-click to stop.';
      mEls.metrics.hidden = false;
      rows.push(['Area (m²)', `${fmtNum(m2, m2 < 100 ? 2 : 0)} m²`]);
      rows.push(['Area (ha)', `${fmtNum(m2 / 10000, 3)} ha`]);
      rows.push(['Area (km²)', `${fmtNum(m2 / 1e6, 4)} km²`]);
      rows.push(['Vertices', `${mSt.points.length}`]);
    }
  } else {
    mEls.hint.hidden = false;
    mEls.hint.textContent = 'Select Distance or Area, click to add points, and double-click to stop.';
    mEls.metrics.hidden = true;
  }

  rows.forEach(([label, val]) => {
    const row = document.createElement('div');
    const dt = document.createElement('dt'); dt.textContent = label;
    const dd = document.createElement('dd'); dd.textContent = val;
    row.append(dt, dd);
    mEls.metrics.appendChild(row);
  });
}

function syncMeasureUI(delayDblClickEnable = false) {
  const mapEl = $('#map');
  if (mapEl) mapEl.classList.toggle('is-measuring', mSt.active);
  if (map.doubleClickZoom) {
    if (mSt.active) {
      map.doubleClickZoom.disable();
    } else if (delayDblClickEnable) {
      setTimeout(() => { if (!mSt.active && map.doubleClickZoom) map.doubleClickZoom.enable(); }, 80);
    } else {
      map.doubleClickZoom.enable();
    }
  }
  if (mEls.distBtn) mEls.distBtn.setAttribute('aria-pressed', String(mSt.active && mSt.mode === 'distance'));
  if (mEls.areaBtn) mEls.areaBtn.setAttribute('aria-pressed', String(mSt.active && mSt.mode === 'area'));
  if (mEls.badge) {
    mEls.badge.textContent = mSt.active
      ? (mSt.mode === 'distance' ? 'Distance' : 'Area')
      : (mSt.points.length ? 'Done' : 'Off');
    mEls.badge.classList.toggle('is-active', mSt.active);
  }
  renderMeasurement();
}

function setMeasureMode(nextMode) {
  if (mSt.mode === nextMode && mSt.active) {
    mSt.active = false;
  } else {
    if (mSt.mode !== nextMode) mSt.points = [];
    mSt.mode = nextMode;
    mSt.active = true;
  }
  syncMeasureUI(false);
}

function stopDigitization() {
  if (!mSt.active) return;
  mSt.active = false;
  syncMeasureUI(true);
}

function clearMeasurement() {
  mSt.points = [];
  mSt.mode = null;
  mSt.active = false;
  syncMeasureUI(false);
}

if (mEls.distBtn) mEls.distBtn.addEventListener('click', () => setMeasureMode('distance'));
if (mEls.areaBtn) mEls.areaBtn.addEventListener('click', () => setMeasureMode('area'));
if (mEls.undoBtn) mEls.undoBtn.addEventListener('click', () => {
  if (!mSt.points.length) return;
  mSt.points.pop();
  renderMeasurement();
});
if (mEls.clearBtn) mEls.clearBtn.addEventListener('click', clearMeasurement);

map.on('click', e => {
  if (!mSt.active) return;
  if (e.originalEvent && e.originalEvent.detail >= 2) return;
  mSt.points.push(e.latlng);
  renderMeasurement();
});

map.on('dblclick', e => {
  if (!mSt.active) return;
  if (e.originalEvent) {
    e.originalEvent.preventDefault();
    e.originalEvent.stopPropagation();
  }
  if (mSt.points.length >= 2 && map.latLngToContainerPoint) {
    const pLast = map.latLngToContainerPoint(mSt.points[mSt.points.length - 1]);
    const pPrev = map.latLngToContainerPoint(mSt.points[mSt.points.length - 2]);
    if (pLast.distanceTo(pPrev) <= 4) mSt.points.pop();
  }
  stopDigitization();
});

map.on('mousemove', e => {
  if (!mSt.active || !mSt.points.length) return;
  const stroke = mSt.mode === 'area' ? '#38bdf8' : '#fbbf24';
  const pts = mSt.mode === 'area' && mSt.points.length >= 2
    ? [mSt.points[mSt.points.length - 1], e.latlng, mSt.points[0]]
    : [mSt.points[mSt.points.length - 1], e.latlng];
  if (!mSt.preview) {
    mSt.preview = L.polyline(pts, { pane: 'measure', interactive: false, color: stroke, weight: 2, opacity: 0.7, dashArray: '4 4' }).addTo(measureGroup);
  } else {
    mSt.preview.setLatLngs(pts);
  }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && mSt.active) setMeasureMode(mSt.mode);
});

/* ---------- Cartographic PNG & Animated Video Export ---------- */
const dlCurrentBtn = $('#dlCurrentBtn');
let isExporting = false;

function saveBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function loadExportImage(url) {
  const loadViaImg = (src, revokeAfter = false) => new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve({ img, cleanup: () => { if (revokeAfter) URL.revokeObjectURL(src); } });
    img.onerror = () => {
      if (revokeAfter) URL.revokeObjectURL(src);
      reject(new Error(`Failed to load ${url}`));
    };
    img.src = src;
  });

  if (typeof fetch === 'function' && location.protocol !== 'file:') {
    return fetch(url)
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.blob();
      })
      .then(blob => loadViaImg(URL.createObjectURL(blob), true))
      .catch(() => loadViaImg(url, false));
  }
  return loadViaImg(url, false);
}

function exportYearLabel(product, year) {
  if (isChange(product)) return '2018–2026';
  return isIndex(product) ? `Jan ${year}` : `${year}`;
}

function exportSlug(product, year) {
  const yr = isChange(product) ? '2018_2026' : (isIndex(product) ? `Jan_${year}` : `${year}`);
  return `${product}_${yr}`;
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function projectMercatorPoint(lat, lng, box) {
  const rad = d => d * Math.PI / 180;
  const mercY = phi => Math.log(Math.tan(Math.PI / 4 + rad(phi) / 2));
  const minLat = BOUNDS[0][0], minLng = BOUNDS[0][1];
  const maxLat = BOUNDS[1][0], maxLng = BOUNDS[1][1];
  const yMin = mercY(minLat), yMax = mercY(maxLat);
  const nx = (lng - minLng) / (maxLng - minLng);
  const ny = (yMax - mercY(lat)) / (yMax - yMin);
  return [box.x + nx * box.w, box.y + ny * box.h];
}

function drawDistrictBoundary(ctx, box) {
  if (typeof BOUNDARY === 'undefined' || !BOUNDARY || !BOUNDARY.features) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  BOUNDARY.features.forEach(feat => {
    const geom = feat.geometry;
    if (!geom) return;
    const polys = geom.type === 'Polygon' ? [geom.coordinates]
      : (geom.type === 'MultiPolygon' ? geom.coordinates : []);
    polys.forEach(poly => {
      poly.forEach(ring => {
        ctx.beginPath();
        ring.forEach(([lng, lat], idx) => {
          const [px, py] = projectMercatorPoint(lat, lng, box);
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.closePath();
        ctx.stroke();
      });
    });
  });
  ctx.restore();
}

function drawNorthArrow(ctx, cx, cy) {
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 12px "Public Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', cx, cy - 16);

  ctx.beginPath();
  ctx.moveTo(cx, cy - 7);
  ctx.lineTo(cx + 8, cy + 16);
  ctx.lineTo(cx, cy + 10);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx, cy - 7);
  ctx.lineTo(cx - 8, cy + 16);
  ctx.lineTo(cx, cy + 10);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.fill();
  ctx.restore();
}

function drawScaleAndNorthCard(ctx, mapBox, cardX, cardY, cardW) {
  const midLat = (BOUNDS[0][0] + BOUNDS[1][0]) / 2;
  const totalKm = map.distance([midLat, BOUNDS[0][1]], [midLat, BOUNDS[1][1]]) / 1000;
  const barKm = 5;
  const barW = Math.min(cardW - 108, (barKm / totalKm) * mapBox.w);
  const cardH = 64;

  ctx.save();
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 8);
  ctx.fillStyle = 'rgba(18, 48, 63, 0.94)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const x = cardX + 18, y = cardY + 22;
  const halfW = barW / 2;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, halfW, 6);
  ctx.fillStyle = '#8fb3bf';
  ctx.fillRect(x + halfW, y, halfW, 6);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, barW, 6);

  ctx.fillStyle = '#e6eef0';
  ctx.font = '600 12px "Public Sans", system-ui, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText('0', x, y + 11);
  ctx.textAlign = 'center';
  ctx.fillText('2.5', x + halfW, y + 11);
  ctx.textAlign = 'right';
  ctx.fillText('5 km', x + barW + 18, y + 11);
  ctx.restore();

  drawNorthArrow(ctx, cardX + cardW - 30, cardY + 33);
}

function drawExportTitleCard(ctx, product, year, x, y, cardW) {
  const cfg = LEGENDS[product] || { title: product };
  const yearText = exportYearLabel(product, year);
  const titleText = `${cfg.title} | ${yearText}`;
  const subText = 'Manguluru District · Sentinel-2 MSI';
  const cardH = 76;

  ctx.save();
  roundRectPath(ctx, x, y, cardW, cardH, 8);
  ctx.fillStyle = 'rgba(18, 48, 63, 0.95)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#c8294b';
  ctx.fillRect(x, y, 5, cardH);

  let fontSize = 23;
  while (fontSize > 16) {
    ctx.font = `700 ${fontSize}px "Newsreader", Georgia, serif`;
    if (ctx.measureText(titleText).width <= cardW - 32) break;
    fontSize--;
  }
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(titleText, x + 16, y + 15);

  ctx.fillStyle = '#b9ccd2';
  ctx.font = '500 13px "Public Sans", system-ui, sans-serif';
  ctx.fillText(subText, x + 16, y + 48);
  ctx.restore();
}

function drawExportLegendCard(ctx, product, year, canvasW, canvasH, rightColX, rightColW, minTopY) {
  const cfg = LEGENDS[product];
  if (!cfg) return;
  const items = cfg.items || [];
  const compact = items.length > 10;
  const rowH = compact ? 25 : 30;
  const headerH = 66;
  const padX = 18;
  const cardW = rightColW;
  const cardH = headerH + items.length * rowH + 16;
  const x = rightColX;
  const y = Math.max(minTopY, canvasH - 24 - cardH);

  ctx.save();
  roundRectPath(ctx, x, y, cardW, cardH, 8);
  ctx.fillStyle = 'rgba(18, 48, 63, 0.95)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#8fb3bf';
  ctx.font = '700 11px "Public Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('LEGEND', x + padX, y + 14);

  ctx.fillStyle = '#ffffff';
  ctx.font = '600 18px "Newsreader", Georgia, serif';
  ctx.fillText(`${cfg.title} (${exportYearLabel(product, year)})`, x + padX, y + 31);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.moveTo(x + padX, y + headerH - 6);
  ctx.lineTo(x + cardW - padX, y + headerH - 6);
  ctx.stroke();

  const swW = 20, swH = compact ? 13 : 15;
  items.forEach((item, idx) => {
    const ry = y + headerH + idx * rowH;
    ctx.fillStyle = item.color;
    ctx.fillRect(x + padX, ry + 2, swW, swH);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + padX, ry + 2, swW, swH);

    ctx.fillStyle = '#eef5f7';
    ctx.font = compact ? '500 13px "Public Sans", system-ui, sans-serif' : '500 14px "Public Sans", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.label, x + padX + swW + 10, ry + 2 + swH / 2);
  });
  ctx.restore();
}

function renderExportFrame(ctx, canvasW, canvasH, product, year, rasterImg) {
  const rad = d => d * Math.PI / 180;
  const mercY = phi => Math.log(Math.tan(Math.PI / 4 + rad(phi) / 2));
  const mercW = rad(BOUNDS[1][1] - BOUNDS[0][1]);
  const mercH = mercY(BOUNDS[1][0]) - mercY(BOUNDS[0][0]);

  const pad = 24;
  const rightColW = 360;
  const gap = 22;
  const availW = canvasW - pad * 2 - rightColW - gap;
  const availH = canvasH - pad * 2;
  let mapW = availW;
  let mapH = Math.round(mapW * (mercH / mercW));
  if (mapH > availH) {
    mapH = availH;
    mapW = Math.round(mapH * (mercW / mercH));
  }
  const mapBox = {
    x: pad + Math.round((availW - mapW) / 2),
    y: pad + Math.round((availH - mapH) / 2),
    w: mapW,
    h: mapH
  };

  ctx.fillStyle = '#0d2330';
  ctx.fillRect(0, 0, canvasW, canvasH);

  ctx.save();
  ctx.fillStyle = '#0a1c26';
  ctx.fillRect(mapBox.x, mapBox.y, mapBox.w, mapBox.h);
  if (rasterImg) {
    ctx.globalAlpha = st.op;
    ctx.drawImage(rasterImg, mapBox.x, mapBox.y, mapBox.w, mapBox.h);
    ctx.globalAlpha = 1;
  }
  drawDistrictBoundary(ctx, mapBox);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(mapBox.x, mapBox.y, mapBox.w, mapBox.h);
  ctx.restore();

  const rightColX = canvasW - pad - rightColW;
  drawExportTitleCard(ctx, product, year, rightColX, pad, rightColW);
  drawScaleAndNorthCard(ctx, mapBox, rightColX, pad + 88, rightColW);
  drawExportLegendCard(ctx, product, year, canvasW, canvasH, rightColX, rightColW, pad + 164);
}

async function exportStaticPNG() {
  const canvasW = 1440, canvasH = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  const loaded = await loadExportImage(imgPath(st.p, st.y, 'full'));
  try {
    renderExportFrame(ctx, canvasW, canvasH, st.p, st.y, loaded.img);
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(b => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png');
    });
    saveBlob(`${exportSlug(st.p, st.y)}.png`, blob);
  } finally {
    loaded.cleanup();
  }
}

async function exportAnimatedVideo() {
  const frames = validYears(st.p);
  if (frames.length <= 1) return exportStaticPNG();

  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video export is not supported in this browser.');
  }
  const mimeCandidates = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm'
  ];
  const mimeType = mimeCandidates.find(t => MediaRecorder.isTypeSupported(t));
  if (!mimeType) {
    throw new Error('No supported video codec found for MediaRecorder.');
  }
  const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';

  const product = st.p;
  const loadedFrames = await Promise.all(frames.map(y => loadExportImage(imgPath(product, y, 'med'))));
  const canvasW = 1440, canvasH = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  const fps = 25;
  const frameMs = Math.max(800, +$('#speed').value || 2500);
  const totalMs = frames.length * frameMs;

  renderExportFrame(ctx, canvasW, canvasH, product, frames[0], loadedFrames[0].img);
  const stream = canvas.captureStream(fps);
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4500000 });
  const chunks = [];
  recorder.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };

  const done = new Promise((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.onerror = ev => reject(ev.error || new Error('Video recording error'));
  });

  try {
    recorder.start(250);
    const startTime = performance.now();
    await new Promise(resolve => {
      const interval = setInterval(() => {
        const elapsed = performance.now() - startTime;
        const idx = Math.min(frames.length - 1, Math.floor(elapsed / frameMs));
        renderExportFrame(ctx, canvasW, canvasH, product, frames[idx], loadedFrames[idx].img);
        if (dlCurrentBtn) {
          const msg = `Recording ${frames[idx]} (${idx + 1}/${frames.length})…`;
          dlCurrentBtn.title = msg;
          dlCurrentBtn.setAttribute('aria-label', msg);
        }
        if (elapsed >= totalMs) {
          clearInterval(interval);
          resolve();
        }
      }, 1000 / fps);
    });
    recorder.stop();
    const blob = await done;
    saveBlob(`${product}_${frames[0]}_${frames[frames.length - 1]}.${ext}`, blob);
  } finally {
    stream.getTracks().forEach(t => t.stop());
    loadedFrames.forEach(item => item.cleanup());
  }
}

function updateDownloads() {
  if (!dlCurrentBtn) return;
  const curTag = exportYearLabel(st.p, st.y);
  const tip = st.playing
    ? `Export animated video (${st.p} ${validYears(st.p)[0]}–${validYears(st.p).slice(-1)[0]})`
    : `Download current map PNG (${st.p} | ${curTag})`;
  dlCurrentBtn.title = tip;
  dlCurrentBtn.setAttribute('aria-label', tip);
}

if (dlCurrentBtn) {
  dlCurrentBtn.addEventListener('click', async e => {
    e.stopPropagation();
    if (isExporting) return;
    isExporting = true;
    dlCurrentBtn.disabled = true;
    dlCurrentBtn.classList.add('is-recording');
    try {
      if (st.playing && validYears(st.p).length > 1) {
        await exportAnimatedVideo();
      } else {
        await exportStaticPNG();
      }
    } catch (err) {
      const msg = err && err.name === 'SecurityError'
        ? 'Cannot export composed image over file:// due to browser canvas security. Open the site via a local server (e.g. python -m http.server).'
        : (err && err.message) || 'Export failed.';
      $('#bandline').textContent = msg;
    } finally {
      isExporting = false;
      dlCurrentBtn.disabled = false;
      dlCurrentBtn.classList.remove('is-recording');
      updateDownloads();
    }
  });
}

renderMeasurement();

function update() {
  const avail = validYears(st.p);
  if (avail.length && !avail.includes(st.y)) {
    st.y = avail.reduce((best, y) => Math.abs(y - st.y) < Math.abs(best - st.y) ? y : best, avail[0]);
  }
  $('#badge').textContent = isChange(st.p)
    ? 'Change 2018–2026'
    : (isIndex(st.p) ? `${st.p} Jan ${st.y}` : `${st.p} ${st.y}`);
  $('#badge').classList.toggle('is-playing', st.playing);
  $('#bandline').textContent = `${isChange(st.p) ? 'Change Detection' : st.p}: ${BANDS[st.p]}`;
  $('#play').disabled = avail.length <= 1;
  const disabledTip = isChange(st.p)
    ? 'Change Detection spans 2018–2026'
    : (isLulc(st.p) ? 'LULC is available for 2018 and 2026' : 'January spectral indices are available for 2018 and 2026');
  document.querySelectorAll('#years button').forEach(b => {
    const yr = +b.dataset.y, ok = avail.includes(yr);
    b.disabled = !ok;
    b.title = ok ? `Show ${yr}` : disabledTip;
    b.setAttribute('aria-pressed', ok && yr === st.y);
  });
  document.querySelectorAll('#prod button').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === st.p));
  renderLegend();
  updateDownloads();
  if (typeof window.syncAnalyticsChart === 'function') window.syncAnalyticsChart(st.p);
  show();
}

/* year buttons */
YEARS.forEach(y => {
  const b = document.createElement('button');
  b.textContent = y; b.dataset.y = y;
  b.onclick = () => { stop(); st.y = y; update(); };
  $('#years').appendChild(b);
});

/* product toggle (snaps to valid epoch when switching to 2-year or static layers) */
document.querySelectorAll('#prod button').forEach(b => b.onclick = () => {
  st.p = b.dataset.p;
  const avail = validYears(st.p);
  if (avail.length <= 1) stop();
  update();
  (avail.length ? avail : [null]).forEach(y => (new Image()).src = imgPath(st.p, y, 'med'));   // warm the cache
});

/* play / pause */
function step() {
  const avail = validYears(st.p);
  if (avail.length <= 1) return;
  const idx = avail.indexOf(st.y);
  st.y = avail[(idx + 1) % avail.length];
  update();
}
function play() {
  st.playing = true; $('#play').textContent = 'Pause'; $('#play').setAttribute('aria-pressed', true);
  validYears(st.p).forEach(y => (new Image()).src = imgPath(st.p, y, 'med'));
  step(); timer = setInterval(step, +$('#speed').value);
}
function stop() {
  if (!st.playing) return;
  st.playing = false; clearInterval(timer); $('#play').textContent = 'Play'; $('#play').setAttribute('aria-pressed', false);
  $('#badge').classList.remove('is-playing');
  updateDownloads();
  show();
}
$('#play').onclick = () => st.playing ? stop() : play();
$('#speed').onchange = () => { if (st.playing) { clearInterval(timer); timer = setInterval(step, +$('#speed').value); } };

/* opacity and zoom-dependent detail */
$('#op').oninput = e => { st.op = +e.target.value; if (cur) cur.setOpacity(st.op); };
map.on('zoomend', () => { if (!st.playing) show(); });

update();

/* ---------- Area of Interest interactive sliders ---------- */
(function aoiSliders() {
  const track = $('#aoiTrack'), viewport = $('#aoiViewport');
  if (!track || !viewport) return;

  const slides = Array.from(track.children);
  const dotsWrap = $('#aoiDots');
  const dots = Array.from(document.querySelectorAll('.aoi-dot'));
  const progressBar = $('#aoiProgressBar');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let curSlide = 0, tourTimer = null, demoSweepPlayed = false, demoRaf = null;

  const syncHeight = () => {
    if (slides[curSlide]) viewport.style.height = `${slides[curSlide].offsetHeight + 4}px`;
  };

  const stopTour = () => {
    if (tourTimer) {
      clearInterval(tourTimer);
      tourTimer = null;
    }
    if (dotsWrap) dotsWrap.classList.add('is-paused');
  };

  const startTour = () => {
    if (tourTimer) clearInterval(tourTimer);
    if (dotsWrap) dotsWrap.classList.remove('is-paused');
    tourTimer = setInterval(() => goToSlide((curSlide + 1) % slides.length, false), 5000);
  };

  const goToSlide = (idx, userAction = true) => {
    if (userAction) stopTour();
    curSlide = Math.max(0, Math.min(slides.length - 1, idx));
    track.style.transform = `translateX(-${curSlide * 100}%)`;
    slides.forEach((s, i) => s.classList.toggle('is-active', i === curSlide));
    dots.forEach((d, i) => {
      const active = i === curSlide;
      d.classList.toggle('is-active', active);
      d.setAttribute('aria-selected', active);
    });
    if (progressBar) progressBar.style.width = `${((curSlide + 1) / slides.length) * 100}%`;
    syncHeight();
    if (curSlide === 1 && !demoSweepPlayed && !reducedMotion) runWipeDemo();
  };

  dots.forEach(d => d.addEventListener('click', () => goToSlide(+d.dataset.slide, true)));
  if (dotsWrap) {
    dotsWrap.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') {
        const nextIdx = (curSlide + 1) % slides.length;
        goToSlide(nextIdx, true);
        if (dots[nextIdx]) dots[nextIdx].focus();
      } else if (e.key === 'ArrowLeft') {
        const prevIdx = (curSlide - 1 + slides.length) % slides.length;
        goToSlide(prevIdx, true);
        if (dots[prevIdx]) dots[prevIdx].focus();
      }
    });
  }
  window.addEventListener('resize', syncHeight);

  /* Wipe comparison slider on Slide 2 */
  const compareRange = $('#aoiCompareRange'), leftImg = $('#cmpLeftImg'), rightImg = $('#cmpRightImg');
  const leftTag = $('#cmpLeftTag'), rightTag = $('#cmpRightTag'), divider = $('#cmpDivider'), knob = $('#cmpKnob');
  const splitReadout = $('#aoiSplitReadout');
  const presets = {
    'tcc-fcc': { lSrc: imgPath('TCC', 2026, 'med'), rSrc: imgPath('FCC', 2026, 'med'), lTxt: 'TCC 2026', rTxt: 'FCC 2026' },
    'tcc-years': { lSrc: imgPath('TCC', 2018, 'med'), rSrc: imgPath('TCC', 2026, 'med'), lTxt: 'TCC 2018', rTxt: 'TCC 2026' },
    'fcc-years': { lSrc: imgPath('FCC', 2018, 'med'), rSrc: imgPath('FCC', 2026, 'med'), lTxt: 'FCC 2018', rTxt: 'FCC 2026' }
  };

  const applySplit = val => {
    const pct = Math.max(5, Math.min(95, Math.round(+val)));
    leftImg.style.clipPath = `inset(0 ${100 - pct}% 0 0)`;
    divider.style.left = `${pct}%`;
    knob.style.left = `${pct}%`;
    compareRange.value = pct;
    splitReadout.textContent = `${leftTag.textContent}: ${pct}% · ${rightTag.textContent}: ${100 - pct}%`;
  };

  function runWipeDemo() {
    demoSweepPlayed = true;
    const start = performance.now(), dur = 1600;
    const tick = now => {
      const t = Math.min(1, (now - start) / dur);
      const val = 50 + Math.sin(t * Math.PI * 2) * 20;
      applySplit(val);
      if (t < 1) demoRaf = requestAnimationFrame(tick);
      else applySplit(50);
    };
    demoRaf = requestAnimationFrame(tick);
  }

  compareRange.addEventListener('input', e => {
    if (demoRaf) { cancelAnimationFrame(demoRaf); demoRaf = null; }
    stopTour();
    applySplit(e.target.value);
  });
  document.querySelectorAll('.aoi-preset').forEach(btn => btn.addEventListener('click', () => {
    if (demoRaf) { cancelAnimationFrame(demoRaf); demoRaf = null; }
    stopTour();
    const cfg = presets[btn.dataset.mode];
    if (!cfg) return;
    document.querySelectorAll('.aoi-preset').forEach(b => b.setAttribute('aria-pressed', b === btn));
    leftImg.src = cfg.lSrc; rightImg.src = cfg.rSrc;
    leftTag.textContent = cfg.lTxt; rightTag.textContent = cfg.rTxt;
    applySplit(compareRange.value);
  }));
  track.querySelectorAll('img').forEach(img => img.addEventListener('load', syncHeight));
  applySplit(50);

  goToSlide(0, false);
  startTour();
})();

/* ---------- Scroll-spy navbar & gentle section reveal ---------- */
(function scrollPolish() {
  const navLinks = Array.from(document.querySelectorAll('.top nav a[href^="#"]'));
  const sections = navLinks.map(a => $(a.getAttribute('href'))).filter(Boolean);

  if ('IntersectionObserver' in window && sections.length) {
    const spy = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        navLinks.forEach(a => a.setAttribute('aria-current', a.getAttribute('href') === `#${entry.target.id}` ? 'true' : 'false'));
      });
    }, { rootMargin: '-35% 0px -55% 0px', threshold: 0 });
    sections.forEach(sec => spy.observe(sec));
  }

  const reveals = Array.from(document.querySelectorAll('.reveal'));
  if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const revObs = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revObs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08 });
    reveals.forEach(el => revObs.observe(el));
  } else {
    reveals.forEach(el => el.classList.add('is-visible'));
  }
})();
