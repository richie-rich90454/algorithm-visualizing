/**
 * truncatable-primes.test.ts - Trial-division oracle, frame shape, determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./truncatable-primes";

function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

function isPrime(value: number): boolean {
    if (value < 2) return false;
    for (let d = 2; d * d <= value; d += 1) if (value % d === 0) return false;
    return true;
}

/** Independent oracle by trial division over every integer up to the limit. */
function oracle(limit: number): { right: number[]; left: number[] } {
    const right: number[] = [];
    const left: number[] = [];
    for (let value = 2; value <= limit; value += 1) {
        if (!isPrime(value)) continue;
        let rightOk = true;
        let n = value;
        while (n >= 10) {
            n = Math.floor(n / 10);
            if (!isPrime(n)) rightOk = false;
        }
        let leftOk = true;
        n = value;
        while (n >= 10) {
            n = n % 10 ** (String(n).length - 1);
            if (!isPrime(n)) leftOk = false;
        }
        if (rightOk) right.push(value);
        if (leftOk) left.push(value);
    }
    return { right, left };
}

describe("TruncatablePrimes", () => {
    it("matches the trial-division oracle", () => {
        for (const limit of [100, 500, 1000]) {
            const frames = collect(mod.run({ limit }));
            const meta = frames.at(-1)?.meta ?? {};
            const expected = oracle(limit);
            expect(meta["foundRight"]).toEqual(expected.right);
            expect(meta["foundLeft"]).toEqual(expected.left);
        }
    });

    it("includes the single-digit primes and 23 in both lists", () => {
        const frames = collect(mod.run({ limit: 100 }));
        const meta = frames.at(-1)?.meta ?? {};
        for (const value of [2, 3, 5, 7, 23]) {
            expect(meta["foundRight"]).toContain(value);
            expect(meta["foundLeft"]).toContain(value);
        }
    });

    it("produces well-formed frames using every pseudocode line", () => {
        const frames = collect(mod.run(mod.defaultInput));
        const lineCount = mod.pseudocode?.length ?? 0;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.edges).toEqual([]);
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) expect(used.has(line)).toBe(true);
    });

    it("terminates cleanly and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        const first = collect(generator);
        expect(generator.next().done).toBe(true);
        const second = collect(mod.run(mod.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
