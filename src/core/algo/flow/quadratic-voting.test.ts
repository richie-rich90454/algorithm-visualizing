/**
 * quadratic-voting.test.ts - KKT certificate, integer brute-force bound,
 * frame shape, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./quadratic-voting";

interface Task {
    valuations: number[][];
    credits: number;
}

/** Best objective reachable with whole votes under the budget. */
function integerOptimum(row: number[], credits: number): number {
    let best = 0;
    const x = new Array<number>(row.length).fill(0);
    const walk = (j: number, spent: number, value: number): void => {
        if (j === row.length) {
            best = Math.max(best, value);
            return;
        }
        for (let votes = 0; spent + votes * votes <= credits; votes += 1) {
            x[j] = votes;
            walk(j + 1, spent + votes * votes, value + votes * (row[j] as number));
        }
        x[j] = 0;
    };
    walk(0, 0, 0);
    return best;
}

describe("Quadratic Voting", () => {
    const frames = [...mod.run(mod.defaultInput)];
    const last = frames[frames.length - 1];
    const allocation = (last?.meta.allocation as number[][]) ?? [];
    const task = mod.defaultInput as Task;

    it("emits well-formed frames and references every pseudocode line", () => {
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

    it("spends the whole budget for every voter that values something", () => {
        allocation.forEach((row, voter) => {
            const source = task.valuations[voter] ?? [];
            const norm = Math.sqrt(source.reduce((sum, value) => sum + value * value, 0));
            const spent = row.reduce((sum, value) => sum + value * value, 0);
            expect(spent).toBeCloseTo(norm === 0 ? 0 : task.credits, 4);
        });
    });

    it("satisfies the KKT proportionality certificate", () => {
        allocation.forEach((row, voter) => {
            const valuation = task.valuations[voter] ?? [];
            for (let j = 0; j < row.length; j += 1) {
                for (let k = 0; k < row.length; k += 1) {
                    expect((row[j] as number) * (valuation[k] as number)).toBeCloseTo(
                        (row[k] as number) * (valuation[j] as number),
                        5,
                    );
                }
            }
        });
    });

    it("is at least as good as the best whole-vote allocation", () => {
        allocation.forEach((row, voter) => {
            const valuation = task.valuations[voter] ?? [];
            const continuous = row.reduce(
                (sum, value, j) => sum + value * (valuation[j] as number),
                0,
            );
            expect(continuous).toBeGreaterThanOrEqual(integerOptimum(valuation, task.credits) - 1e-6);
        });
    });

    it("reports the winner as the largest column total", () => {
        const totals = Array.from({ length: allocation[0]?.length ?? 0 }, (_, j) =>
            allocation.reduce((sum, row) => sum + (row[j] ?? 0), 0),
        );
        const best = totals.reduce((b, value, j) => (value > (totals[b] as number) ? j : b), 0);
        expect(last?.meta.winner).toBe(["A", "B", "C", "D", "E", "F"][best]);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
