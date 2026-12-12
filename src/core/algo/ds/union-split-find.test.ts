/**
 * union-split-find.test.ts – Oracle and shape tests for Union-Split-Find.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import unionSplitFind from "./union-split-find";

type Operation = [string, number];

interface UsfInput {
    size: number;
    operations: Operation[];
}

/** Independent oracle: plain boundary array with a linear left scan. */
function naiveRun(input: UsfInput): { results: number[]; boundaries: string[] } {
    const boundary = new Array<boolean>(input.size).fill(true);
    const find = (x: number): number => {
        let index = x;
        while (index > 0 && !boundary[index]) {
            index -= 1;
        }
        return index;
    };
    const results: number[] = [];
    const boundaries: string[] = [];
    for (const [kind, x] of input.operations) {
        if (kind === "union") {
            const set = find(x);
            let next = set + 1;
            while (next < input.size && !boundary[next]) {
                next += 1;
            }
            if (next < input.size) {
                boundary[next] = false;
            }
        } else if (kind === "split") {
            if (x > 0 && find(x) !== x) {
                boundary[x] = true;
            }
        }
        results.push(find(x));
        boundaries.push(
            boundary
                .map((isStart, index) => (isStart ? index : -1))
                .filter((index) => index >= 0)
                .join(","),
        );
    }
    return { results, boundaries };
}

function collectFrames(input: UsfInput): VisualFrame[] {
    return [...unionSplitFind.run(input)];
}

describe("UnionSplitFind", () => {
    const inputs: UsfInput[] = [
        unionSplitFind.defaultInput as UsfInput,
        {
            size: 10,
            operations: [
                ["union", 4],
                ["union", 5],
                ["split", 5],
                ["find", 9],
                ["union", 0],
                ["split", 0],
                ["union", 8],
            ],
        },
    ];

    it("matches the naive partition simulation for every operation", () => {
        for (const input of inputs) {
            const expected = naiveRun(input);
            const frames = collectFrames(input).filter(
                (frame) => typeof frame.meta.result === "number",
            );
            expect(frames.map((frame) => frame.meta.result)).toEqual(expected.results);
            expect(frames.map((frame) => frame.meta.boundaries)).toEqual(expected.boundaries);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collectFrames(inputs[0] as UsfInput);
        const pseudocodeLength = unionSplitFind.pseudocode?.length ?? 0;
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(unionSplitFind.visualType);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(typeof frame.codeLineNumber).toBe("number");
            expect(frame.codeLineNumber as number).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(pseudocodeLength);
            referenced.add(frame.codeLineNumber as number);
            const ids = new Set<string>();
            for (const entity of frame.entities) {
                expect(ids.has(entity.id)).toBe(false);
                ids.add(entity.id);
                expect(typeof entity.label).toBe("string");
                expect(entity.metadata).toBeTypeOf("object");
            }
        });
        expect([...referenced].sort((a, b) => a - b)).toEqual(
            Array.from({ length: pseudocodeLength }, (_, index) => index),
        );
    });

    it("terminates and is deterministic", () => {
        const first = collectFrames(inputs[0] as UsfInput);
        const second = collectFrames(inputs[0] as UsfInput);
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
