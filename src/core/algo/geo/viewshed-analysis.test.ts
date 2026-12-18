/**
 * viewshed-analysis.test.ts – Analytic flat/wall oracles, monotonicity in eye
 * height, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./viewshed-analysis";

type Grid = number[][];

function collect(input: unknown) {
    return [...mod.run(input)];
}

function visibleSet(input: unknown): Set<string> {
    const out = new Set<string>();
    for (const frame of collect(input)) {
        if (frame.codeLineNumber === 4) {
            const [r, c] = frame.meta["target"] as [number, number];
            out.add(`${r},${c}`);
        }
    }
    return out;
}

describe("ViewshedAnalysis", () => {
    it("sees every cell on flat terrain", () => {
        const heights: Grid = Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => 0));
        const frames = collect({ heights, observer: [2, 2], eyeHeight: 1, radius: 2 });
        const last = frames[frames.length - 1]!;
        expect(last.meta["visibleCount"]).toBe(last.meta["targets"]);
    });

    it("hides a target behind a wall and sees one in front", () => {
        const heights: Grid = Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => 0));
        for (let r = 0; r < 5; r += 1) heights[r]![2] = 5;
        const set = visibleSet({ heights, observer: [2, 0], eyeHeight: 1, radius: 4 });
        expect(set.has("2,1")).toBe(true);
        expect(set.has("2,4")).toBe(false);
    });

    it("does not let a tall target block its own line of sight", () => {
        const heights: Grid = Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => 0));
        heights[0]![4] = 5;
        const set = visibleSet({ heights, observer: [0, 0], eyeHeight: 1, radius: 4 });
        expect(set.has("0,4")).toBe(true);
    });

    it("is monotone in eye height", () => {
        const input = mod.defaultInput as {
            heights: Grid;
            observer: [number, number];
            radius: number;
        };
        const low = visibleSet({ ...input, eyeHeight: 0 });
        const high = visibleSet({ ...input, eyeHeight: 3 });
        for (const key of low) expect(high.has(key)).toBe(true);
        expect(high.size).toBeGreaterThan(low.size);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const once = collect(mod.defaultInput);
        const twice = collect(mod.defaultInput);
        expect(once).toEqual(twice);
        expect(once[once.length - 1]?.codeLineNumber).toBe(mod.pseudocode!.length - 1);
    });
});
