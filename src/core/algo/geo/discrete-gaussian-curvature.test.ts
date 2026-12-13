/**
 * discrete-gaussian-curvature.test.ts – Exact octahedron deficits, Gauss–Bonnet, determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./discrete-gaussian-curvature";

function frames() {
    return Array.from(mod.run(mod.defaultInput));
}

function finalDeficits(): number[] {
    const all = frames();
    const last = all[all.length - 1];
    return (last?.meta.deficits as number[]) ?? [];
}

describe("DiscreteGaussianCurvature", () => {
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

    it("gives every octahedron vertex a deficit of 2π/3", () => {
        const deficits = finalDeficits();
        expect(deficits.length).toBe(6);
        for (const d of deficits) expect(d).toBeCloseTo((2 * Math.PI) / 3, 12);
    });

    it("satisfies Gauss–Bonnet", () => {
        const deficits = finalDeficits();
        const total = deficits.reduce((s, d) => s + d, 0);
        const euler = 6 - 12 + 8;
        expect(total).toBeCloseTo(2 * Math.PI * euler, 12);
        expect(total).toBeCloseTo(4 * Math.PI, 12);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
