import { describe, it, expect } from "vitest";
import fs from "node:fs";
import {
  haversine, bearing, compass, parsePlaces, orderIndices, plan, project,
  travelMinutes, toMarkdown, toCSV, summary, hhmm, modeLabel, MODES, DETOUR,
} from "../assets/fieldwalk.js";

const sample = fs.readFileSync(new URL("../data/sample-seoul-ko.md", import.meta.url), "utf8");
const P = (name, lat, lng, dwell = 30) => ({ name, lat, lng, dwell });
const seoul = { lat: 37.5665, lng: 126.978 };
const busan = { lat: 35.1796, lng: 129.0756 };

describe("distance and bearing", () => {
  it("measures Seoul to Busan near 325 km", () => {
    expect(haversine(seoul, busan)).toBeGreaterThan(315);
    expect(haversine(seoul, busan)).toBeLessThan(335);
  });
  it("is zero for the same point", () => {
    expect(haversine(seoul, seoul)).toBe(0);
  });
  it("is symmetric", () => {
    expect(haversine(seoul, busan)).toBeCloseTo(haversine(busan, seoul), 9);
  });
  it("gives north as 0 degrees", () => {
    expect(Math.round(bearing(seoul, { lat: 38, lng: 126.978 }))).toBe(0);
  });
  it("gives east as about 90 degrees", () => {
    expect(Math.round(bearing(seoul, { lat: 37.5665, lng: 128 }))).toBe(90);
  });
  it("maps to a 16-point compass", () => {
    expect(compass(0)).toBe("N");
    expect(compass(90)).toBe("E");
    expect(compass(225)).toBe("SW");
    expect(compass(359)).toBe("N");
  });
});

describe("reading the list", () => {
  it("reads the sample into six places", () => {
    const { places, errors } = parsePlaces(sample);
    expect(places).toHaveLength(6);
    expect(errors).toHaveLength(0);
    expect(places[0].name).toBe("국립중앙도서관");
    expect(places[0].dwell).toBe(90);
  });
  it("defaults stay to 30 minutes", () => {
    const { places } = parsePlaces("A, 37.5, 127.0");
    expect(places[0].dwell).toBe(30);
  });
  it("accepts tabs and pipes", () => {
    const { places } = parsePlaces("A\t37.5\t127.0\t45\nB | 37.6 | 127.1 | 20");
    expect(places).toHaveLength(2);
    expect(places[0].dwell).toBe(45);
    expect(places[1].name).toBe("B");
  });
  it("skips comments and blank lines", () => {
    const { places, errors } = parsePlaces("# note\n\nA, 37.5, 127.0");
    expect(places).toHaveLength(1);
    expect(errors).toHaveLength(0);
  });
  it("reports a bad latitude with its line", () => {
    const { places, errors } = parsePlaces("A, 91, 127\nB, 37.5, 127");
    expect(places).toHaveLength(1);
    expect(errors[0].line).toBe(1);
    expect(errors[0].reason).toBe("lat");
  });
  it("reports a bad longitude", () => {
    expect(parsePlaces("A, 37.5, 181").errors[0].reason).toBe("lng");
  });
  it("rejects an impossible stay", () => {
    expect(parsePlaces("A, 37.5, 127, 900").errors[0].reason).toBe("dwell");
  });
  it("reports a missing name", () => {
    expect(parsePlaces(", 37.5, 127").errors[0].reason).toBe("name");
  });
  it("reports too few fields", () => {
    expect(parsePlaces("A, 37.5").errors[0].reason).toBe("fields");
  });
});

describe("ordering", () => {
  const pts = [P("A", 37.5, 127.0), P("B", 37.52, 127.02), P("C", 37.9, 127.0), P("D", 37.51, 127.01)];
  it("keeps the chosen start first", () => {
    const order = orderIndices(pts, 2, false);
    expect(order[0]).toBe(2);
  });
  it("visits each place exactly once", () => {
    const order = orderIndices(pts, 0, false);
    expect([...order].sort((a, b) => a - b)).toEqual([0, 1, 2, 3]);
  });
  it("is no worse than the input order", () => {
    const cost = (o) => o.slice(1).reduce((n, x, i) => n + haversine(pts[o[i]], pts[x]), 0);
    expect(cost(orderIndices(pts, 0, false))).toBeLessThanOrEqual(cost([0, 1, 2, 3]) + 1e-9);
  });
  it("is deterministic", () => {
    expect(orderIndices(pts, 1, false)).toEqual(orderIndices(pts, 1, false));
  });
  it("handles one place", () => {
    expect(orderIndices([P("A", 37.5, 127)], 0, false)).toEqual([0]);
  });
});

describe("planning", () => {
  const places = parsePlaces(sample).places;
  it("computes totals for the sample", () => {
    const r = plan(places, { mode: "transit", dayMinutes: 420 });
    expect(r.totals.stops).toBe(6);
    expect(r.totals.days).toBe(2);
    expect(r.totals.km).toBeGreaterThan(10);
    expect(r.totals.travelMin).toBeGreaterThan(0);
    expect(r.totals.dwellMin).toBe(410);
  });
  it("keeps every day within the limit unless it has a single stop", () => {
    const r = plan(places, { mode: "walk", dayMinutes: 300 });
    for (const d of r.days) expect(d.stops.length === 1 || d.spanMin <= 300).toBe(true);
  });
  it("excludes travel to the first stop of each day", () => {
    const r = plan(places, { mode: "transit", dayMinutes: 420 });
    expect(r.days[0].stops[0].leg).toBeNull();
    expect(r.days[0].stops[0].startMin).toBe(0);
  });
  it("adds a return leg when asked", () => {
    const a = plan(places, { mode: "transit", roundTrip: false });
    const b = plan(places, { mode: "transit", roundTrip: true });
    expect(b.legs.length).toBe(a.legs.length + 1);
    expect(b.legs[b.legs.length - 1].back).toBe(true);
  });
  it("honours a manual order", () => {
    const manual = [3, 2, 1, 0, 4, 5];
    const r = plan(places, { order: manual });
    expect(r.manual).toBe(true);
    expect(r.order).toEqual(manual);
  });
  it("falls back to optimisation for an invalid order", () => {
    const r = plan(places, { order: [0, 0, 1, 2, 3, 4] });
    expect(r.manual).toBe(false);
    expect(new Set(r.order).size).toBe(6);
  });
  it("multiplies travel distance by the detour factor", () => {
    const r = plan(places, {});
    expect(r.totals.movedKm).toBeCloseTo(r.totals.km * DETOUR, 0);
  });
  it("uses the mode speed", () => {
    const walk = plan(places, { mode: "walk" });
    const drive = plan(places, { mode: "drive" });
    expect(walk.totals.travelMin).toBeGreaterThan(drive.totals.travelMin);
  });
  it("returns an empty plan for no places", () => {
    const r = plan([], {});
    expect(r.totals.stops).toBe(0);
    expect(r.days).toEqual([]);
    expect(r.map).toBeNull();
  });
  it("travel time rounds up and never returns zero", () => {
    expect(travelMinutes(0, "walk")).toBe(1);
    expect(travelMinutes(1, "drive")).toBeGreaterThan(0);
  });
});

describe("drawing", () => {
  const places = parsePlaces(sample).places;
  const r = plan(places, {});
  it("keeps every point inside the canvas", () => {
    for (const p of r.map.points) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(1000);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(620);
    }
  });
  it("draws one point per stop", () => {
    expect(r.map.points).toHaveLength(places.length);
  });
  it("writes a path with one coordinate pair per stop", () => {
    expect(r.map.path.split(" ").filter(Boolean)).toHaveLength(places.length);
  });
  it("reports a positive scale and bounds", () => {
    expect(r.map.kmPerPx).toBeGreaterThan(0);
    expect(r.map.bounds.north).toBeGreaterThan(r.map.bounds.south);
    expect(r.map.bounds.east).toBeGreaterThan(r.map.bounds.west);
  });
  it("returns null for no places", () => {
    expect(project([], [], [])).toBeNull();
  });
});

describe("exports", () => {
  const places = parsePlaces(sample).places;
  const r = plan(places, { mode: "transit" });
  it("writes a Korean markdown itinerary", () => {
    const md = toMarkdown(r, "ko");
    expect(md).toContain("# 답사 경로 계획");
    expect(md).toContain("DAY 1");
    expect(md).toContain("국립중앙도서관");
  });
  it("writes an English markdown itinerary", () => {
    const enPlaces = parsePlaces(fs.readFileSync(new URL("../data/sample-seoul-en.md", import.meta.url), "utf8")).places;
    const md = toMarkdown(plan(enPlaces, {}), "en");
    expect(md).toContain("# Field itinerary");
    expect(md).toContain("Day 1");
  });
  it("writes csv rows for every stop", () => {
    const csv = toCSV(r).split("\n");
    expect(csv[0]).toContain("day,order,name");
    expect(csv).toHaveLength(places.length + 1);
  });
  it("formats minutes as HH:MM", () => {
    expect(hhmm(0)).toBe("00:00");
    expect(hhmm(79)).toBe("01:19");
    expect(hhmm(420)).toBe("07:00");
  });
  it("summarises with conditions", () => {
    const lines = summary(r, "ko");
    expect(lines.length).toBe(6);
    expect(lines.join(" ")).toContain("2-opt");
    expect(lines.join(" ")).toContain("1.35");
  });
  it("labels modes in both languages", () => {
    expect(modeLabel("walk", "ko")).toBe("도보");
    expect(modeLabel("walk", "en")).toBe("Walking");
    expect(Object.keys(MODES)).toContain("transit");
  });
});
