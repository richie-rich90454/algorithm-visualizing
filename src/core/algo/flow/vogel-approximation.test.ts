/**
 * vogel-approximation.test.ts – Oracle test for Vogel's Approximation Method.
 *
 * The oracle is a brute-force enumeration of every feasible transportation
 * plan for the small default instance. Vogel is a heuristic, so the test
 * checks that its plan is feasible and never beats the true optimum.
 */

import { describe, expect, it } from "vitest";
import vogel from "./vogel-approximation";

type Cost = number[][];

/** Exhaustive minimum transportation cost for tiny integer supplies. */
function bruteForceOptimum(supply: number[], demand: number[], cost: Cost): number {
    const rows = supply.length;
    const cols = demand.length;
    const remS = [...supply];
    const remD = [...demand];
    let best = Infinity;

    const walk = (r: number, c: number, acc: number): void => {
        if (r === rows) {
            if (remD.every((v) => v === 0)) best = Math.min(best, acc);
            return;
        }
        if (c === cols) {
            if ((remS[r] ?? 0) === 0) walk(r + 1, 0, acc);
            return;
        }
        const max = Math.min(remS[r] ?? 0, remD[c] ?? 0);
        for (let amount = 0; amount <= max; amount += 1) {
            remS[r] = (remS[r] ?? 0) - amount;
            remD[c] = (remD[c] ?? 0) - amount;
            walk(r, c + 1, acc + amount * (cost[r]?.[c] ?? 0));
            remS[r] = (remS[r] ?? 0) + amount;
            remD[c] = (remD[c] ?? 0) + amount;
        }
    };

    walk(0, 0, 0);
    return best;
}

function collect(input: unknown) {
    return [...vogel.run(input)];
}

function finalAllocation(frames: ReturnType<typeof collect>): number[][] {
    const last = frames[frames.length - 1];
    const alloc = [
        [0, 0, 0],
        [0, 0, 0],
        [0, 0, 0],
    ];
    for (const entity of last?.entities ?? []) {
        const meta = entity.metadata as { row?: number; col?: number; alloc?: number };
        if (typeof meta.alloc === "number" && (meta.row ?? 0) > 0 && (meta.col ?? 0) > 0) {
            alloc[meta.row! - 1]![meta.col! - 1] = meta.alloc;
        }
    }
    return alloc;
}

describe("Vogel's Approximation Method", () => {
    const input = vogel.defaultInput as { supply: number[]; demand: number[]; cost: Cost };

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(vogel.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        const lines = vogel.pseudocode?.length ?? 0;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(typeof frame.description).toBe("string");
            expect(frame.layout).toBe("grid");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
        });
        // Every pseudocode line is referenced by at least one frame.
        const used = new Set(frames.map((f) => f.codeLineNumber));
        for (let line = 0; line < lines; line += 1) expect(used.has(line)).toBe(true);
    });

    it("produces a feasible plan whose cost matches the reported total", () => {
        const frames = collect(vogel.defaultInput);
        const alloc = finalAllocation(frames);
        const rowSums = alloc.map((row) => row.reduce((a, b) => a + b, 0));
        const colSums = [0, 1, 2].map((c) => alloc.reduce((sum, row) => sum + (row[c] ?? 0), 0));
        expect(rowSums).toEqual(input.supply);
        expect(colSums).toEqual(input.demand);

        const recomputed = alloc.reduce(
            (sum, row, r) => sum + row.reduce((s, v, c) => s + v * (input.cost[r]?.[c] ?? 0), 0),
            0,
        );
        const last = frames[frames.length - 1];
        expect(last?.meta.totalCost).toBe(recomputed);
    });

    it("never beats the brute-force optimum", () => {
        const frames = collect(vogel.defaultInput);
        const last = frames[frames.length - 1];
        const optimum = bruteForceOptimum(input.supply, input.demand, input.cost);
        expect(optimum).toBeLessThan(Infinity);
        expect(last?.meta.totalCost).toBeGreaterThanOrEqual(optimum);
    });

    it("is deterministic and terminates", () => {
        const first = collect(vogel.defaultInput);
        const second = collect(vogel.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeGreaterThan(1);
    });
});
