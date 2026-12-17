import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./pop-stack-sort";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function referencePass(values: number[]): number[] {
    const out = values.slice();
    const runs: Array<[number, number]> = [];
    let i = 0;
    while (i < out.length) {
        let j = i;
        while (j + 1 < out.length && (out[j] as number) >= (out[j + 1] as number)) j += 1;
        runs.push([i, j]);
        i = j + 1;
    }
    for (const [left, right] of runs) {
        const segment = out.slice(left, right + 1).reverse();
        for (let k = left; k <= right; k += 1) out[k] = segment[k - left] as number;
    }
    return out;
}

function referencePasses(values: number[]): number {
    let current = values.slice();
    let passes = 0;
    const limit = values.length * values.length + 5;
    while (passes < limit) {
        const sorted = current.every(
            (value, index) => index === 0 || value >= (current[index - 1] as number),
        );
        if (sorted) break;
        current = referencePass(current);
        passes += 1;
    }
    return passes;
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

describe("Pop-Stack Sort", () => {
    it("emits well-formed frames and terminates", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames);
        expect(frames.length).toBeLessThan(200);
    });

    it("references every pseudocode line on the default input", () => {
        const lines = new Set(
            collect(mod.defaultInput).map((frame) => frame.codeLineNumber as number),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    });

    it("sorts the default input in the same number of passes as the reference", () => {
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1] as VisualFrame;
        const expected = [...(mod.defaultInput as number[])].sort((a, b) => a - b);
        expect(last.entities.map((entity) => Number(entity.label))).toEqual(expected);
        expect(last.meta.passes).toBe(referencePasses(mod.defaultInput as number[]));
    });

    it("sorts random inputs while preserving the multiset", () => {
        let seed = 13579;
        const next = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 150; trial += 1) {
            const n = 1 + (next() % 12);
            const values = Array.from({ length: n }, () => next() % 8);
            const frames = collect(values);
            checkFrames(frames);
            const last = frames[frames.length - 1] as VisualFrame;
            expect(last.entities.map((entity) => Number(entity.label))).toEqual(
                values.slice().sort((a, b) => a - b),
            );
            expect(last.meta.passes).toBe(referencePasses(values));
        }
    });

    it("is deterministic", () => {
        const a = collect(mod.defaultInput).map((frame) => frame.description);
        const b = collect(mod.defaultInput).map((frame) => frame.description);
        expect(a).toEqual(b);
    });

    it("leaves an already sorted input untouched", () => {
        const frames = collect([1, 2, 3, 4]);
        const last = frames[frames.length - 1] as VisualFrame;
        expect(last.entities.map((entity) => Number(entity.label))).toEqual([1, 2, 3, 4]);
        expect(last.meta.passes).toBe(0);
    });
});
