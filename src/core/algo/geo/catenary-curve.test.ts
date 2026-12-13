/**
 * catenary-curve.test.ts – Catenary formula, differential equation, arc length, determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./catenary-curve";

function frames() {
    return Array.from(mod.run(mod.defaultInput));
}

describe("CatenaryCurve", () => {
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

    it("places every chain point on the fitted catenary", () => {
        const all = frames();
        const last = all[all.length - 1];
        const a = Number(last?.meta.a);
        const span = Number(last?.meta.span);
        const nodes = (last?.entities ?? []).filter((e) => e.id.startsWith("chain-"));
        expect(nodes.length).toBeGreaterThan(10);
        for (const node of nodes) {
            const x = Number(node.metadata.x);
            const expected = a * Math.cosh(x / a) - a * Math.cosh(span / (2 * a));
            expect(Number(node.metadata.y)).toBeCloseTo(expected, 12);
        }
        const left = (last?.entities ?? []).find((e) => e.id === "support-left");
        const right = (last?.entities ?? []).find((e) => e.id === "support-right");
        expect(left?.y).toBeCloseTo(0, 12);
        expect(right?.y).toBeCloseTo(0, 12);
    });

    it("satisfies y'' = sqrt(1 + y'^2) / a", () => {
        const all = frames();
        const last = all[all.length - 1];
        const a = Number(last?.meta.a);
        const nodes = (last?.entities ?? [])
            .filter((e) => e.id.startsWith("chain-"))
            .sort((u, v) => Number(u.metadata.x) - Number(v.metadata.x));
        const h = 0.01;
        for (let i = 1; i < nodes.length - 1; i += 1) {
            const x = Number(nodes[i]?.metadata.x);
            const y = (p: number) => a * Math.cosh(p / a) - a * Math.cosh((Number(last?.meta.span)) / (2 * a));
            const d1 = (y(x + h) - y(x - h)) / (2 * h);
            const d2 = (y(x + h) - 2 * y(x) + y(x - h)) / (h * h);
            expect(d2).toBeCloseTo(Math.sqrt(1 + d1 * d1) / a, 5);
        }
    });

    it("reports the analytic arc length", () => {
        const all = frames();
        const last = all[all.length - 1];
        const a = Number(last?.meta.a);
        const span = Number(last?.meta.span);
        const expected = 2 * a * Math.sinh(span / (2 * a));
        expect(Number(last?.meta.arcLength)).toBeCloseTo(expected, 12);
        let numeric = 0;
        const n = 20000;
        for (let i = 1; i <= n; i += 1) {
            const x0 = -span / 2 + (span * (i - 1)) / n;
            const x1 = -span / 2 + (span * i) / n;
            const y0 = a * Math.cosh(x0 / a);
            const y1 = a * Math.cosh(x1 / a);
            numeric += Math.hypot(x1 - x0, y1 - y0);
        }
        expect(numeric).toBeCloseTo(expected, 6);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
