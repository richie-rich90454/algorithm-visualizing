/**
 * hungarian.test.ts – Minimum viable test plus an exhaustive assignment oracle.
 */

import { describe, expect, it } from "vitest";
import hungarian from "./hungarian";

/** Independent oracle: best cost over all n! permutations. */
function bruteCost(costs: number[][]): number {
    const n = costs.length;
    const perm = Array.from({ length: n }, (_, i) => i);
    let best = Infinity;
    const recurse = (from: number): void => {
        if (from === n) {
            best = Math.min(
                best,
                perm.reduce((sum, col, row) => sum + (costs[row]?.[col] ?? 0), 0),
            );
            return;
        }
        for (let k = from; k < n; k += 1) {
            [perm[from], perm[k]] = [perm[k]!, perm[from]!];
            recurse(from + 1);
            [perm[from], perm[k]] = [perm[k]!, perm[from]!];
        }
    };
    recurse(0);
    return best;
}

describe("Hungarian", () => {
    it("yields at least one frame", () => {
        const generator = hungarian.run(hungarian.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = hungarian.run(hungarian.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("reports the optimal cost and a valid one-per-row/column assignment", () => {
        const cases: number[][][] = [
            [
                [8, 4, 7],
                [5, 2, 3],
                [9, 4, 8],
            ],
            [
                [1, 2, 3, 4],
                [4, 3, 2, 1],
                [2, 2, 2, 2],
                [5, 1, 5, 1],
            ],
            [
                [0, 9, 1],
                [9, 0, 9],
                [1, 9, 0],
            ],
        ];
        let seed = 7;
        const rand = (): number => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return seed / 0x100000000;
        };
        for (let trial = 0; trial < 8; trial += 1) {
            const n = 1 + (trial % 5);
            cases.push(
                Array.from({ length: n }, () =>
                    Array.from({ length: n }, () => Math.floor(rand() * 12)),
                ),
            );
        }
        for (const costs of cases) {
            const frames = [...hungarian.run({ costs })];
            const last = frames[frames.length - 1]!;
            expect(last.meta["totalCost"]).toBe(bruteCost(costs));
            const assigned = last.entities.filter((entity) => entity.state === "sorted");
            expect(assigned.length).toBe(costs.length);
            const rows = new Set(assigned.map((entity) => entity.metadata["row"]));
            const cols = new Set(assigned.map((entity) => entity.metadata["col"]));
            expect(rows.size).toBe(costs.length);
            expect(cols.size).toBe(costs.length);
        }
    });
});
