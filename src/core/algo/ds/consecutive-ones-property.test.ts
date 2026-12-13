/**
 * consecutive-ones-property.test.ts - Brute-force permutation oracle, order
 * validation, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./consecutive-ones-property";

interface Input {
    matrix: number[][];
}

/** Direct check: a row's 1s occupy one contiguous block in this order. */
function satisfies(matrix: number[][], order: number[]): boolean {
    return matrix.every((row) => {
        const positions = order
            .map((column, position) => ({ column, position }))
            .filter(({ column }) => row[column] === 1)
            .map(({ position }) => position);
        if (positions.length <= 1) return true;
        return (positions.at(-1) as number) - (positions[0] as number) === positions.length - 1;
    });
}

/** Exhaustive oracle over all column permutations. */
function oracle(matrix: number[][]): boolean {
    const columns = matrix[0]?.length ?? 0;
    const order = Array.from({ length: columns }, (_, index) => index);
    const permute = (start: number): boolean => {
        if (start === order.length) return satisfies(matrix, order);
        for (let index = start; index < order.length; index += 1) {
            [order[start], order[index]] = [order[index] as number, order[start] as number];
            if (permute(start + 1)) return true;
            [order[start], order[index]] = [order[index] as number, order[start] as number];
        }
        return false;
    };
    return permute(0);
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

describe("Consecutive Ones Property", () => {
    it("finds a valid order on the default matrix", () => {
        const input = mod.defaultInput as Input;
        const last = drain().at(-1) as VisualFrame;
        expect(last.meta.found).toBe(true);
        const order = last.meta.order as number[];
        expect(order.length).toBe(input.matrix[0]?.length ?? 0);
        expect(satisfies(input.matrix, order)).toBe(true);
    });

    it("matches the permutation oracle on random matrices", () => {
        const random = seeded(314159);
        for (let trial = 0; trial < 30; trial += 1) {
            const rows = 1 + Math.floor(random() * 4);
            const columns = 1 + Math.floor(random() * 5);
            const matrix = Array.from({ length: rows }, () =>
                Array.from({ length: columns }, () => (random() < 0.5 ? 1 : 0)),
            );
            const last = drain({ matrix }).at(-1) as VisualFrame;
            expect(Boolean(last.meta.found), `trial ${trial}`).toBe(oracle(matrix));
            if (last.meta.found) {
                expect(satisfies(matrix, last.meta.order as number[])).toBe(true);
            }
        }
    });

    it("reports failure for a matrix with no consecutive order", () => {
        const matrix = [
            [1, 0, 1],
            [1, 1, 0],
            [0, 1, 1],
        ];
        const last = drain({ matrix }).at(-1) as VisualFrame;
        expect(last.meta.found).toBe(false);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
