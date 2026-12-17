/** spsa-search.test.ts - Known-minimum oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./spsa-search";

function collect(input: unknown) {
    return [...mod.run(input)];
}

type Frames = ReturnType<typeof collect>;

function assertFrameShape(frames: Frames): void {
    expect(frames.length).toBeGreaterThan(2);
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
            expect(Number.isFinite(entity.value)).toBe(true);
        });
    });
}

describe("SpsaSearch", () => {
    it("produces well-formed frames on the default input and terminates", () => {
        assertFrameShape(collect(mod.defaultInput));
    });

    it("converges toward the known quadratic minimum", () => {
        // The oracle is the exact minimizer (1, 2) of the default objective.
        const last = collect(mod.defaultInput).at(-1)!;
        const best = last.meta.bestTheta as number[];
        const distance = Math.hypot(best[0]! - 1, best[1]! - 2);
        expect(distance).toBeLessThan(0.5);
        expect(last.meta.bestValue as number).toBeLessThan(0.25);
    });

    it("matches the oracle when the start is already optimal", () => {
        const last = collect({ start: [1, 2], target: [1, 2], steps: 5, seed: 3 }).at(-1)!;
        expect(last.meta.bestValue).toBe(0);
    });

    it("is deterministic for the same seed", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first.map((frame) => frame.meta.theta)).toEqual(
            second.map((frame) => frame.meta.theta),
        );
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        expect([...used].sort((a, b) => (a as number) - (b as number))).toEqual([0, 1, 2, 3, 4, 5]);
    });
});
