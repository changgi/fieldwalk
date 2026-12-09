/*!
 * fieldwalk.js — 「답사 하루의 순서」 경로 엔진 (의존 0, 네트워크 0)
 *
 * 입력: 지점 목록(이름, 위도, 경도, 체류 분)
 * 출력: 방문 순서(최근접 + 2-opt) · 구간 거리·방위·이동 시간 · 하루 단위 일정 · 도해 좌표 · 보고서
 *
 * 원칙
 *  - 거리는 대권(haversine) 직선거리다. 도로가 아니다. 우회계수(기본 1.35)를 곱해 이동 시간을 낸다.
 *  - 첫 지점까지의 이동은 세지 않는다(숙소·출발지가 정해지지 않았으므로).
 *  - 순서는 결정적이다. 같은 입력이면 같은 순서가 나온다(동점은 입력 순서).
 */

export const VERSION = "1.0.0";
export const RULE_DATE = "2026-12";
export const MODES = {
  walk: { labelKo: "도보", labelEn: "Walking", kmh: 4.2 },
  bike: { labelKo: "자전거", labelEn: "Bicycle", kmh: 15 },
  transit: { labelKo: "대중교통", labelEn: "Transit", kmh: 18 },
  drive: { labelKo: "승용차", labelEn: "Car", kmh: 28 },
};
export const DETOUR = 1.35;

const R = 6371.0088;
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const round1 = (n) => Math.round(n * 10) / 10;
const round2 = (n) => Math.round(n * 100) / 100;
export const normalize = (s) => String(s || "").replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ");

export function haversine(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function bearing(a, b) {
  const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

const COMPASS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
export function compass(b) {
  return COMPASS[Math.round(b / 22.5) % 16];
}

export function parsePlaces(text) {
  const places = [];
  const errors = [];
  const lines = normalize(text).split("\n");
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith("#")) return;
    const parts = line.split(/\t|\||,/).map((p) => p.trim());
    if (parts.length < 3) {
      errors.push({ line: i + 1, reason: "fields", text: line.slice(0, 60) });
      return;
    }
    const name = parts[0];
    const lat = Number(parts[1]);
    const lng = Number(parts[2]);
    const dwell = parts.length > 3 && parts[3] ? Number(parts[3]) : null;
    if (!name) { errors.push({ line: i + 1, reason: "name", text: line.slice(0, 60) }); return; }
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) { errors.push({ line: i + 1, reason: "lat", text: parts[1] }); return; }
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) { errors.push({ line: i + 1, reason: "lng", text: parts[2] }); return; }
    if (dwell !== null && (!Number.isFinite(dwell) || dwell < 0 || dwell > 720)) { errors.push({ line: i + 1, reason: "dwell", text: parts[3] }); return; }
    places.push({ name, lat, lng, dwell: dwell === null ? 30 : Math.round(dwell), line: i + 1 });
  });
  return { places, errors };
}

function distMatrix(places) {
  return places.map((a) => places.map((b) => haversine(a, b)));
}

/** 최근접 이웃 + 2-opt. startIdx 는 고정. 순환(roundTrip)이면 되돌아오는 구간도 비용에 넣는다. */
export function orderIndices(places, startIdx = 0, roundTrip = false) {
  const n = places.length;
  if (n <= 1) return [0];
  const d = distMatrix(places);
  const cost = (a, b) => d[a][b];
  const tourCost = (tour) => {
    let c = 0;
    for (let i = 0; i + 1 < tour.length; i++) c += cost(tour[i], tour[i + 1]);
    if (roundTrip && tour.length > 1) c += cost(tour[tour.length - 1], startIdx);
    return c;
  };
  const left = new Set(Array.from({ length: n }, (_, i) => i));
  left.delete(startIdx);
  const tour = [startIdx];
  let cur = startIdx;
  while (left.size) {
    let best = -1;
    let bestD = Infinity;
    for (const j of [...left].sort((a, b) => a - b)) {
      const dd = cost(cur, j);
      if (dd < bestD - 1e-9) { bestD = dd; best = j; }
    }
    tour.push(best);
    left.delete(best);
    cur = best;
  }
  let improved = true;
  let passes = 0;
  while (improved && passes < 60) {
    improved = false;
    passes++;
    for (let i = 1; i < n - 1; i++) {
      for (let j = i + 1; j < n; j++) {
        const next = tour.slice(0, i).concat(tour.slice(i, j + 1).reverse(), tour.slice(j + 1));
        if (tourCost(next) < tourCost(tour) - 1e-9) {
          for (let k = 0; k < n; k++) tour[k] = next[k];
          improved = true;
        }
      }
    }
  }
  return tour;
}

const speedOf = (mode) => (MODES[mode] || MODES.walk).kmh;
export const travelMinutes = (km, mode) => Math.max(1, Math.ceil((km * DETOUR * 60) / speedOf(mode)));

/** 순서·구간·일정·도해를 한 번에 계산한다. */
export function plan(places, opts = {}) {
  const mode = MODES[opts.mode] ? opts.mode : "walk";
  const dayMinutes = clamp(Number(opts.dayMinutes) || 420, 60, 1440);
  const roundTrip = !!opts.roundTrip;
  const startIdx = Number.isInteger(opts.startIdx) && opts.startIdx >= 0 && opts.startIdx < places.length ? opts.startIdx : 0;
  const empty = {
    mode, dayMinutes, roundTrip, startIdx, order: [], stops: [], legs: [], days: [],
    totals: { stops: 0, km: 0, movedKm: 0, travelMin: 0, dwellMin: 0, days: 0 },
    map: null, warnings: [], places: [],
  };
  if (!places.length) return empty;

  const manual = Array.isArray(opts.order) && opts.order.length === places.length && new Set(opts.order).size === places.length;
  const order = manual ? opts.order.slice() : orderIndices(places, startIdx, roundTrip);
  const legs = [];
  let km = 0;
  for (let i = 0; i + 1 < order.length; i++) {
    const a = places[order[i]];
    const b = places[order[i + 1]];
    const d = haversine(a, b);
    km += d;
    legs.push({ from: order[i], to: order[i + 1], km: round2(d), bearing: Math.round(bearing(a, b)), compass: compass(bearing(a, b)), minutes: travelMinutes(d, mode) });
  }
  if (roundTrip && order.length > 1) {
    const a = places[order[order.length - 1]];
    const b = places[startIdx];
    const d = haversine(a, b);
    legs.push({ from: order[order.length - 1], to: startIdx, km: round2(d), bearing: Math.round(bearing(a, b)), compass: compass(bearing(a, b)), minutes: travelMinutes(d, mode), back: true });
  }

  // 하루 나누기 — 각 날의 첫 지점까지 이동(전날 위치에서 재출발)은 그날 일정에 넣지 않는다.
  const days = [];
  let cur = null;
  const openDay = () => {
    cur = { index: days.length + 1, stops: [], travelKm: 0, travelMin: 0, dwellMin: 0, spanMin: 0, lastMin: 0 };
    days.push(cur);
  };
  openDay();
  order.forEach((idx, pos) => {
    const p = places[idx];
    const leg = pos > 0 ? legs[pos - 1] : null;
    const extra = (leg ? leg.minutes : 0) + p.dwell;
    let firstOfDay = !cur.stops.length;
    if (!firstOfDay && cur.spanMin + extra > dayMinutes) {
      openDay();
      firstOfDay = true;
    }
    if (firstOfDay && leg) leg.skip = true;          // 날이 바뀌는 구간 — 합계에서도 뺀다
    const startMin = firstOfDay ? 0 : cur.lastMin + leg.minutes;
    const endMin = startMin + p.dwell;
    cur.stops.push({ index: idx, place: p, leg: firstOfDay ? null : leg, startMin, endMin });
    cur.spanMin = endMin;
    cur.lastMin = endMin;
    if (!firstOfDay && leg) { cur.travelKm += leg.km; cur.travelMin += leg.minutes; }
    cur.dwellMin += p.dwell;
  });

  const used = legs.filter((l) => !l.skip);
  const straight = used.reduce((n, l) => n + l.km, 0);
  const totals = {
    stops: order.length,
    km: round1(straight),
    movedKm: round1(straight * DETOUR),
    travelMin: used.reduce((n, l) => n + l.minutes, 0),
    dwellMin: places.reduce((n, p) => n + p.dwell, 0),
    days: days.length,
  };
  const warnings = [];
  if (roundTrip && order.length > 1) warnings.push("round_trip");
  if (places.length > 12) warnings.push("many_stops");
  if (days.length > 3) warnings.push("many_days");

  return {
    mode, dayMinutes, roundTrip, startIdx, manual, order, stops: order.map((idx) => places[idx]), legs, days,
    totals, map: project(places, order, legs), warnings,
  };
}

function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

/** 등장방형 도해 — 위도 평균의 cos 로 경도 폭을 줄여 형태를 지킨다. */
export function project(places, order, legs) {
  if (!places.length) return null;
  const W = 1000, H = 620, PAD = 54;
  const meanLat = places.reduce((n, p) => n + p.lat, 0) / places.length;
  const k = Math.cos(rad(meanLat));
  const xs = places.map((p) => p.lng * k);
  const ys = places.map((p) => p.lat);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const spanX = Math.max(1e-9, maxX - minX);
  const spanY = Math.max(1e-9, maxY - minY);
  const scale = Math.min((W - PAD * 2) / spanX, (H - PAD * 2) / spanY);
  const ox = (W - spanX * scale) / 2;
  const oy = (H - spanY * scale) / 2;
  const pts = places.map((p, i) => ({
    index: i,
    name: p.name,
    x: round1(ox + (p.lng * k - minX) * scale),
    y: round1(oy + (maxY - p.lat) * scale),
  }));
  const path = order.map((i) => `${pts[i].x},${pts[i].y}`).join(" ");
  const kmPerPx = 111.32 / scale;
  return {
    width: W, height: H, points: pts, path, kmPerPx: round2(kmPerPx),
    bounds: { north: round2(maxY), south: round2(minY), east: round2(maxX / k), west: round2(minX / k) },
    legs: legs.map((l) => ({ ...l })),
  };
}

export function toMarkdown(result, lang = "ko") {
  const ko = lang !== "en";
  const mode = MODES[result.mode][ko ? "labelKo" : "labelEn"];
  const lines = [];
  lines.push(ko ? "# 답사 경로 계획" : "# Field itinerary");
  lines.push("");
  lines.push(ko
    ? `${result.totals.stops}곳 · ${result.totals.days}일 · 이동 ${result.totals.travelMin}분 · 체류 ${result.totals.dwellMin}분 · 직선 ${result.totals.km}km (우회 반영 ${result.totals.movedKm}km) · ${mode}`
    : `${result.totals.stops} stops · ${result.totals.days} day(s) · ${result.totals.travelMin} min travel · ${result.totals.dwellMin} min on site · ${result.totals.km} km straight (${result.totals.movedKm} km with detour) · ${mode}`);
  lines.push("");
  result.days.forEach((day) => {
    lines.push(`## ${ko ? "DAY" : "Day"} ${day.index} — ${day.stops.length}${ko ? "곳" : " stops"} · ${day.spanMin}${ko ? "분" : " min"}`);
    lines.push("");
    lines.push(ko ? "| 순서 | 지점 | 도착 | 체류 | 앞 구간 |" : "| # | Stop | Arrive | Stay | Leg |");
    lines.push("| --- | --- | --- | --- | --- |");
    day.stops.forEach((s, i) => {
      const leg = s.leg ? `${s.leg.km}km · ${s.leg.minutes}${ko ? "분" : "min"} · ${s.leg.compass}` : "—";
      lines.push(`| ${i + 1} | ${s.place.name} | ${hhmm(s.startMin)} | ${s.place.dwell}${ko ? "분" : "min"} | ${leg} |`);
    });
    lines.push("");
  });
  lines.push(ko ? "> 거리는 직선거리이며 우회계수 1.35를 곱해 이동 시간을 냈습니다. 도로·대중교통 시간표는 반영하지 않습니다." : "> Distances are straight-line; travel time multiplies them by a 1.35 detour factor. Road and transit timetables are not included.");
  lines.push("");
  return lines.join("\n");
}

export function toCSV(result) {
  const lines = ["day,order,name,lat,lng,arrive,stay_min,leg_km,leg_min,compass"];
  result.days.forEach((day) => {
    day.stops.forEach((s, i) => {
      lines.push([
        day.index, i + 1, `"${s.place.name.replace(/"/g, '""')}"`, s.place.lat, s.place.lng,
        hhmm(s.startMin), s.place.dwell,
        s.leg ? s.leg.km : "", s.leg ? s.leg.minutes : "", s.leg ? s.leg.compass : "",
      ].join(","));
    });
  });
  return lines.join("\n");
}

export function hhmm(min) {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function summary(result, lang = "ko") {
  const ko = lang !== "en";
  const t = result.totals;
  const longest = result.legs.reduce((a, b) => (b.km > (a ? a.km : -1) ? b : a), null);
  if (!result.stops.length) return [];
  return ko ? [
    `지점 ${t.stops}곳을 ${modeLabel(result.mode, "ko")} 기준으로 정렬했습니다. 순서는 최근접 이웃으로 시작해 2-opt로 개선했고, 출발점은 「${result.stops[0].name}」으로 고정했습니다.`,
    `구간 직선거리 합계는 ${t.km}km이며, 우회계수 1.35를 곱한 이동거리는 ${t.movedKm}km입니다.`,
    `이동 시간은 ${t.travelMin}분, 체류 시간은 ${t.dwellMin}분입니다. 하루 한도 ${result.dayMinutes}분으로 ${t.days}일로 나누었습니다.`,
    longest ? `가장 긴 구간은 「${result.stops[longest.from].name}」→「${result.stops[longest.to].name}」 ${longest.km}km(${longest.minutes}분, 방위 ${longest.bearing}° ${longest.compass})입니다.` : "구간이 하나뿐이라 이동이 없습니다.",
    `좌표 범위는 위도 ${result.map.bounds.south}~${result.map.bounds.north}, 경도 ${result.map.bounds.west}~${result.map.bounds.east}이며, 도해 축척은 1px ≈ ${result.map.kmPerPx}km입니다.`,
    `이 계획은 직선거리와 평균 속도(${MODES[result.mode].kmh}km/h)로 계산했습니다. 도로 굴곡·정체·대중교통 시간표·개관 시간은 반영하지 않았습니다.`,
  ] : [
    `${t.stops} stops ordered for ${modeLabel(result.mode, "en")}. The route starts from a nearest-neighbour tour and is improved with 2-opt, with the start fixed at “${result.stops[0].name}”.`,
    `Straight-line distance totals ${t.km} km; with a 1.35 detour factor the travelled distance is ${t.movedKm} km.`,
    `Travel time is ${t.travelMin} minutes and time on site is ${t.dwellMin} minutes. With a ${result.dayMinutes}-minute day limit the plan takes ${t.days} day(s).`,
    longest ? `The longest leg is “${result.stops[longest.from].name}” → “${result.stops[longest.to].name}”, ${longest.km} km (${longest.minutes} min, bearing ${longest.bearing}° ${longest.compass}).` : "There is only one stop, so there is no travel.",
    `Coordinates span latitude ${result.map.bounds.south}–${result.map.bounds.north} and longitude ${result.map.bounds.west}–${result.map.bounds.east}; the drawing scale is 1px ≈ ${result.map.kmPerPx} km.`,
    `The plan uses straight-line distance and an average speed of ${MODES[result.mode].kmh} km/h. It does not include road curvature, congestion, transit timetables or opening hours.`,
  ];
}

export function modeLabel(mode, lang = "ko") {
  return MODES[mode] ? MODES[mode][lang === "en" ? "labelEn" : "labelKo"] : mode;
}
