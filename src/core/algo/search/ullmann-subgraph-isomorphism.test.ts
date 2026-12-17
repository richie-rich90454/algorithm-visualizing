/**
 * ullmann-subgraph-isomorphism.test.ts – Companion test for Ullmann.
 *
 * Checks frame shape and pseudocode coverage, compares the decision with a
 * brute-force embedding search, validates any reported mapping, and checks
 * termination and determinism.
 */

import { describe, expect, it } from "vitest";
import module from "./ullmann-subgraph-isomorphism";
import type { VisualFrame } from "@/types";

interface UllmannInput {
    pattern: number[][];
    graph: number[][];
    patternLabels: string[];
    graphLabels: string[];
}

function collect(input: unknown): VisualFrame[] {
    return [...module.run(input)];
}

/** Independent oracle: enumerate every injective, label-compatible mapping. */
function bruteForce({ pattern, graph, patternLabels, graphLabels }: UllmannInput): boolean {
    const p = pattern.length;
    const g = graph.length;
    if (p > g) {
        return false;
    }
    const used = new Array<boolean>(g).fill(false);
    const map = new Array<number>(p).fill(-1);

    const valid = (): boolean => {
        for (let a = 0; a < p; a += 1) {
            for (let b = a + 1; b < p; b += 1) {
                if (pattern[a]?.[b] && !graph[map[a] as number]?.[map[b] as number]) {
                    return false;
                }
            }
        }
        return true;
    };

    const recurse = (row: number): boolean => {
        if (row === p) {
            return valid();
        }
        for (let col = 0; col < g; col += 1) {
            if (used[col] || patternLabels[row] !== graphLabels[col]) {
                continue;
            }
            used[col] = true;
            map[row] = col;
            if (recurse(row + 1)) {
                return true;
            }
            used[col] = false;
            map[row] = -1;
        }
        return false;
    };

    return recurse(0);
}

describe("UllmannSubgraphIsomorphism", () => {
    it("emits well-shaped frames covering every pseudocode line", () => {
        const frames = collect(module.defaultInput);
        const lines = module.pseudocode?.length ?? 0;
        const input = module.defaultInput as UllmannInput;
        const expectedCells = input.pattern.length * input.graph.length;
        const seen = new Set<number>();

        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(expectedCells);
            expect(frame.description.length).toBeGreaterThan(9);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
            seen.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(entity.metadata.row).toBeTypeOf("number");
                expect(entity.metadata.col).toBeTypeOf("number");
            }
        });

        expect([...seen].sort((a, b) => a - b)).toEqual(Array.from({ length: lines }, (_, i) => i));
    });

    it("matches the brute-force oracle and reports a valid mapping", () => {
        const cases: UllmannInput[] = [
            module.defaultInput as UllmannInput,
            {
                pattern: [
                    [0, 1, 1],
                    [1, 0, 1],
                    [1, 1, 0],
                ],
                graph: [
                    [0, 1, 0, 0],
                    [1, 0, 1, 0],
                    [0, 1, 0, 1],
                    [0, 0, 1, 0],
                ],
                patternLabels: ["a", "a", "a"],
                graphLabels: ["a", "a", "a", "a"],
            },
            {
                pattern: [
                    [0, 1, 0],
                    [1, 0, 1],
                    [0, 1, 0],
                ],
                graph: [
                    [0, 1, 1],
                    [1, 0, 1],
                    [1, 1, 0],
                ],
                patternLabels: ["x", "x", "y"],
                graphLabels: ["x", "y", "x"],
            },
        ];

        for (const input of cases) {
            const frames = collect(input);
            const last = frames[frames.length - 1] as VisualFrame;
            const expected = bruteForce(input);
            expect(last.meta.found).toBe(expected);

            if (expected) {
                const mapping = String(last.meta.mapping)
                    .split(",")
                    .filter((part) => part.length > 0)
                    .map(Number);
                expect(mapping).toHaveLength(input.pattern.length);
                expect(new Set(mapping).size).toBe(mapping.length);
                mapping.forEach((col, row) => {
                    expect(input.patternLabels[row]).toBe(input.graphLabels[col]);
                });
                for (let a = 0; a < mapping.length; a += 1) {
                    for (let b = a + 1; b < mapping.length; b += 1) {
                        if (input.pattern[a]?.[b]) {
                            expect(input.graph[mapping[a] as number]?.[mapping[b] as number]).toBe(
                                1,
                            );
                        }
                    }
                }
            }
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(module.defaultInput);
        const second = collect(module.defaultInput);
        expect(first.length).toBeLessThan(5000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
