/** Sieve-based prime oracle, spiral-path invariants, frame shape, and determinism. */
import { describe, expect, it } from "vitest";
import mod from "./ulam-spiral";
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
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function sievePrimes(limit: number): boolean[] {
    const composite = new Array<boolean>(limit + 1).fill(false);
    for (let p = 2; p * p <= limit; p += 1) {
        if (!composite[p]) for (let m = p * p; m <= limit; m += p) composite[m] = true;
    }
    const prime = new Array<boolean>(limit + 1).fill(false);
    for (let n = 2; n <= limit; n += 1) prime[n] = !composite[n];
    return prime;
}

describe("Ulam Prime Spiral", () => {
    for (const size of [5, 9]) {
        it(`builds a valid ${size} by ${size} spiral`, () => {
            const frames = [...mod.run({ size })];
            checkFrames(frames);
            const meta = frames[frames.length - 1]?.meta;
            const grid = meta?.["grid"] as number[][];
            expect(grid.length).toBe(size);
            const center = Math.floor(size / 2);
            expect(grid[center]?.[center]).toBe(1);

            const seen = new Set<number>();
            grid.forEach((row) => row.forEach((value) => seen.add(value)));
            expect(seen.size).toBe(size * size);
            for (let k = 1; k <= size * size; k += 1) expect(seen.has(k)).toBe(true);

            const position = new Map<number, [number, number]>();
            grid.forEach((row, r) => row.forEach((value, c) => position.set(value, [r, c])));
            for (let k = 2; k <= size * size; k += 1) {
                const [r1, c1] = position.get(k - 1) as [number, number];
                const [r2, c2] = position.get(k) as [number, number];
                expect(Math.abs(r1 - r2) + Math.abs(c1 - c2)).toBe(1);
            }

            for (let k = 1; k <= size * size; k += 1) {
                const [r, c] = position.get(k) as [number, number];
                const ring = Math.ceil((Math.sqrt(k) - 1) / 2);
                expect(Math.max(Math.abs(r - center), Math.abs(c - center))).toBe(ring);
            }
        });
    }

    it("matches the sieve prime count and marks exactly the primes", () => {
        const size = 9;
        const frames = [...mod.run({ size })];
        const meta = frames[frames.length - 1]?.meta;
        const grid = meta?.["grid"] as number[][];
        const limit = size * size;
        const prime = sievePrimes(limit);
        const expected = prime.filter(Boolean).length;
        expect(meta?.["primes"]).toBe(expected);

        const marked = new Set<number>();
        frames[frames.length - 1]?.entities.forEach((entity) => {
            if (entity.state === "highlight") marked.add(entity.value as number);
        });
        for (let n = 2; n <= limit; n += 1) expect(marked.has(n)).toBe(prime[n] as boolean);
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
