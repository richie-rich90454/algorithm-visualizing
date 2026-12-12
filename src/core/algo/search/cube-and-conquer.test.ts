/**
 * cube-and-conquer.test.ts – Brute-force assignment oracle, model validation,
 * frame shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import cubeAndConquer from "./cube-and-conquer";
import type { VisualFrame } from "@/types";

interface Cnf {
    variables: number;
    clauses: number[][];
}

/** Exhaustive search over every full assignment. */
function bruteForce(cnf: Cnf): number[] | null {
    for (let mask = 0; mask < 1 << cnf.variables; mask += 1) {
        const assignment = Array.from({ length: cnf.variables }, (_, index) => (mask >> index) & 1);
        const satisfied = cnf.clauses.every((clause) =>
            clause.some((literal) => {
                const value = assignment[Math.abs(literal) - 1];
                return literal > 0 ? value === 1 : value === 0;
            }),
        );
        if (satisfied) {
            return assignment;
        }
    }
    return null;
}

function satisfies(cnf: Cnf, model: number[]): boolean {
    return cnf.clauses.every((clause) =>
        clause.some((literal) => {
            const value = model[Math.abs(literal) - 1];
            return literal > 0 ? value === 1 : value === 0;
        }),
    );
}

function checkFrames(frames: VisualFrame[], cnf: Cnf): void {
    const code = cubeAndConquer.pseudocode ?? [];
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(5);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        expect(frame.meta["variables"]).toBe(cnf.variables);
        expect(frame.entities.length).toBe(Number(frame.meta["cubes"]) * cnf.variables);
        for (const entity of frame.entities) {
            expect(entity.type).toBe("cell");
            expect(entity.metadata["col"]).toBeGreaterThanOrEqual(0);
            expect(entity.metadata["col"]).toBeLessThan(cnf.variables);
        }
    });
}

describe("Cube-and-Conquer SAT Search", () => {
    const satisfiable: Cnf = {
        variables: 4,
        clauses: [
            [1, 2],
            [-1, 3],
            [2, -3],
            [-2, -4],
            [3, 4],
            [1, -4],
        ],
    };
    const unsatisfiable: Cnf = {
        variables: 3,
        clauses: [
            [1, 2, 3],
            [1, 2, -3],
            [1, -2, 3],
            [1, -2, -3],
            [-1, 2, 3],
            [-1, 2, -3],
            [-1, -2, 3],
            [-1, -2, -3],
        ],
    };

    it("matches the brute-force oracle and returns a valid model", () => {
        for (const cnf of [satisfiable, unsatisfiable]) {
            const frames = [...cubeAndConquer.run(cnf)];
            checkFrames(frames, cnf);
            const final = frames[frames.length - 1] as VisualFrame;
            const expected = bruteForce(cnf);
            expect(Boolean(final.meta["sat"])).toBe(expected !== null);
            if (expected !== null) {
                const model = final.meta["model"] as number[];
                expect(model.length).toBe(cnf.variables);
                expect(satisfies(cnf, model)).toBe(true);
            }
        }
    });

    it("keeps the partition complete: every full assignment extends some leaf", () => {
        const frames = [...cubeAndConquer.run(satisfiable)];
        const splitFrame = frames
            .filter((frame) => frame.codeLineNumber === 3)
            .at(-1) as VisualFrame;
        const rows = Number(splitFrame.meta["cubes"]);
        const leaves: number[][] = [];
        for (let row = 0; row < rows; row += 1) {
            const assignment = new Array(satisfiable.variables).fill(-1) as number[];
            for (const entity of splitFrame.entities) {
                if (entity.metadata["row"] === row) {
                    assignment[Number(entity.metadata["col"])] = Number(entity.metadata["value"]);
                }
            }
            leaves.push(assignment);
        }
        for (let mask = 0; mask < 1 << satisfiable.variables; mask += 1) {
            const full = Array.from(
                { length: satisfiable.variables },
                (_, index) => (mask >> index) & 1,
            );
            const matches = leaves.filter((leaf) =>
                leaf.every((value, index) => value === -1 || value === full[index]),
            );
            expect(matches.length).toBe(1);
        }
    });

    it("references every pseudocode line at least once", () => {
        const frames = [...cubeAndConquer.run(cubeAndConquer.defaultInput)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (cubeAndConquer.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...cubeAndConquer.run(satisfiable)];
        const second = [...cubeAndConquer.run(satisfiable)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = cubeAndConquer.run(cubeAndConquer.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
