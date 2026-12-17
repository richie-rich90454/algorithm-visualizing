import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./linked-list-merge-sort";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalValues(frames: VisualFrame[]): number[] {
    const last = frames[frames.length - 1];
    expect(last).toBeDefined();
    return (last as VisualFrame).entities.map((entity) => Number(entity.label));
}

describe("Linked-List Merge Sort", () => {
    it("matches the built-in sort on the default input", () => {
        const values = mod.defaultInput as number[];
        expect(finalValues(collect(mod.defaultInput))).toEqual([...values].sort((a, b) => a - b));
    });

    it("matches the built-in sort on random arrays", () => {
        let seed = 24680;
        const next = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 120; trial += 1) {
            const n = 1 + (next() % 20);
            const values = Array.from({ length: n }, () => (next() % 51) - 25);
            expect(
                finalValues(collect(values)),
                `trial ${trial}: ${JSON.stringify(values)}`,
            ).toEqual([...values].sort((a, b) => a - b));
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(3);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBe((mod.defaultInput as number[]).length);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.layout).toBe("array");
            for (const entity of frame.entities) {
                expect(entity.type).toBe("bar");
                expect(entity.id).toMatch(/^bar-\d+$/);
            }
            if (frame.codeLineNumber !== undefined) referenced.add(frame.codeLineNumber);
        });
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line), `pseudocode line ${line} is never referenced`).toBe(true);
        }
    });

    it("keeps one node per element in every frame", () => {
        const frames = collect(mod.defaultInput);
        for (const frame of frames) {
            const ids = frame.entities.map((entity) => entity.id).sort();
            expect(new Set(ids).size).toBe(ids.length);
            expect(ids.length).toBe((mod.defaultInput as number[]).length);
        }
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });

    it("handles empty and single-element inputs", () => {
        expect(finalValues(collect([]))).toEqual([]);
        expect(finalValues(collect([7]))).toEqual([7]);
    });
});
