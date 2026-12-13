/**
 * mercator-projection.test.ts – Inverse roundtrip, conformality, straight rhumb lines.
 */
import { describe, expect, it } from "vitest";
import mod, { inverseMercator, projectMercator } from "./mercator-projection";

const R = 10;

function frames() {
    return Array.from(mod.run(mod.defaultInput));
}

describe("MercatorProjection", () => {
    it("emits well-formed frames and terminates", () => {
        const all = frames();
        expect(all.length).toBeGreaterThan(5);
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? -1).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.layout).toBe("graph");
        });
    });

    it("references every pseudocode line", () => {
        const seen = new Set(frames().map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(seen.has(i)).toBe(true);
    });

    it("round-trips through the inverse projection", () => {
        for (const lon of [-170, -45, 0, 37, 120]) {
            for (const lat of [-70, -20, 0, 25, 60]) {
                const [x, y] = projectMercator(lon, lat, R);
                const [lon2, lat2] = inverseMercator(x, y, R);
                expect(lon2).toBeCloseTo(lon, 9);
                expect(lat2).toBeCloseTo(lat, 9);
            }
        }
    });

    it("matches the conformal latitude formula", () => {
        for (const lat of [-60, -15, 0, 30, 75]) {
            const [, y] = projectMercator(0, lat, R);
            const expected = R * Math.atanh(Math.sin((lat * Math.PI) / 180));
            expect(y).toBeCloseTo(expected, 9);
        }
    });

    it("has equal horizontal and vertical scale at every point", () => {
        const h = 1e-4;
        for (const lon of [-100, 0, 80]) {
            for (const lat of [-50, 0, 40]) {
                const [xLon] = projectMercator(lon + h, lat, R);
                const [xLon0] = projectMercator(lon - h, lat, R);
                const [, yLat] = projectMercator(lon, lat + h, R);
                const [, yLat0] = projectMercator(lon, lat - h, R);
                const dx = (xLon - xLon0) / (2 * h);
                const dy = (yLat - yLat0) / (2 * h);
                const cos = Math.cos((lat * Math.PI) / 180);
                expect(dx).toBeCloseTo(dy * cos, 5);
            }
        }
    });

    it("draws the rhumb line as a straight segment", () => {
        const all = frames();
        const last = all[all.length - 1];
        const pts = (last?.entities ?? [])
            .filter((e) => e.id.startsWith("rhumb-"))
            .sort((a, b) => Number(a.id.slice(6)) - Number(b.id.slice(6)));
        expect(pts.length).toBeGreaterThan(10);
        const p0 = pts[0] as (typeof pts)[number];
        const p1 = pts[1] as (typeof pts)[number];
        for (const p of pts.slice(2)) {
            const cross = (p1.x - p0.x) * (p.y - p0.y) - (p1.y - p0.y) * (p.x - p0.x);
            expect(Math.abs(cross)).toBeLessThan(1e-9);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
