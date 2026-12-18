import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./weighted-median";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function reference(values: number[], weights: number[]): number | null {
    const pairs = values
        .map((value, index) => ({ value, weight: weights[index] ?? 0 }))
        .filter((pair) => pair.weight > 0)
        .sort((a, b) => a.value - b.value);
    const total = pairs.reduce((sum, pair) => sum + pair.weight, 0);
    if (total === 0) return null;
    const half = total / 2;
    let prefix = 0;
    for (const pair of pairs) {
        prefix += pair.weight;
        if (prefix >= half) return pair.value;
    }
    return null;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.layout).toBe("array");
        expect(frame.edges).toEqual([]);
        for (const entity of frame.entities) expect(entity.type).toBe("bar");
    });
}

describe("Weighted Median", () => {
    it("emits well-formed frames and terminates", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames);
        expect(frames.length).toBeLessThan(100);
    });

    it("references every pseudocode line on the default input", () => {
        const lines = new Set(
            collect(mod.defaultInput).map((frame) => frame.codeLineNumber as number),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    });

    it("matches the brute-force weighted median on the default input", () => {
        const { values, weights } = mod.defaultInput as { values: number[]; weights: number[] };
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1] as VisualFrame;
        expect(last.meta.median).toBe(reference(values, weights));
    });

    it("matches brute force across random weights and values", () => {
        let seed = 246810;
        const next = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 150; trial += 1) {
            const n = 1 + (next() % 12);
            const values = Array.from({ length: n }, () => next() % 7);
            const weights = Array.from({ length: n }, () => next() % 6);
            const frames = collect({ values, weights });
            checkFrames(frames);
            const last = frames[frames.length - 1] as VisualFrame;
            const expected = reference(values, weights);
            expect(last.meta.median).toBe(expected);

            if (expected !== null) {
                const total = weights.reduce((sum, weight) => sum + weight, 0);
                const half = total / 2;
                let below = 0;
                let above = 0;
                values.forEach((value, index) => {
                    const weight = weights[index] as number;
                    if (value < expected) below += weight;
                    if (value > expected) above += weight;
                });
                expect(below).toBeLessThanOrEqual(half);
                expect(above).toBeLessThanOrEqual(half);
            }
        }
    });

    it("is deterministic", () => {
        const a = collect(mod.defaultInput).map((frame) => frame.description);
        const b = collect(mod.defaultInput).map((frame) => frame.description);
        expect(a).toEqual(b);
    });

    it("handles empty and zero-weight inputs", () => {
        expect((collect({ values: [], weights: [] }).pop() as VisualFrame).meta.median).toBe(null);
        expect(
            (collect({ values: [1, 2], weights: [0, 0] }).pop() as VisualFrame).meta.median,
        ).toBe(null);
    });
});
