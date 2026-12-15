/** Independent term and primality check, frame shape, determinism, and termination for Woodall numbers. */
import { describe, expect, it } from "vitest";
import mod from "./woodall-numbers";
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
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

function referencePrime(n: number): boolean {
    if (n < 2) return false;
    for (let d = 2; d * d <= n; d += 1) if (n % d === 0) return false;
    return true;
}

function reference(count: number): { values: number[]; primes: number[] } {
    const values: number[] = [];
    for (let n = 1; n <= count; n += 1) values.push(n * 2 ** n - 1);
    return { values, primes: values.filter(referencePrime) };
}

describe("Woodall Numbers", () => {
    for (const count of [10, 1, 4, 12]) {
        it(`matches the reference for the first ${count} terms`, () => {
            const frames = [...mod.run({ count })];
            checkFrames(frames, count === 10);
            const final = frames[frames.length - 1]?.meta;
            const expected = reference(count);
            expect(final?.["primeList"]).toEqual(expected.primes);
            const terms = frames.find((frame) => frame.codeLineNumber === 4)?.meta["values"];
            expect(terms).toEqual(expected.values);
        });
    }

    it("flags exactly the prime terms", () => {
        const frames = [...mod.run({ count: 12 })];
        const expected = reference(12).primes;
        const marked = frames
            .filter((frame) => frame.codeLineNumber === 3 && frame.meta["prime"] === true)
            .map((frame) => frame.meta["w"]);
        expect(marked).toEqual(expected);
    });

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
