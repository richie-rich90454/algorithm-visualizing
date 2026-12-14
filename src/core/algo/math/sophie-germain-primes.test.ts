/** Correctness against trial division, frame shape, termination, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./sophie-germain-primes";
import type { VisualFrame } from "@/types";

function isPrime(n: number): boolean {
    if (n < 2) return false;
    for (let d = 2; d * d <= n; d += 1) if (n % d === 0) return false;
    return true;
}

function oracle(limit: number): number[][] {
    const pairs: number[][] = [];
    for (let p = 2; p <= limit; p += 1) {
        if (isPrime(p) && isPrime(2 * p + 1)) pairs.push([p, 2 * p + 1]);
    }
    return pairs;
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

describe("Sophie Germain Primes", () => {
    for (const limit of [3, 10, 100, 1000]) {
        it(`matches trial division up to ${limit}`, () => {
            const frames = [...mod.run({ limit })];
            checkFrames(frames);
            expect(frames[frames.length - 1]?.meta["sophie"]).toEqual(oracle(limit));
        });
    }

    it("contains the first pairs", () => {
        const frames = [...mod.run({ limit: 100 })];
        const pairs = frames[frames.length - 1]?.meta["sophie"] as number[][];
        expect(pairs.slice(0, 4)).toEqual([
            [2, 5],
            [3, 7],
            [5, 11],
            [11, 23],
        ]);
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
