/**
 * green-sorting-network.test.ts – Oracle, shape, termination and determinism
 * checks for Green's 16-input sorting network.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./green-sorting-network";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** The independent oracle: the platform's comparison sort. */
function oracle(values: number[]): number[] {
    return [...values].sort((a, b) => a - b);
}

function finalValues(frames: VisualFrame[]): number[] {
    const last = frames[frames.length - 1] as VisualFrame;
    return last.entities.map((entity) => entity.value as number);
}

function checkShape(frames: VisualFrame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(lines).toBeGreaterThanOrEqual(5);
    expect(lines).toBeLessThanOrEqual(12);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities).toHaveLength(16);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber as number).toBeLessThan(lines);
        expect(frame.layout).toBe("array");
        expect(frame.meta).toBeTypeOf("object");
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < lines; line += 1) {
        expect(used.has(line), `pseudocode line ${line} is never referenced`).toBe(true);
    }
}

describe("Green's 16-input sorting network", () => {
    it("emits well-formed frames and terminates in the sorted state", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(20);
        checkShape(frames);
        expect(finalValues(frames)).toEqual(oracle(mod.defaultInput as number[]));
    });

    it("sorts permutations, duplicates and 0-1 inputs like the oracle", () => {
        let seed = 20261214;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        const cases: number[][] = [
            Array.from({ length: 16 }, (_, i) => i + 1),
            Array.from({ length: 16 }, (_, i) => 16 - i),
            new Array(16).fill(7),
            [3, 3, 1, 1, 2, 2, 5, 5, 4, 4, 0, 0, 9, 9, 8, 8],
        ];
        for (let t = 0; t < 80; t += 1) {
            cases.push(Array.from({ length: 16 }, () => rand() % 50));
        }
        for (let mask = 0; mask < 256; mask += 1) {
            cases.push(Array.from({ length: 16 }, (_, i) => ((mask >> (i % 8)) & 1) as number));
        }
        for (const values of cases) {
            expect(finalValues(collect(values)), JSON.stringify(values)).toEqual(oracle(values));
        }
    });

    it("is deterministic for the same input", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        expect(
            JSON.stringify(collect([5, 4, 3, 2, 1, 0, 9, 8, 7, 6, 15, 14, 13, 12, 11, 10])),
        ).toBe(JSON.stringify(collect([5, 4, 3, 2, 1, 0, 9, 8, 7, 6, 15, 14, 13, 12, 11, 10])));
    });

    it("never throws on malformed input and still emits 16 wires", () => {
        for (const bad of [null, undefined, 42, "nope", {}, [1, "x", Number.NaN]]) {
            const frames = collect(bad);
            expect(frames[0]?.entities).toHaveLength(16);
        }
    });
});
