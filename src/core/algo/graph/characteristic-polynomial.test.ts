/**
 * characteristic-polynomial.test.ts – Checks the characteristic polynomial
 * against the Leibniz determinant expansion on small random graphs.
 */

import { describe, expect, it } from "vitest";
import characteristicPolynomial from "./characteristic-polynomial";

const VALID_STATES = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

function permutations(n: number): number[][] {
    const result: number[][] = [];
    const used = new Array<boolean>(n).fill(false);
    const build = (prefix: number[]): void => {
        if (prefix.length === n) {
            result.push([...prefix]);
            return;
        }
        for (let value = 0; value < n; value += 1) {
            if (used[value]) continue;
            used[value] = true;
            prefix.push(value);
            build(prefix);
            prefix.pop();
            used[value] = false;
        }
    };
    build([]);
    return result;
}

function multiply(a: number[], b: number[]): number[] {
    const result = new Array<number>(a.length + b.length - 1).fill(0);
    for (let i = 0; i < a.length; i += 1) {
        for (let j = 0; j < b.length; j += 1) {
            result[i + j] += a[i] * b[j];
        }
    }
    return result;
}

function inversionParity(permutation: number[]): number {
    let inversions = 0;
    for (let i = 0; i < permutation.length; i += 1) {
        for (let j = i + 1; j < permutation.length; j += 1) {
            if (permutation[i] > permutation[j]) inversions += 1;
        }
    }
    return inversions % 2;
}

/** Leibniz expansion of det(xI − A), coefficients highest degree first. */
function determinantPolynomial(matrix: number[][]): number[] {
    const n = matrix.length;
    let total = new Array<number>(n + 1).fill(0);
    for (const permutation of permutations(n)) {
        let term = [1];
        for (let i = 0; i < n; i += 1) {
            const j = permutation[i];
            // Entry (xI − A)[i][j] is x − A[i][j] on the diagonal and −A[i][j] off it.
            const factor = i === j ? [1, -matrix[i][j]] : [0, -matrix[i][j]];
            term = multiply(term, factor);
        }
        const sign = inversionParity(permutation) === 0 ? 1 : -1;
        for (let i = 0; i < term.length; i += 1) total[i] += sign * term[i];
    }
    return total;
}

function randomGraph(n: number, seed: number): Record<string, string[]> {
    let state = seed;
    const rand = (): number => {
        state = (state * 1103515245 + 12345) & 0x7fffffff;
        return state;
    };
    const labels = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
    const adjacency: Record<string, string[]> = Object.fromEntries(
        labels.map((label) => [label, []]),
    );
    for (let u = 0; u < n; u += 1) {
        for (let v = u + 1; v < n; v += 1) {
            if (rand() % 2 === 0) {
                adjacency[labels[u]].push(labels[v]);
                adjacency[labels[v]].push(labels[u]);
            }
        }
    }
    return adjacency;
}

describe("CharacteristicPolynomial", () => {
    it("emits well-formed graph frames and references every pseudocode line", () => {
        const referenced = new Set<number>();
        let index = 0;
        for (const frame of characteristicPolynomial.run(characteristicPolynomial.defaultInput)) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(
                characteristicPolynomial.pseudocode!.length,
            );
            expect(frame.layout).toBe("graph");
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
                expect(VALID_STATES.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID_STATES.has(edge.state)).toBe(true);
            }
            referenced.add(frame.codeLineNumber as number);
            index += 1;
        }
        expect(index).toBeGreaterThan(0);
        for (let line = 0; line < characteristicPolynomial.pseudocode!.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("matches the Leibniz determinant expansion on random graphs", () => {
        for (let trial = 0; trial < 20; trial += 1) {
            const n = 3 + (trial % 4);
            const graph = randomGraph(n, 131 + trial);
            const labels = Object.keys(graph).sort();
            const index = new Map(labels.map((label, i) => [label, i]));
            const matrix = Array.from({ length: n }, () => new Array<number>(n).fill(0));
            for (const [source, neighbors] of Object.entries(graph)) {
                for (const target of neighbors) {
                    matrix[index.get(source) as number][index.get(target) as number] = 1;
                }
            }
            const expected = determinantPolynomial(matrix);

            const frames = [...characteristicPolynomial.run({ graph })];
            const final = frames[frames.length - 1];
            const actual = final.meta.coefficients as number[];
            expect(actual).toEqual(expected);
        }
    });

    it("is deterministic", () => {
        const first = [...characteristicPolynomial.run(characteristicPolynomial.defaultInput)];
        const second = [...characteristicPolynomial.run(characteristicPolynomial.defaultInput)];
        expect(second).toEqual(first);
    });
});
