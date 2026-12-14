/** Correctness against a direct floor sum and divisor counting, frame shape, termination, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./dirichlet-hyperbola";
import type { VisualFrame } from "@/types";

function floorSum(n: number): number {
    let sum = 0;
    for (let k = 1; k <= n; k += 1) sum += Math.floor(n / k);
    return sum;
}

function divisorCountSum(n: number): number {
    let sum = 0;
    for (let value = 1; value <= n; value += 1) {
        for (let d = 1; d <= value; d += 1) if (value % d === 0) sum += 1;
    }
    return sum;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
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
    });
}

describe("Dirichlet Hyperbola Method", () => {
    for (const n of [1, 2, 3, 10, 100, 1000, 12345]) {
        it(`agrees with the direct divisor sums for n = ${n}`, () => {
            const frames = [...mod.run({ n })];
            checkFrames(frames);
            const D = Number(frames[frames.length - 1]?.meta["D"]);
            expect(D).toBe(floorSum(n));
            expect(D).toBe(divisorCountSum(n));
        });
    }

    it("reports the classic small values", () => {
        expect([...mod.run({ n: 10 })].at(-1)?.meta["D"]).toBe(27);
        expect([...mod.run({ n: 100 })].at(-1)?.meta["D"]).toBe(482);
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
