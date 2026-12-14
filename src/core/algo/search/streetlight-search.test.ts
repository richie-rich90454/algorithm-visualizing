/** streetlight-search.test.ts - Prefix oracle, frame shape, line coverage, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./streetlight-search";
import type { VisualFrame } from "@/types";

interface Input {
    array: number[];
    target: number;
    lit: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: linear search restricted to the lit prefix. */
function oracle(array: number[], target: number, lit: number): number {
    const k = Math.max(0, Math.min(array.length, Math.floor(lit)));
    for (let i = 0; i < k; i += 1) {
        if (array[i] === target) return i;
    }
    return -1;
}

function checkFrames(frames: VisualFrame[], n: number): void {
    const lines = mod.pseudocode ?? [];
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities).toHaveLength(n);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        expect(frame.meta).toBeTypeOf("object");
    });
}

describe("StreetlightSearch", () => {
    it("matches the prefix oracle and ignores targets in the dark", () => {
        const cases: Input[] = [
            { array: [8, 3, 5, 9, 1, 7], target: 7, lit: 3 },
            { array: [8, 3, 5, 9], target: 3, lit: 2 },
            { array: [8, 3, 5, 9], target: 9, lit: 2 },
            { array: [8, 3, 5, 9], target: 8, lit: 1 },
            { array: [8, 3, 5, 9], target: 8, lit: 0 },
            { array: [4, 4, 4], target: 4, lit: 99 },
            { array: [], target: 1, lit: 3 },
        ];
        for (const input of cases) {
            const frames = collect(input);
            checkFrames(frames, input.array.length);
            const last = frames[frames.length - 1] as VisualFrame;
            expect(last.meta["foundIndex"]).toBe(oracle(input.array, input.target, input.lit));
        }
    });

    it("references every pseudocode line on the default input", () => {
        const frames = collect(mod.defaultInput);
        const referenced = [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort(
            (a, b) => a - b,
        );
        expect(referenced).toEqual((mod.pseudocode ?? []).map((_, index) => index));
    });

    it("never examines a position outside the lit prefix", () => {
        const input: Input = { array: [1, 2, 3, 4, 5], target: 5, lit: 2 };
        const frames = collect(input);
        for (const frame of frames) {
            const comparing = frame.entities.filter((entity) => entity.state === "comparing");
            for (const entity of comparing) {
                expect(Number(entity.metadata["index"])).toBeLessThan(input.lit);
            }
        }
    });

    it("is deterministic and terminates", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
