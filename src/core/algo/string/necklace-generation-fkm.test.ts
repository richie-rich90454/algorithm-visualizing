/** Brute-force necklace enumeration, a Burnside count, frame shape, and determinism. */
import { describe, expect, it } from "vitest";
import mod from "./necklace-generation-fkm";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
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

/** All words of length n over k symbols, reduced to their minimum rotation. */
function bruteNecklaces(n: number, k: number): string[] {
    const seen = new Set<string>();
    const total = k ** n;
    for (let code = 0; code < total; code += 1) {
        let value = code;
        const digits: number[] = [];
        for (let i = 0; i < n; i += 1) {
            digits.push(value % k);
            value = Math.floor(value / k);
        }
        const word = digits.reverse().join("");
        let best = word;
        for (let shift = 1; shift < n; shift += 1) {
            const rotated = word.slice(shift) + word.slice(0, shift);
            if (rotated < best) best = rotated;
        }
        seen.add(best);
    }
    return [...seen].sort();
}

/** Burnside: (1/n) * sum over d dividing n of phi(d) * k^(n/d). */
function burnside(n: number, k: number): number {
    const phi = (value: number): number => {
        let result = value;
        let rest = value;
        for (let factor = 2; factor * factor <= rest; factor += 1) {
            if (rest % factor === 0) {
                while (rest % factor === 0) rest /= factor;
                result -= result / factor;
            }
        }
        if (rest > 1) result -= result / rest;
        return result;
    };
    let total = 0;
    for (let d = 1; d <= n; d += 1) if (n % d === 0) total += phi(d) * k ** (n / d);
    return total / n;
}

describe("Necklace Generation (FKM)", () => {
    const cases: Array<[number, number]> = [
        [1, 2],
        [4, 2],
        [5, 2],
        [3, 3],
        [4, 3],
    ];
    for (const [n, k] of cases) {
        it(`lists every necklace of length ${n} over ${k} symbols`, () => {
            const frames = [...mod.run({ n, alphabet: k })];
            checkFrames(frames, n >= 3);
            const final = frames[frames.length - 1]?.meta;
            const generated = (final?.["necklaces"] as string[]).slice().sort();
            const expected = bruteNecklaces(n, k);
            expect(generated).toEqual(expected);
            expect(final?.["count"]).toBe(burnside(n, k));
            expect(new Set(generated).size).toBe(generated.length);
        });
    }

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
