/** Independent Ω/λ oracle, frame shape, line coverage, determinism, and termination for Liouville. */
import { describe, expect, it } from "vitest";
import mod from "./liouville-function";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage)
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function omega(n: number): number {
    let count = 0;
    let x = n;
    for (let p = 2; p * p <= x; p += 1) {
        while (x % p === 0) {
            x = Math.floor(x / p);
            count += 1;
        }
    }
    if (x > 1) count += 1;
    return count;
}

function lambda(n: number): number {
    return omega(n) % 2 === 0 ? 1 : -1;
}

describe("Liouville Function", () => {
    for (const n of [1, 2, 10, 24, 50]) {
        it(`matches the oracle up to ${n}`, () => {
            const frames = [...mod.run({ n })];
            checkFrames(frames, n >= 2);
            const expected: number[] = [];
            let sum = 0;
            for (let k = 1; k <= n; k += 1) {
                expected.push(lambda(k));
                sum += lambda(k);
            }
            const final = frames[frames.length - 1]?.meta;
            expect(final?.["lambdas"]).toEqual(expected);
            expect(final?.["sum"]).toBe(sum);
        });
    }

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
