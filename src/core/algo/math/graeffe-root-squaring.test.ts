/** Independent root-product oracle, magnitude convergence, frame shape, and determinism. */
import { describe, expect, it } from "vitest";
import mod from "./graeffe-root-squaring";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

/** Expand prod(x - root) into ascending monic coefficients. */
function fromRoots(roots: number[]): number[] {
    let poly = [1];
    for (const root of roots) {
        const next = new Array<number>(poly.length + 1).fill(0);
        poly.forEach((coefficient, k) => {
            next[k + 1] = (next[k + 1] ?? 0) + coefficient;
            next[k] = (next[k] ?? 0) - root * coefficient;
        });
        poly = next;
    }
    return poly;
}

function normalize(poly: number[]): number[] {
    const lead = poly[poly.length - 1] ?? 1;
    return poly.map((value) => value / lead);
}

describe("Graeffe Root Squaring", () => {
    for (const roots of [[2, 3], [2, 3, -4], [1, 5]]) {
        it(`squares the roots of the polynomial with roots ${roots.join(", ")}`, () => {
            const coefficients = fromRoots(roots);
            const frames = [...mod.run({ coefficients, passes: 1 })];
            checkFrames(frames);
            const final = normalize(frames[frames.length - 1]?.meta["coefficients"] as number[]);
            const expected = normalize(fromRoots(roots.map((r) => r * r)));
            expect(final.length).toBe(expected.length);
            final.forEach((value, i) => expect(value).toBeCloseTo(expected[i] as number, 8));
        });
    }

    it("converges to the true magnitudes on repeated passes", () => {
        const frames = [...mod.run({ coefficients: fromRoots([2, 3]), passes: 5 })];
        const estimate = frames[frames.length - 1]?.meta["magnitudes"] as number[];
        expect(estimate[0]).toBeCloseTo(3, 1);
        expect(estimate[1]).toBeCloseTo(2, 1);
    });

    it("keeps the leading coefficient positive", () => {
        const frames = [...mod.run({ coefficients: fromRoots([2, 3, -4]), passes: 3 })];
        const coefficients = frames[frames.length - 1]?.meta["coefficients"] as number[];
        expect(coefficients[coefficients.length - 1]).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(second.map((frame) => frame.meta)).toEqual(first.map((frame) => frame.meta));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
