/**
 * sampling-profiler.test.ts - Brute-force count oracle, count invariants,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./sampling-profiler";
import type { VisualFrame } from "@/types";

interface Input {
    samples: string[][];
}

function checkFrames(frames: VisualFrame[], functions: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(functions);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

/** Independent nested-loop aggregation with a per-stack set for inclusive. */
function reference(samples: string[][]): {
    self: Record<string, number>;
    inclusive: Record<string, number>;
} {
    const self: Record<string, number> = {};
    const inclusive: Record<string, number> = {};
    for (const stack of samples) {
        const leaf = stack[stack.length - 1] ?? "";
        self[leaf] = (self[leaf] ?? 0) + 1;
        const seen: string[] = [];
        for (const name of stack) {
            if (!seen.includes(name)) seen.push(name);
        }
        for (const name of seen) inclusive[name] = (inclusive[name] ?? 0) + 1;
    }
    return { self, inclusive };
}

describe("SamplingProfiler", () => {
    it("matches a brute-force aggregation", () => {
        const cases: Input[] = [
            {
                samples: [
                    ["main", "parse", "scan"],
                    ["main", "parse", "scan"],
                    ["main", "render", "blit"],
                    ["main", "render", "layout"],
                    ["main", "parse", "lex"],
                    ["main", "render", "blit"],
                ],
            },
            {
                samples: [
                    ["a", "b", "c"],
                    ["a", "b", "c"],
                    ["a", "b", "c"],
                ],
            },
            {
                samples: [
                    ["root", "loop", "loop", "work"],
                    ["root", "work"],
                ],
            },
            { samples: [["only"]] },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            const functions = new Set(input.samples.flat()).size;
            checkFrames(frames, functions);
            const expected = reference(input.samples);
            const finalMeta = frames[frames.length - 1]?.meta;
            const self = finalMeta?.["self"] as Record<string, number>;
            for (const name of Object.keys(self)) {
                expect(self[name]).toBe(expected.self[name] ?? 0);
            }
            expect(finalMeta?.["inclusive"]).toEqual(expected.inclusive);
        }
    });

    it("keeps self at most inclusive and roots at the sample count", () => {
        const samples = [
            ["main", "parse", "scan"],
            ["main", "parse", "scan"],
            ["main", "render", "blit"],
            ["main", "render", "layout"],
            ["main", "parse", "lex"],
            ["main", "render", "blit"],
        ];
        const frames = [...mod.run({ samples })];
        const finalMeta = frames[frames.length - 1]?.meta;
        const self = finalMeta?.["self"] as Record<string, number>;
        const inclusive = finalMeta?.["inclusive"] as Record<string, number>;
        for (const name of Object.keys(inclusive)) {
            expect(self[name] ?? 0).toBeLessThanOrEqual(inclusive[name] ?? 0);
        }
        expect(inclusive["main"]).toBe(samples.length);
        const total = Object.values(self).reduce((sum, value) => sum + value, 0);
        expect(total).toBe(samples.length);
    });

    it("is deterministic across repeated runs", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first[first.length - 1]?.meta["inclusive"]).toEqual(
            second[second.length - 1]?.meta["inclusive"],
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
