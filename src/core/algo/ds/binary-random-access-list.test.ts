/**
 * binary-random-access-list.test.ts – Oracle, shape, termination and determinism.
 */

import { describe, expect, it } from "vitest";
import binaryRandomAccessList from "./binary-random-access-list";

type ListOp = ["cons", number] | ["lookup", number] | ["uncons"];

const ops = (
    binaryRandomAccessList.defaultInput as { ops: ListOp[] }
).ops;

/** Independent oracle: a plain JavaScript array. */
const oracle = (): { sequence: number[]; lookups: Array<number | null> } => {
    const sequence: number[] = [];
    const lookups: Array<number | null> = [];
    for (const op of ops) {
        if (op[0] === "cons") {
            sequence.push(op[1]);
        } else if (op[0] === "lookup") {
            lookups.push(sequence[op[1]] ?? null);
        } else {
            sequence.shift();
        }
    }
    return { sequence, lookups };
};

const collect = () => [...binaryRandomAccessList.run(binaryRandomAccessList.defaultInput)];

describe("BinaryRandomAccessList", () => {
    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(3);
        const lineCount = binaryRandomAccessList.pseudocode?.length ?? 0;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.layout).toBe("graph");
        });
    });

    it("matches the array oracle for the final sequence and lookups", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        const expected = oracle();
        expect(last?.meta.sequence).toEqual(expected.sequence);
        expect(last?.meta.lookups).toEqual(expected.lookups);
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect().map((frame) => frame.codeLineNumber));
        const lines = new Set((binaryRandomAccessList.pseudocode ?? []).map((_, index) => index));
        expect(used).toEqual(lines);
    });

    it("terminates and is deterministic across runs", () => {
        const signature = (frames: ReturnType<typeof collect>): string =>
            frames
                .map(
                    (frame) =>
                        `${frame.description}|${frame.codeLineNumber}|` +
                        frame.entities.map((e) => `${e.id}:${e.label}:${e.state}`).join(","),
                )
                .join("\n");
        expect(signature(collect())).toBe(signature(collect()));
    });
});
