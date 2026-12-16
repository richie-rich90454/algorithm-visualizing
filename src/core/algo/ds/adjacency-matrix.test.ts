/**
 * adjacency-matrix.test.ts – Edge-query oracle over direct matrix indexing.
 */

import { describe, expect, it } from "vitest";
import adjacencyMatrix from "./adjacency-matrix";

function queryMeta(input: unknown) {
    const frames = [...adjacencyMatrix.run(input)];
    return frames.find((f) => f.meta.exists !== undefined)!.meta;
}

describe("AdjacencyMatrix", () => {
    it("yields at least one frame", () => {
        const generator = adjacencyMatrix.run(adjacencyMatrix.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = adjacencyMatrix.run(adjacencyMatrix.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("answers edge queries exactly as direct matrix indexing does", () => {
        const matrix = [
            [0, 1, 1, 0],
            [1, 0, 0, 1],
            [1, 0, 0, 1],
            [0, 1, 1, 0],
        ];
        for (let u = 0; u < matrix.length; u += 1) {
            for (let v = 0; v < matrix.length; v += 1) {
                const meta = queryMeta({ matrix, query: [u, v] });
                const expected = matrix[u]?.[v] ?? 0;
                expect(meta.edge).toBe(expected);
                expect(meta.exists).toBe(expected !== 0);
            }
        }
    });

    it("marks exactly the queried cell and mirrors the input matrix", () => {
        const matrix = [
            [0, 2, 0],
            [2, 0, 5],
            [0, 5, 0],
        ];
        const frames = [...adjacencyMatrix.run({ matrix, query: [1, 2] })];
        const queryFrame = frames[1]!;
        const cell = queryFrame.entities.find((e) => e.id === "cell-1-2");
        expect(cell?.value).toBe(5);
        expect(cell?.state).toBe("comparing");
        for (const entity of queryFrame.entities) {
            const { row, col } = entity.metadata as { row: number; col: number };
            expect(entity.value).toBe(matrix[row]?.[col] ?? 0);
        }
    });
});
