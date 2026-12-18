/**
 * blue-red-hackenbush.test.ts - Independent simplest-number reference over
 * every short stalk, symmetry, monotonicity, frame shape, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./blue-red-hackenbush";
import type { VisualFrame } from "@/types";

type Color = "blue" | "red";

/** Independent simplicity rule: smallest denominator, then smallest |k|. */
function refSimplest(left: number, right: number, bound: number): number {
    if (left === -Infinity && right === Infinity) return 0;
    const span = Math.max(
        bound + 2,
        Number.isFinite(left) ? Math.abs(left) + 2 : 0,
        Number.isFinite(right) ? Math.abs(right) + 2 : 0,
    );
    for (let n = 0; n <= 7; n += 1) {
        const denominator = 2 ** n;
        const limit = Math.ceil(span * denominator);
        let bestK: number | null = null;
        for (let k = -limit; k <= limit; k += 1) {
            if (n > 0 && k % 2 === 0) continue;
            const value = k / denominator;
            if (!(value > left && value < right)) continue;
            if (
                bestK === null ||
                Math.abs(k) < Math.abs(bestK) ||
                (Math.abs(k) === Math.abs(bestK) && k < bestK)
            ) {
                bestK = k;
            }
        }
        if (bestK !== null) return bestK / denominator;
    }
    return 0;
}

function refValue(stalk: Color[]): number {
    if (stalk.length === 0) return 0;
    let left = -Infinity;
    let right = Infinity;
    for (let i = 0; i < stalk.length; i += 1) {
        const below = stalk.slice(0, i);
        if (stalk[i] === "blue") left = Math.max(left, refValue(below));
        else right = Math.min(right, refValue(below));
    }
    return refSimplest(left, right, stalk.length + 2);
}

function allStalks(length: number): Color[][] {
    const out: Color[][] = [];
    for (let mask = 0; mask < 2 ** length; mask += 1) {
        out.push(Array.from({ length }, (_, i) => ((mask >> i) & 1 ? "red" : "blue")));
    }
    return out;
}

function checkFrames(frames: VisualFrame[], length: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(length);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Blue-Red Hackenbush", () => {
    it("matches an independent simplest-number evaluator on every short stalk", () => {
        for (const stalk of allStalks(5)) {
            const frames = [...mod.run({ stalk })];
            checkFrames(frames, stalk.length);
            const final = frames[frames.length - 1]!.meta;
            expect(final["value"] as number).toBeCloseTo(refValue(stalk), 12);
        }
    });

    it("values a single-color stalk by its length", () => {
        for (let n = 1; n <= 5; n += 1) {
            const blue = [...mod.run({ stalk: Array.from({ length: n }, () => "blue") })].pop()!
                .meta;
            const red = [...mod.run({ stalk: Array.from({ length: n }, () => "red") })].pop()!.meta;
            expect(blue["value"] as number).toBeCloseTo(n, 12);
            expect(red["value"] as number).toBeCloseTo(-n, 12);
        }
    });

    it("negates when the colors are swapped", () => {
        for (const stalk of allStalks(4)) {
            const normal = [...mod.run({ stalk })].pop()!.meta["value"] as number;
            const swapped = stalk.map((color) => (color === "blue" ? "red" : "blue")) as Color[];
            const flipped = [...mod.run({ stalk: swapped })].pop()!.meta["value"] as number;
            expect(flipped).toBeCloseTo(-normal, 12);
        }
    });

    it("strictly increases when a blue edge is added on top", () => {
        for (const stalk of allStalks(4)) {
            const before = [...mod.run({ stalk })].pop()!.meta["value"] as number;
            const after = [...mod.run({ stalk: [...stalk, "blue"] })].pop()!.meta[
                "value"
            ] as number;
            expect(after).toBeGreaterThan(before + 1e-12);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(second).toEqual(first);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
