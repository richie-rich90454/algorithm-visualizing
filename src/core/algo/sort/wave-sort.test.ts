import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./wave-sort";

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

describe("Wave Sort", () => {
    it("emits well-formed frames and terminates", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames);
        expect(frames.length).toBeLessThan(2000);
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

    it("sorts random arrays", () => {
        let seed = 20250401;
        const next = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 80; trial += 1) {
            const n = next() % 13;
            const values = Array.from({ length: n }, () => next() % 10);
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

    it("handles tiny and empty inputs", () => {
        expect(collect([]).length).toBeGreaterThan(0);
        const single = collect([5]);
        expect(
            (single[single.length - 1] as VisualFrame).entities.map((entity) => entity.label),
        ).toEqual(["5"]);
    });
});
