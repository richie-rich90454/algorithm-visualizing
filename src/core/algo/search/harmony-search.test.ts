/** harmony-search.test.ts - Monotone-best oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./harmony-search";

function collect(input: unknown) {
    return [...mod.run(input)];
}

type Frames = ReturnType<typeof collect>;

function assertFrameShape(frames: Frames): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.layout).toBe("array");
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.entities.length).toBeGreaterThan(0);
        frame.entities.forEach((entity) => {
            expect(entity.type).toBe("bar");
            expect(Number.isFinite(entity.value as number)).toBe(true);
            expect(entity.value as number).toBeGreaterThanOrEqual(0);
            expect(entity.value as number).toBeLessThanOrEqual(10);
        });
    });
}

describe("HarmonySearch", () => {
    it("produces well-formed frames on the default input and terminates", () => {
        const frames = collect(mod.defaultInput);
        assertFrameShape(frames);
        expect(frames.length).toBeGreaterThan(5);
    });

    it("never worsens the best objective in memory", () => {
        const frames = collect(mod.defaultInput);
        let best = Infinity;
        for (const frame of frames) {
            const value = frame.meta.bestObjective as number;
            expect(value).toBeLessThanOrEqual(best + 1e-9);
            best = Math.min(best, value);
        }
    });

    it("converges near the minimizer of the demo function", () => {
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1]!;
        expect(Math.abs((last.meta.root as number) - 3)).toBeLessThan(0.5);
    });

    it("is deterministic for the same seed and differs across seeds", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );

        const other = collect({ iterations: 25, memory: 5, seed: 987654 });
        expect(other.map((frame) => frame.meta.best)).not.toEqual(
            first.map((frame) => frame.meta.best),
        );
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        expect([...used].sort((a, b) => (a as number) - (b as number))).toEqual([0, 1, 2, 3, 4]);
    });

    it("respects clamped parameters", () => {
        const frames = collect({ iterations: 1, memory: 3, seed: 1 });
        assertFrameShape(frames);
        expect(frames[0]!.entities).toHaveLength(3);
    });
});
