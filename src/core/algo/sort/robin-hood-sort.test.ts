/** robin-hood-sort.test.ts - Brute-force oracle, multiset preservation, steal path, termination. */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./robin-hood-sort";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function values(frame: VisualFrame): number[] {
    return frame.entities.map((entity) => entity.value as number);
}

function checkShape(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.layout).toBe("array");
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        expect(Array.isArray(frame.edges)).toBe(true);
        frame.entities.forEach((entity) => {
            expect(entity.type).toBe("bar");
            expect(entity.id).toBeTruthy();
            expect(typeof entity.label).toBe("string");
            expect(Number.isFinite(entity.value as number)).toBe(true);
        });
    });
}

function checkEveryLineReferenced(frames: VisualFrame[]): void {
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("Robin Hood Sort", () => {
    it("exposes the documented frame shape and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        checkShape(frames);
        checkEveryLineReferenced(frames);
        expect(values(frames[frames.length - 1]!)).toEqual(
            [...(mod.defaultInput as number[])].sort((a, b) => a - b),
        );
    });

    it("matches a native sort on random arrays with duplicates and negatives", () => {
        const rnd = seeded(777);
        for (let t = 0; t < 150; t += 1) {
            const n = Math.floor(rnd() * 16);
            const input = Array.from({ length: n }, () => Math.floor(rnd() * 21) - 10);
            const frames = collect(input);
            expect(values(frames[frames.length - 1]!)).toEqual([...input].sort((a, b) => a - b));
        }
    });

    it("preserves the input multiset at every frame", () => {
        const input = [5, -2, 5, 0, 9, 1, -2, 7];
        const expected = [...input].sort((a, b) => a - b);
        for (const frame of collect(input)) {
            expect(values(frame).sort((a, b) => a - b)).toEqual(expected);
        }
    });

    it("sorts a clustered input that forces chain stealing", () => {
        const input = [0, 1000, ...Array.from({ length: 30 }, (_, i) => 500 + (i % 15))];
        const frames = collect(input);
        const last = frames[frames.length - 1]!;
        expect(last.meta.steals as number).toBeGreaterThan(0);
        expect(values(last)).toEqual([...input].sort((a, b) => a - b));
    });

    it("handles an empty array and a single value", () => {
        const empty = collect([]);
        expect(empty[empty.length - 1]!.entities).toHaveLength(0);
        const one = collect([-3]);
        expect(values(one[one.length - 1]!)).toEqual([-3]);
    });

    it("is deterministic and terminates", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
    });
});
