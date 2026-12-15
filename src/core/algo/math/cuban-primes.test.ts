/** Cuban Primes: independent trial-division oracle, pairs, and frame shape. */
import { describe, expect, it } from "vitest";
import mod from "./cuban-primes";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = false): void {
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
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

function isPrime(n: number): boolean {
    if (n < 2) return false;
    for (let f = 2; f * f <= n; f += 1) if (n % f === 0) return false;
    return true;
}

function reference(limit: number): number[] {
    const found = new Set<number>();
    for (let y = 1; (y + 1) * (y + 1) + (y + 1) * y + y * y <= limit; y += 1) {
        for (let x = y + 1; ; x += 1) {
            const value = x * x + x * y + y * y;
            if (value > limit) break;
            if (isPrime(value)) found.add(value);
        }
    }
    return [...found].sort((a, b) => a - b);
}

function finalPrimes(frames: VisualFrame[]): number[] {
    return (frames[frames.length - 1]?.meta["primes"] as number[]) ?? [];
}

describe("Cuban Primes", () => {
    it("agrees with an independent enumeration for several limits", () => {
        for (const limit of [10, 50, 100, 500, 1000]) {
            const frames = [...mod.run({ limit })];
            checkFrames(frames);
            expect(finalPrimes(frames)).toEqual(reference(limit));
        }
    });

    it("starts with the known Cuban primes", () => {
        const primes = finalPrimes([...mod.run({ limit: 100 })]);
        expect(primes.slice(0, 10)).toEqual([7, 13, 19, 31, 37, 43, 61, 67, 73, 79]);
    });

    it("records a valid pair for every reported prime", () => {
        const frames = [...mod.run({ limit: 300 })];
        const entities = frames[frames.length - 1]?.entities ?? [];
        const seen = new Set<string>();
        for (const entity of entities) {
            const x = Number(entity.metadata["x"]);
            const y = Number(entity.metadata["y"]);
            const value = Number(entity.label);
            if (!isPrime(value)) continue;
            expect(x).toBeGreaterThan(y);
            expect(y).toBeGreaterThanOrEqual(1);
            expect(x * x + x * y + y * y).toBe(value);
            seen.add(String(value));
        }
        expect(seen.size).toBe(finalPrimes(frames).length);
    });

    it("is deterministic and covers the pseudocode", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first, true);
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
