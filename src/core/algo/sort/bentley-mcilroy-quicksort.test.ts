import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./bentley-mcilroy-quicksort";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalValues(frames: VisualFrame[]): number[] {
    const last = frames[frames.length - 1];
    expect(last).toBeDefined();
    return (last as VisualFrame).entities.map((entity) => Number(entity.label));
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.layout).toBe("array");
        expect(frame.edges).toEqual([]);
        expect(frame.meta).toBeTypeOf("object");
        for (const entity of frame.entities) {
            expect(entity.type).toBe("bar");
            expect(entity.id).toMatch(/^bar-\d+$/);
        }
    });
}

describe("Bentley-McIlroy Quicksort", () => {
    it("matches the built-in sort on the default input", () => {
        const values = mod.defaultInput as number[];
        expect(finalValues(collect(mod.defaultInput))).toEqual([...values].sort((a, b) => a - b));
    });

    it("matches the built-in sort on random arrays full of duplicates", () => {
        let seed = 20261213;
        const next = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 150; trial += 1) {
            const n = 1 + (next() % 24);
            const values = Array.from({ length: n }, () => (next() % 7) - 3);
            const frames = collect(values);
            checkFrames(frames);
            expect(finalValues(frames), `trial ${trial}: ${JSON.stringify(values)}`).toEqual(
                [...values].sort((a, b) => a - b),
            );
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line), `pseudocode line ${line} is never referenced`).toBe(true);
        }
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });

    it("handles empty and single-element arrays", () => {
        expect(finalValues(collect([]))).toEqual([]);
        expect(finalValues(collect([42]))).toEqual([42]);
    });

    it("terminates with a bounded number of frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(3);
        expect(frames.length).toBeLessThan(2000);
    });
});
