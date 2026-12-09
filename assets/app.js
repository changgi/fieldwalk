/*!
 * app.js — Fieldwalk 화면. 계산은 fieldwalk.js, 이 파일은 입력·그리기·내보내기만 한다.
 */
import { parsePlaces, plan, toMarkdown, toCSV, summary, hhmm, modeLabel, MODES, VERSION } from "./fieldwalk.js";

const $ = (s) => document.querySelector(s);
const LANG = () => (document.documentElement.lang === "en" ? "en" : "ko");
const EN = LANG() === "en";

const T = {
  ko: {
    ready: (n, e) => `지점 ${n}곳 · 읽지 못한 줄 ${e}개`,
    readyShort: (n) => `지점 ${n}곳`,
    empty: "지점을 기다리는 중입니다.",
    none: "계산할 지점이 없습니다.",
    errHead: "읽지 못한 줄",
    errAllOk: "모든 줄을 읽었습니다.",
    reasons: { fields: "이름·위도·경도 세 값이 필요합니다", lat: "위도는 -90~90 사이 숫자여야 합니다", lng: "경도는 -180~180 사이 숫자여야 합니다", dwell: "체류 분은 0~720 사이여야 합니다", name: "이름이 비어 있습니다" },
    cols: ["순서", "지점", "도착", "체류", "앞 구간", "바꾸기"],
    kpis: { stops: "지점", km: "직선거리", moved: "우회 반영", days: "일" },
    dayFirst: "그날 첫 지점 — 이동은 일정에 넣지 않음",
    leg: (l) => `${l.km}km · ${l.minutes}분 · ${l.compass} ${l.bearing}°`,
    mapNote: (n) => `지점 ${n}곳 · 순서대로`,
    scale: (k) => `축척 1px ≈ ${k}km`,
    bounds: (b) => `위도 ${b.south}~${b.north} · 경도 ${b.west}~${b.east}`,
    reportStatus: "보고서 · 인쇄 대화상자에서 PDF로 저장할 수 있습니다.",
    copied: "복사했습니다.",
    copyFail: "복사하지 못했습니다. 브라우저 권한을 확인해 주세요.",
    savedMd: "Markdown 파일을 저장했습니다.",
    savedCsv: "CSV 파일을 저장했습니다.",
    emptyFix: "지점을 두 곳 이상 넣으면 순서를 계산합니다.",
    manual: "직접 지정한 순서",
    auto: "자동 정렬(최근접 + 2-opt)",
    up: "위로", down: "아래로",
    dayTitle: (i) => `DAY ${i}`,
    dayMeta: (n, span, travel, dwell) => `${n}곳 · ${span}분 · 이동 ${travel}분 · 체류 ${dwell}분`,
    modeName: (m) => modeLabel(m, "ko"),
    start: "출발 지점",
  },
  en: {
    ready: (n, e) => `${n} stops · ${e} lines not read`,
    readyShort: (n) => `${n} stops`,
    empty: "Waiting for stops.",
    none: "There are no stops to compute.",
    errHead: "Lines not read",
    errAllOk: "Every line was read.",
    reasons: { fields: "needs a name, latitude and longitude", lat: "latitude must be between -90 and 90", lng: "longitude must be between -180 and 180", dwell: "stay must be 0–720 minutes", name: "the name is empty" },
    cols: ["#", "Stop", "Arrive", "Stay", "Leg", "Move"],
    kpis: { stops: "stops", km: "straight km", moved: "with detour", days: "day(s)" },
    dayFirst: "First stop of the day — travel not counted",
    leg: (l) => `${l.km}km · ${l.minutes}min · ${l.compass} ${l.bearing}°`,
    mapNote: (n) => `${n} stops · in order`,
    scale: (k) => `scale 1px ≈ ${k}km`,
    bounds: (b) => `lat ${b.south}–${b.north} · lng ${b.west}–${b.east}`,
    reportStatus: "Report · use the print dialog to save as PDF.",
    copied: "Copied.",
    copyFail: "Could not copy. Check the browser permission.",
    savedMd: "Saved the Markdown file.",
    savedCsv: "Saved the CSV file.",
    emptyFix: "Add at least two stops to compute an order.",
    manual: "Manual order",
    auto: "Optimised (nearest neighbour + 2-opt)",
    up: "Move up", down: "Move down",
    dayTitle: (i) => `DAY ${i}`,
    dayMeta: (n, span, travel, dwell) => `${n} stops · ${span} min · travel ${travel} min · on site ${dwell} min`,
    modeName: (m) => modeLabel(m, "en"),
    start: "Start",
  },
};
const t = T[EN ? "en" : "ko"];
let state = { places: [], errors: [], result: null, manualOrder: null };

async function loadSample() {
  const file = `data/sample-seoul-${EN ? "en" : "ko"}.md`;
  try {
    const res = await fetch(file, { cache: "no-store" });
    if (!res.ok) throw new Error(String(res.status));
    $("#places-text").value = await res.text();
    state.manualOrder = null;
    run();
    document.getElementById("order").scrollIntoView({ block: "start", behavior: "smooth" });
  } catch (err) {
    $("#input-status").textContent = `${file} — ${err.message}`;
  }
}

function run(order = null) {
  const parsed = parsePlaces($("#places-text").value);
  state.places = parsed.places;
  state.errors = parsed.errors;
  if (!parsed.places.length) {
    state.result = plan([], { mode: $("#mode").value, dayMinutes: Number($("#day-minutes").value) });
    drawEmpty();
    return;
  }
  const startIdx = Math.max(0, Math.min(parsed.places.length - 1, Number($("#start-select").value) || 0));
  const result = plan(parsed.places, {
    mode: $("#mode").value,
    dayMinutes: Number($("#day-minutes").value) || 420,
    roundTrip: $("#round-trip").checked,
    startIdx,
    order: order || state.manualOrder || undefined,
  });
  state.result = result;
  draw(result);
}

function drawEmpty() {
  $("#input-status").textContent = t.empty;
  $("#order-table tbody").textContent = "";
  $("#kpis").textContent = "";
  $("#day-cards").textContent = "";
  $("#map-wrap").textContent = "";
  $("#map-note").textContent = "—";
  $("#map-scale").textContent = "";
  $("#map-bounds").textContent = "";
  const ol = $("#report-body");
  ol.textContent = "";
  const li = document.createElement("li");
  li.textContent = t.none;
  ol.appendChild(li);
  drawErrors();
}

function draw(result) {
  $("#input-status").textContent = t.ready(state.places.length, state.errors.length);
  drawErrors();
  drawStartSelect();
  drawOrder(result);
  drawKpis(result);
  drawMap(result);
  drawDays(result);
  drawReport(result);
}

function drawErrors() {
  const ul = $("#parse-errors");
  ul.textContent = "";
  if (!state.errors.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = t.errAllOk;
    ul.appendChild(li);
    return;
  }
  for (const e of state.errors.slice(0, 6)) {
    const li = document.createElement("li");
    li.textContent = `L${e.line} — ${t.reasons[e.reason] || e.reason}: ${e.text}`;
    ul.appendChild(li);
  }
}

function drawStartSelect() {
  const sel = $("#start-select");
  const prev = sel.value;
  sel.textContent = "";
  state.places.forEach((p, i) => {
    const o = document.createElement("option");
    o.value = String(i);
    o.textContent = p.name;
    sel.appendChild(o);
  });
  if (prev && Number(prev) < state.places.length) sel.value = prev;
}

function drawOrder(result) {
  const tb = $("#order-table tbody");
  tb.textContent = "";
  if (!result.stops.length) return;
  let pos = 0;
  for (const day of result.days) {
    for (const s of day.stops) {
      const tr = document.createElement("tr");
      const idx = document.createElement("td");
      idx.className = "num";
      idx.textContent = String(pos + 1);
      const name = document.createElement("td");
      name.className = "name";
      name.textContent = s.place.name;
      const arrive = document.createElement("td");
      arrive.className = "num";
      arrive.textContent = hhmm(s.startMin);
      const stay = document.createElement("td");
      stay.className = "num";
      stay.textContent = `${s.place.dwell}`;
      const leg = document.createElement("td");
      leg.textContent = s.leg ? t.leg(s.leg) : (pos === 0 ? "—" : t.dayFirst);
      const ctrl = document.createElement("td");
      const at = pos;
      const box = document.createElement("span");
      box.className = "move";
      const up = document.createElement("button");
      up.type = "button";
      up.textContent = "↑";
      up.setAttribute("aria-label", t.up);
      up.disabled = at === 0;
      up.addEventListener("click", () => move(at, -1));
      const down = document.createElement("button");
      down.type = "button";
      down.textContent = "↓";
      down.setAttribute("aria-label", t.down);
      down.disabled = at === result.order.length - 1;
      down.addEventListener("click", () => move(at, 1));
      box.append(up, down);
      ctrl.appendChild(box);
      tr.append(idx, name, arrive, stay, leg, ctrl);
      tb.appendChild(tr);
      pos++;
    }
  }
}

function move(pos, dir) {
  const r = state.result;
  if (!r || !r.order.length) return;
  const order = r.order.slice();
  const j = pos + dir;
  if (j < 0 || j >= order.length) return;
  [order[pos], order[j]] = [order[j], order[pos]];
  state.manualOrder = order;
  run(order);
}

function drawKpis(result) {
  const box = $("#kpis");
  box.textContent = "";
  const items = [
    [String(result.totals.stops), t.kpis.stops],
    [`${result.totals.km} km`, t.kpis.km],
    [`${result.totals.movedKm} km`, t.kpis.moved],
    [String(result.totals.days), t.kpis.days],
  ];
  for (const [v, label] of items) {
    const d = document.createElement("div");
    d.className = "kpi";
    const b = document.createElement("b");
    b.textContent = v;
    const sp = document.createElement("span");
    sp.textContent = label;
    d.append(b, sp);
    box.appendChild(d);
  }
}

function drawMap(result) {
  const wrap = $("#map-wrap");
  wrap.textContent = "";
  if (!result.map) return;
  const m = result.map;
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${m.width} ${m.height}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", EN ? "Field route drawing" : "답사 경로 도해");
  const defs = document.createElementNS(NS, "defs");
  const bg = document.createElementNS(NS, "pattern");
  bg.setAttribute("id", "grid");
  bg.setAttribute("width", "50");
  bg.setAttribute("height", "50");
  bg.setAttribute("patternUnits", "userSpaceOnUse");
  const line = document.createElementNS(NS, "path");
  line.setAttribute("d", "M 50 0 L 0 0 0 50");
  line.setAttribute("fill", "none");
  line.setAttribute("stroke", "#e8e2d2");
  line.setAttribute("stroke-width", "1");
  bg.appendChild(line);
  defs.appendChild(bg);
  svg.appendChild(defs);
  const rect = document.createElementNS(NS, "rect");
  rect.setAttribute("width", String(m.width));
  rect.setAttribute("height", String(m.height));
  rect.setAttribute("fill", "#fbf8ee");
  svg.appendChild(rect);
  const grid = document.createElementNS(NS, "rect");
  grid.setAttribute("width", String(m.width));
  grid.setAttribute("height", String(m.height));
  grid.setAttribute("fill", "url(#grid)");
  svg.appendChild(grid);

  const poly = document.createElementNS(NS, "polyline");
  poly.setAttribute("points", m.path);
  poly.setAttribute("fill", "none");
  poly.setAttribute("stroke", "#a1502f");
  poly.setAttribute("stroke-width", "3.5");
  poly.setAttribute("stroke-linejoin", "round");
  poly.setAttribute("stroke-linecap", "round");
  poly.setAttribute("stroke-dasharray", result.manual ? "10 7" : "");
  svg.appendChild(poly);

  const orderIndex = new Map(result.order.map((idx, i) => [idx, i]));
  m.points.forEach((p) => {
    const i = orderIndex.get(p.index);
    const g = document.createElementNS(NS, "g");
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", String(p.x));
    c.setAttribute("cy", String(p.y));
    c.setAttribute("r", "13");
    c.setAttribute("fill", "#243b2f");
    g.appendChild(c);
    const num = document.createElementNS(NS, "text");
    num.setAttribute("x", String(p.x));
    num.setAttribute("y", String(p.y + 5));
    num.setAttribute("text-anchor", "middle");
    num.setAttribute("font-family", "ui-monospace, monospace");
    num.setAttribute("font-size", "12.5");
    num.setAttribute("font-weight", "700");
    num.setAttribute("fill", "#fffdf7");
    num.textContent = String(i + 1);
    g.appendChild(num);
    const label = document.createElementNS(NS, "text");
    label.setAttribute("font-family", "system-ui, sans-serif");
    label.setAttribute("font-size", "13.5");
    label.setAttribute("fill", "#2b362e");
    const text = p.name.length > 22 ? p.name.slice(0, 21) + "…" : p.name;
    label.textContent = text;
    const wpx = Math.min(240, text.length * 8.4);
    const spots = [
      { dx: 18, dy: -14, anchor: "start" },
      { dx: 18, dy: 26, anchor: "start" },
      { dx: -18, dy: -14, anchor: "end" },
      { dx: -18, dy: 26, anchor: "end" },
    ];
    const others = m.points.filter((q) => q.index !== p.index);
    let best = spots[0];
    let bestHits = Infinity;
    for (const spot of spots) {
      const x1 = spot.anchor === "start" ? p.x + spot.dx : p.x + spot.dx - wpx;
      const y1 = p.y + spot.dy - 12;
      const hits = others.filter((q) => q.x > x1 - 10 && q.x < x1 + wpx + 10 && q.y > y1 - 6 && q.y < y1 + 22).length;
      if (hits < bestHits) { bestHits = hits; best = spot; }
    }
    label.setAttribute("x", String(p.x + best.dx));
    label.setAttribute("y", String(p.y + best.dy));
    label.setAttribute("text-anchor", best.anchor);
    g.appendChild(label);
    svg.appendChild(g);
  });

  const barW = 120;
  const bar = document.createElementNS(NS, "g");
  const barLine = document.createElementNS(NS, "path");
  barLine.setAttribute("d", `M 34 ${m.height - 34} h ${barW}`);
  barLine.setAttribute("stroke", "#243b2f");
  barLine.setAttribute("stroke-width", "4");
  bar.appendChild(barLine);
  const barText = document.createElementNS(NS, "text");
  barText.setAttribute("x", "34");
  barText.setAttribute("y", String(m.height - 44));
  barText.setAttribute("font-family", "ui-monospace, monospace");
  barText.setAttribute("font-size", "12");
  barText.setAttribute("fill", "#5f5a4c");
  barText.textContent = `≈ ${Math.round(barW * m.kmPerPx * 10) / 10} km`;
  bar.appendChild(barText);
  svg.appendChild(bar);

  const north = document.createElementNS(NS, "g");
  const nArrow = document.createElementNS(NS, "path");
  nArrow.setAttribute("d", `M ${m.width - 46} 52 l 9 22 -9 -7 -9 7 z`);
  nArrow.setAttribute("fill", "#243b2f");
  north.appendChild(nArrow);
  const nText = document.createElementNS(NS, "text");
  nText.setAttribute("x", String(m.width - 46));
  nText.setAttribute("y", "44");
  nText.setAttribute("text-anchor", "middle");
  nText.setAttribute("font-family", "ui-monospace, monospace");
  nText.setAttribute("font-size", "13");
  nText.setAttribute("fill", "#243b2f");
  nText.textContent = "N";
  north.appendChild(nText);
  svg.appendChild(north);

  wrap.appendChild(svg);
  $("#map-note").textContent = t.mapNote(m.points.length);
  $("#map-scale").textContent = t.scale(m.kmPerPx);
  $("#map-bounds").textContent = t.bounds(m.bounds);
  $("#map-wrap").setAttribute("aria-label", `${t.mapNote(m.points.length)}. ${t.scale(m.kmPerPx)}.`);
}

function drawDays(result) {
  const box = $("#day-cards");
  box.textContent = "";
  for (const day of result.days) {
    const card = document.createElement("article");
    card.className = "daycard";
    const h = document.createElement("h3");
    h.textContent = t.dayTitle(day.index);
    const meta = document.createElement("p");
    meta.className = "daycard__meta";
    meta.textContent = t.dayMeta(day.stops.length, day.spanMin, day.travelMin, day.dwellMin);
    const ol = document.createElement("ol");
    day.stops.forEach((s) => {
      const li = document.createElement("li");
      const time = document.createElement("time");
      time.textContent = `${hhmm(s.startMin)}–${hhmm(s.endMin)}`;
      const name = document.createElement("span");
      name.textContent = s.place.name;
      const em = document.createElement("em");
      em.textContent = s.leg ? t.leg(s.leg) : t.dayFirst;
      name.appendChild(em);
      li.append(time, name);
      ol.appendChild(li);
    });
    card.append(h, meta, ol);
    box.appendChild(card);
  }
}

function drawReport(result) {
  const ol = $("#report-body");
  ol.textContent = "";
  if (!result.stops.length) {
    const li = document.createElement("li");
    li.textContent = t.none;
    ol.appendChild(li);
    return;
  }
  for (const line of summary(result, EN ? "en" : "ko")) {
    const li = document.createElement("li");
    li.textContent = line;
    ol.appendChild(li);
  }
}

function saveFile(name, text, type) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function stamp() {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
}

async function copyText(text, el) {
  try {
    await navigator.clipboard.writeText(text);
    el.textContent = t.copied;
  } catch (e) {
    el.textContent = t.copyFail;
  }
}

$("#run-btn").addEventListener("click", () => { state.manualOrder = null; run(); });
$("#clear-btn").addEventListener("click", () => { $("#places-text").value = ""; state.manualOrder = null; run(); });
$("#load-sample").addEventListener("click", loadSample);
$("#sample-btn").addEventListener("click", loadSample);
$("#file-input").addEventListener("change", async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  $("#places-text").value = await file.text();
  state.manualOrder = null;
  run();
});
$("#mode").addEventListener("change", () => { state.manualOrder = null; run(); });
$("#day-minutes").addEventListener("change", () => { state.manualOrder = null; run(); });
$("#round-trip").addEventListener("change", () => { state.manualOrder = null; run(); });
$("#start-select").addEventListener("change", () => { state.manualOrder = null; run(); });
$("#copy-report").addEventListener("click", () => {
  const r = state.result;
  if (!r || !r.stops.length) return;
  copyText(summary(r, EN ? "en" : "ko").join("\n"), $("#report-status"));
});
$("#export-md").addEventListener("click", () => {
  const r = state.result;
  if (!r || !r.stops.length) return;
  saveFile(`fieldwalk-${stamp()}.md`, toMarkdown(r, EN ? "en" : "ko"), "text/markdown;charset=utf-8");
  $("#report-status").textContent = t.savedMd;
});
$("#export-csv").addEventListener("click", () => {
  const r = state.result;
  if (!r || !r.stops.length) return;
  saveFile(`fieldwalk-${stamp()}.csv`, toCSV(r), "text/csv;charset=utf-8");
  $("#report-status").textContent = t.savedCsv;
});
$("#print-report").addEventListener("click", () => window.print());

loadSample();
