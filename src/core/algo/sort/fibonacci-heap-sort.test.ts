import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./fibonacci-heap-sort";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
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

describe("Fibonacci Heap Sort", () => {
    it("emits well-formed frames and terminates", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames);
        expect(frames.length).toBeLessThan(300);
    });

    it("references every pseudocode line on the default input", () => {
        const lines = new Set(
            collect(mod.defaultInput).map((frame) => frame.codeLineNumber as number),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    });

    it("sorts the default input", () => {
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1] as VisualFrame;
        expect(last.entities.map((entity) => Number(entity.label))).toEqual(
            [...(mod.defaultInput as number[])].sort((a, b) => a - b),
        );
    });

    it("keeps the emitted sorted prefix equal to the smallest extracted values", () => {
        const frames = collect(mod.defaultInput);
        const expected = [...(mod.defaultInput as number[])].sort((a, b) => a - b);
        for (const frame of frames) {
            if (frame.codeLineNumber !== 4) continue;
            const extracted = Number(frame.meta.extracted);
            const prefix = frame.entities.slice(0, extracted).map((entity) => Number(entity.label));
            expect(prefix).toEqual(expected.slice(0, extracted));
            for (let i = 1; i < prefix.length; i += 1) {
                expect(prefix[i]).toBeGreaterThanOrEqual(prefix[i - 1] as number);
            }
        }
    });

    it("sorts random arrays and preserves the multiset", () => {
        let seed = 314159;
        const next = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 120; trial += 1) {
            const n = next() % 13;
            const values = Array.from({ length: n }, () => next() % 9);
            const frames = collect(values);
            checkFrames(frames);
            const last = frames[frames.length - 1] as VisualFrame;
            expect(last.entities.map((entity) => Number(entity.label))).toEqual(
                values.slice().sort((a, b) => a - b),
            );
        }
    });

    it("is deterministic", () => {
        const a = collect(mod.defaultInput).map((frame) => frame.description);
        const b = collect(mod.defaultInput).map((frame) => frame.description);
        expect(a).toEqual(b);
    });

    it("handles an empty array", () => {
        const frames = collect([]);
        expect(frames.length).toBe(1);
        expect(frames[0]?.entities).toEqual([]);
    });
});
