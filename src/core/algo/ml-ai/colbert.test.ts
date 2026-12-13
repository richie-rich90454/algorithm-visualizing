/**
 * colbert.test.ts - Independent late-interaction score, frame contract, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./colbert";
import type { VisualFrame } from "@/types";

interface TokenEmbedding {
    token: string;
    vector: number[];
}
interface Input {
    query: TokenEmbedding[];
    document: TokenEmbedding[];
}

/** Independent unit normalization using Math.hypot. */
function unit(vector: number[]): number[] {
    const norm = Math.hypot(...vector);
    return norm === 0 ? vector.map(() => 0) : vector.map((value) => value / norm);
}

/** Independent similarity matrix, MaxSim vector, and summed relevance. */
function reference(input: Input) {
    const query = input.query.map((item) => unit(item.vector));
    const document = input.document.map((item) => unit(item.vector));
    const matrix = query.map((q) =>
        document.map((d) => q.reduce((sum, value, index) => sum + value * (d[index] ?? 0), 0)),
    );
    const maxSim = matrix.map((row) => Math.max(...row));
    return { matrix, maxSim, relevance: maxSim.reduce((sum, value) => sum + value, 0) };
}

function checkFrames(frames: VisualFrame[], rows: number, cols: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("matrix");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.entities.length).toBe(rows * cols);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(rows);
        expect(frame.meta["cols"]).toBe(cols);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("ColBERT Late Interaction", () => {
    it("matches an independent MaxSim computation", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.query.length, input.document.length);
        const expected = reference(input);
        const final = frames[frames.length - 1];
        expect(Number(final?.meta["relevance"])).toBeCloseTo(expected.relevance, 12);

        for (const entity of final?.entities ?? []) {
            const row = entity.metadata["row"] as number;
            const col = entity.metadata["col"] as number;
            expect(Number(entity.value)).toBeCloseTo(expected.matrix[row]?.[col] ?? 0, 12);
        }
        const maxFrame = frames.find((frame) => frame.meta["maxSim"] !== undefined);
        expect(Number(maxFrame?.meta["maxSim"])).toBeCloseTo(expected.maxSim[0] ?? 0, 12);
    });

    it("ranks a matching document above a mismatched one", () => {
        const query = [
            { token: "cat", vector: [1, 0] },
            { token: "sat", vector: [0, 1] },
        ];
        const matching = [...mod.run({
            query,
            document: [
                { token: "cat", vector: [1, 0] },
                { token: "sat", vector: [0, 1] },
            ],
        })];
        const mismatched = [...mod.run({
            query,
            document: [{ token: "dog", vector: [0.7, 0.7] }],
        })];
        const matchingScore = Number(matching[matching.length - 1]?.meta["relevance"]);
        const mismatchedScore = Number(mismatched[mismatched.length - 1]?.meta["relevance"]);
        expect(matchingScore).toBeCloseTo(2, 12);
        expect(mismatchedScore).toBeLessThan(matchingScore);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(second).toBe(first);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
