/**
 * zumkeller-numbers.test.ts – Brute-force subset oracle, partition validity,
 * frame shape, and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./zumkeller-numbers";
import type { VisualFrame } from "@/types";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function last(frames: VisualFrame[]): VisualFrame {
    return frames[frames.length - 1] as VisualFrame;
}

function divisors(n: number): number[] {
    const out: number[] = [];
    for (let d = 1; d <= n; d += 1) if (n % d === 0) out.push(d);
    return out;
}

/** Independent oracle: exhaustive subset search over the divisors. */
function oracle(n: number): { zumkeller: boolean; part: number[] } {
    const ds = divisors(n);
    const sigma = ds.reduce((sum, d) => sum + d, 0);
    if (sigma % 2 !== 0) return { zumkeller: false, part: [] };
    const target = sigma / 2;
    for (let mask = 0; mask < 2 ** ds.length; mask += 1) {
        let sum = 0;
        for (let i = 0; i < ds.length; i += 1) if ((mask >> i) & 1) sum += ds[i] as number;
        if (sum === target) return { zumkeller: true, part: ds.filter((_, i) => ((mask >> i) & 1) === 1) };
    }
    return { zumkeller: false, part: [] };
}

describe("Zumkeller Numbers", () => {
    it("matches the brute-force oracle", () => {
        for (const n of [1, 2, 6, 10, 12, 20, 24, 30, 36]) {
            const frames = collect({ n });
            const expected = oracle(n);
            expect(last(frames).meta["zumkeller"], `n=${n}`).toBe(expected.zumkeller);
            const partition = last(frames).meta["partition"] as number[];
            const ds = divisors(n);
            const target = ds.reduce((sum, d) => sum + d, 0) / 2;
            if (expected.zumkeller) {
                expect(partition.reduce((sum, d) => sum + d, 0)).toBe(target);
                for (const d of partition) expect(ds).toContain(d);
                expect(new Set(partition).size).toBe(partition.length);
            } else {
                expect(partition).toHaveLength(0);
            }
        }
    });

    it("emits well-formed frames with every pseudocode line referenced", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
        });
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lines; line += 1) expect(referenced.has(line)).toBe(true);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(1);
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
    });
});
