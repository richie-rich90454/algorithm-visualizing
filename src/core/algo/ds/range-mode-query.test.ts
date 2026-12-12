/**
 * range-mode-query.test.ts – Oracle and shape tests for Range Mode Query.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import rangeMode from "./range-mode-query";

interface RangeModeInput {
    values: number[];
    queries: Array<[number, number]>;
}

/** Independent brute-force oracle: scan the range and count. */
function bruteMode(values: number[], left: number, right: number): { value: number; count: number } {
    const counts = new Map<number, number>();
    for (let index = left; index <= right; index += 1) {
        const value = values[index] as number;
        counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    let best = { value: -1, count: 0 };
    for (const [value, count] of counts) {
        if (count > best.count || (count === best.count && value < best.value)) {
            best = { value, count };
        }
    }
    return best;
}

function collectFrames(input: RangeModeInput): VisualFrame[] {
    return [...rangeMode.run(input)];
}

function answeredModes(frames: VisualFrame[]): Array<{ value: number; count: number }> {
    return frames
        .filter((frame) => frame.meta.answer === true)
        .map((frame) => ({ value: frame.meta.mode as number, count: frame.meta.count as number }));
}

describe("RangeModeQuery", () => {
    const inputs: RangeModeInput[] = [
        rangeMode.defaultInput as RangeModeInput,
        {
            values: [5, 5, 1, 2, 1, 5, 2, 2, 1],
            queries: [
                [0, 8],
                [1, 4],
                [2, 2],
                [3, 7],
            ],
        },
    ];

    it("matches the brute-force mode for every query", () => {
        for (const input of inputs) {
            const expected = input.queries.map(([left, right]) => bruteMode(input.values, left, right));
            expect(answeredModes(collectFrames(input))).toEqual(expected);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collectFrames(inputs[0] as RangeModeInput);
        const pseudocodeLength = rangeMode.pseudocode?.length ?? 0;
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(rangeMode.visualType);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(typeof frame.codeLineNumber).toBe("number");
            expect(frame.codeLineNumber as number).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(pseudocodeLength);
            referenced.add(frame.codeLineNumber as number);
            const ids = new Set<string>();
            for (const entity of frame.entities) {
                expect(ids.has(entity.id)).toBe(false);
                ids.add(entity.id);
                expect(typeof entity.label).toBe("string");
                expect(typeof entity.x).toBe("number");
                expect(typeof entity.y).toBe("number");
                expect(typeof entity.width).toBe("number");
                expect(typeof entity.height).toBe("number");
                expect(entity.metadata).toBeTypeOf("object");
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...referenced].sort((a, b) => a - b)).toEqual(
            Array.from({ length: pseudocodeLength }, (_, index) => index),
        );
    });

    it("terminates and is deterministic", () => {
        const first = collectFrames(inputs[0] as RangeModeInput);
        const second = collectFrames(inputs[0] as RangeModeInput);
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
