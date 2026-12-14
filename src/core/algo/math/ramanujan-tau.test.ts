/** Correctness against a Jacobi triple-product oracle, frame shape, termination, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./ramanujan-tau";
import type { VisualFrame } from "@/types";

function multiply(a: number[], b: number[], maxDegree: number): number[] {
    const out = new Array<number>(maxDegree + 1).fill(0);
    for (let i = 0; i <= maxDegree; i += 1) {
        const ai = a[i] ?? 0;
        if (ai === 0) continue;
        for (let j = 0; j + i <= maxDegree && j < b.length; j += 1) {
            out[i + j] = (out[i + j] ?? 0) + ai * (b[j] ?? 0);
        }
    }
    return out;
}

/** E(q)^3 from the Jacobi triple product, then (E^3)^8 = E^24. */
function oracleTau(n: number): number[] {
    const maxDegree = n - 1;
    const triple = new Array<number>(maxDegree + 1).fill(0);
    for (let k = 0; ; k += 1) {
        const degree = (k * (k + 1)) / 2;
        if (degree > maxDegree) break;
        triple[degree] = (triple[degree] ?? 0) + (k % 2 === 0 ? 1 : -1) * (2 * k + 1);
    }

    let result = new Array<number>(maxDegree + 1).fill(0);
    result[0] = 1;
    let base = triple;
    let exponent = 8;
    while (exponent > 0) {
        if ((exponent & 1) === 1) result = multiply(result, base, maxDegree);
        exponent >>= 1;
        if (exponent > 0) base = multiply(base, base, maxDegree);
    }
    return Array.from({ length: n }, (_unused, index) => result[index] ?? 0);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Ramanujan Tau Function", () => {
    for (const n of [1, 2, 5, 12, 20]) {
        it(`matches the Jacobi triple-product oracle for n = ${n}`, () => {
            const frames = [...mod.run({ n })];
            checkFrames(frames);
            expect(frames[frames.length - 1]?.meta["tau"]).toEqual(oracleTau(n));
        });
    }

    it("produces the classic coefficients", () => {
        const tau = [...mod.run({ n: 12 })].at(-1)?.meta["tau"] as number[];
        expect(tau.slice(0, 6)).toEqual([1, -24, 252, -1472, 4830, -6048]);
        expect(tau[11]).toBe(-370944);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });
});
