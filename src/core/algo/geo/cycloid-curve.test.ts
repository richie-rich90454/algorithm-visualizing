/**
 * cycloid-curve.test.ts – Parametric formula, cusps, arc length, tautochrone period, determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./cycloid-curve";

function frames() {
    return Array.from(mod.run(mod.defaultInput));
}

describe("CycloidCurve", () => {
    it("emits well-formed frames and terminates", () => {
        const all = frames();
        expect(all.length).toBeGreaterThan(10);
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

    it("places every trace point on the parametric cycloid", () => {
        const all = frames();
        const last = all[all.length - 1];
        const r = Number(last?.meta.radius);
        const trace = (last?.entities ?? []).filter((e) => /^trace-\d+$/.test(e.id));
        expect(trace.length).toBeGreaterThan(20);
        for (const node of trace) {
            const t = Number(node.metadata.t);
            expect(Number(node.metadata.x)).toBeCloseTo(r * (t - Math.sin(t)), 12);
            expect(Number(node.metadata.y)).toBeCloseTo(r * (1 - Math.cos(t)), 12);
        }
    });

    it("has cusps at the ends and the expected peak", () => {
        const all = frames();
        const last = all[all.length - 1];
        const r = Number(last?.meta.radius);
        const trace = (last?.entities ?? [])
            .filter((e) => /^trace-\d+$/.test(e.id))
            .sort((a, b) => Number(a.metadata.t) - Number(b.metadata.t));
        expect(trace[0]?.metadata.y).toBeCloseTo(0, 12);
        expect(trace[trace.length - 1]?.metadata.y).toBeCloseTo(0, 12);
        const peak = Math.max(...trace.map((e) => Number(e.metadata.y)));
        expect(peak).toBeCloseTo(2 * r, 12);
    });

    it("reports an arch length of 8r", () => {
        const all = frames();
        const last = all[all.length - 1];
        const r = Number(last?.meta.radius);
        expect(Number(last?.meta.arcLength)).toBeCloseTo(8 * r, 12);
        const n = 20000;
        let numeric = 0;
        for (let i = 1; i <= n; i += 1) {
            const t0 = (2 * Math.PI * (i - 1)) / n;
            const t1 = (2 * Math.PI * i) / n;
            const x0 = r * (t0 - Math.sin(t0));
            const y0 = r * (1 - Math.cos(t0));
            const x1 = r * (t1 - Math.sin(t1));
            const y1 = r * (1 - Math.cos(t1));
            numeric += Math.hypot(x1 - x0, y1 - y0);
        }
        expect(numeric).toBeCloseTo(8 * r, 6);
    });

    it("reports the tautochrone period", () => {
        const all = frames();
        const last = all[all.length - 1];
        const r = Number(last?.meta.radius);
        const g = Number(last?.meta.gravity);
        expect(Number(last?.meta.period)).toBeCloseTo(Math.PI * Math.sqrt(r / g), 12);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
