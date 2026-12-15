/**
 * modi-transportation.test.ts – Oracle test for the MODI method.
 *
 * The oracle is an exhaustive enumeration of every feasible transportation
 * plan for the small default instance; MODI must match its optimum exactly.
 */

import { describe, expect, it } from "vitest";
import modi from "./modi-transportation";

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
    return [...modi.run(input)];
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

describe("MODI (u–v) Method", () => {
    const input = modi.defaultInput as { supply: number[]; demand: number[]; cost: Cost };

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(modi.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        const lines = modi.pseudocode?.length ?? 0;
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
        const used = new Set(frames.map((f) => f.codeLineNumber));
        for (let line = 0; line < lines; line += 1) expect(used.has(line)).toBe(true);
    });

    it("keeps the plan feasible while pivoting", () => {
        const frames = collect(modi.defaultInput);
        const alloc = finalAllocation(frames);
        const rowSums = alloc.map((row) => row.reduce((a, b) => a + b, 0));
        const colSums = [0, 1, 2].map((c) => alloc.reduce((sum, row) => sum + (row[c] ?? 0), 0));
        expect(rowSums).toEqual(input.supply);
        expect(colSums).toEqual(input.demand);
        for (const row of alloc) for (const value of row) expect(value).toBeGreaterThanOrEqual(0);

        // Cost never increases from one reported frame to the next.
        let previous = Infinity;
        for (const frame of frames) {
            const value = Number(frame.meta.cost);
            expect(value).toBeLessThanOrEqual(previous);
            previous = value;
        }
    });

    it("reaches the brute-force optimum", () => {
        const frames = collect(modi.defaultInput);
        const last = frames[frames.length - 1];
        const optimum = bruteForceOptimum(input.supply, input.demand, input.cost);
        expect(optimum).toBeLessThan(Infinity);
        expect(last?.meta.cost).toBe(optimum);
    });

    it("is deterministic and terminates", () => {
        const first = collect(modi.defaultInput);
        const second = collect(modi.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeGreaterThan(1);
    });
});
