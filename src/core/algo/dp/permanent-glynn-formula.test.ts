/**
 * permanent-glynn-formula.test.ts - Brute-force permutation oracle on several
 * matrices, known matching counts, frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./permanent-glynn-formula";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: the defining sum over permutations. */
function bruteForce(matrix: number[][]): number {
    const n = matrix.length;
    const used = new Array<boolean>(n).fill(false);
    let total = 0;
    const walk = (row: number, product: number): void => {
        if (row === n) {
            total += product;
            return;
        }
        for (let col = 0; col < n; col += 1) {
            if (used[col]) continue;
            used[col] = true;
            walk(row + 1, product * (matrix[row]?.[col] ?? 0));
            used[col] = false;
        }
    };
    walk(0, 1);
    return total;
}

const MATRICES: number[][][] = [
    [
        [1, 2, 0],
        [0, 1, 3],
        [2, 0, 1],
    ],
    [
        [1, 0, 1],
        [0, 1, 1],
        [1, 1, 0],
    ],
    [
        [1, 1, 0, 0],
        [0, 1, 1, 0],
        [0, 0, 1, 1],
        [1, 0, 0, 1],
    ],
    [
        [2, -1, 3],
        [4, 0, 1],
        [-2, 5, 1],
    ],
];

describe("Permanent (Glynn)", () => {
    it("matches the brute-force permutation sum", () => {
        for (const matrix of MATRICES) {
            const frames = collect({ matrix });
            expect(Number(frames.at(-1)?.meta["answer"])).toBe(bruteForce(matrix));
        }
    });

    it("counts perfect matchings for a 0-1 matrix", () => {
        const cycle = [
            [1, 1, 0, 0],
            [0, 1, 1, 0],
            [0, 0, 1, 1],
            [1, 0, 0, 1],
        ];
        expect(Number(collect({ matrix: cycle }).at(-1)?.meta["answer"])).toBe(2);
    });

    it("handles 1 by 1 and 2 by 2 matrices", () => {
        expect(Number(collect({ matrix: [[7]] }).at(-1)?.meta["answer"])).toBe(7);
        expect(
            Number(
                collect({
                    matrix: [
                        [1, 2],
                        [3, 4],
                    ],
                }).at(-1)?.meta["answer"],
            ),
        ).toBe(10);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(lines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(lines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
