/**
 * varshamov-tenengolts-code.test.ts - Independent brute-force insertion oracle,
 * all-deletion recovery, codeword invariants, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./varshamov-tenengolts-code";
import type { VisualFrame } from "@/types";

interface Input {
    n: number;
    data: number[];
    deletion: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function codewordOf(frames: VisualFrame[]): number[] {
    const frame = frames.find((f) => f.codeLineNumber === 5);
    return (frame?.meta["word"] as number[]) ?? [];
}

/** Independent decoder: try every insertion and keep the one with checksum 0. */
function bruteDecode(received: number[], modulus: number): number[] | null {
    for (let position = 1; position <= received.length + 1; position += 1) {
        for (const bit of [0, 1]) {
            const candidate = [
                ...received.slice(0, position - 1),
                bit,
                ...received.slice(position - 1),
            ];
            const checksum =
                candidate.reduce((sum, value, index) => sum + (index + 1) * value, 0) % modulus;
            if (checksum === 0) return candidate;
        }
    }
    return null;
}

describe("Varshamov-Tenengolts Code", () => {
    const input = mod.defaultInput as Input;

    it("encodes a codeword with checksum zero and the data preserved", () => {
        const frames = collect(input);
        const codeword = codewordOf(frames);
        const r = Math.ceil(Math.log2(input.n + 1));
        expect(codeword).toHaveLength(input.n);
        expect(
            codeword.reduce((sum, value, index) => sum + (index + 1) * value, 0) % (input.n + 1),
        ).toBe(0);
        const checkPositions = Array.from({ length: r }, (_, bit) => 2 ** bit);
        const dataPositions = codeword
            .map((_, index) => index + 1)
            .filter((position) => !checkPositions.includes(position));
        input.data.forEach((value, index) =>
            expect(codeword[(dataPositions[index] as number) - 1]).toBe(value),
        );
    });

    it("recovers the codeword after a deletion at every position", () => {
        const codeword = codewordOf(collect(input));
        for (let deletion = 1; deletion <= input.n; deletion += 1) {
            const frames = collect({ ...input, deletion });
            const last = frames.at(-1)!;
            const received = frames.find((f) => f.codeLineNumber === 6)!.meta["word"] as number[];
            expect(bruteDecode(received, input.n + 1)).toEqual(codeword);
            expect(last.meta["matches"]).toBe(true);
            expect(last.meta["word"]).toEqual(codeword);
            expect(last.meta["insertBit"]).toBe(codeword[deletion - 1]);
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength((frame.meta["word"] as number[]).length);
            expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
