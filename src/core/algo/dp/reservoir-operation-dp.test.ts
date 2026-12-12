/**
 * reservoir-operation-dp.test.ts - Reservoir Operation.
 *
 * The oracle enumerates every feasible release sequence for the small
 * instances used here and keeps the largest revenue, independently of the DP.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./reservoir-operation-dp";

interface ReservoirInput {
    capacity: number;
    initial: number;
    inflow: number[];
    price: number[];
    demand: number;
}

/** Exhaustive release enumeration. */
function oracle(input: ReservoirInput): number {
    const { capacity, initial, inflow, price, demand } = input;
    let best = Number.NEGATIVE_INFINITY;
    const walk = (month: number, storage: number, total: number): void => {
        if (month === inflow.length) {
            best = Math.max(best, total);
            return;
        }
        const available = storage + (inflow[month] ?? 0);
        const maxRelease = Math.min(available, capacity);
        for (let release = 0; release <= maxRelease; release += 1) {
            const next = Math.min(capacity, available - release);
            walk(month + 1, next, total + (price[month] ?? 0) * Math.min(release, demand));
        }
    };
    walk(0, initial, 0);
    return best;
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shape(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThanOrEqual(2);
    fs.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber ?? pc.length).toBeLessThan(pc.length);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.meta).toBeDefined();
    });
    const used = new Set(fs.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < pc.length; line += 1) expect(used.has(line)).toBe(true);
}

const DEFAULT_INPUT = mod.defaultInput as ReservoirInput;

const CASES: ReservoirInput[] = [
    DEFAULT_INPUT,
    { capacity: 4, initial: 0, inflow: [1, 2, 1], price: [5, 1, 3], demand: 1 },
    { capacity: 3, initial: 3, inflow: [0, 2, 2, 0, 1], price: [2, 2, 4, 1, 3], demand: 2 },
];

describe("ReservoirOperationDP", () => {
    it("matches the exhaustive release oracle", () => {
        for (const input of CASES) {
            const fs = frames(input);
            shape(fs);
            expect(fs[fs.length - 1]?.meta["answer"]).toBe(oracle(input));
        }
    });

    it("reconstructs releases that respect storage bounds and attain the optimum", () => {
        const input = CASES[2]!;
        const fs = frames(input);
        const final = fs[fs.length - 1]!;
        const releases = final.meta["releases"] as number[];
        let storage = input.initial;
        let total = 0;
        releases.forEach((release, month) => {
            const available = storage + (input.inflow[month] ?? 0);
            expect(release).toBeGreaterThanOrEqual(0);
            expect(release).toBeLessThanOrEqual(Math.min(available, input.capacity));
            total += (input.price[month] ?? 0) * Math.min(release, input.demand);
            storage = Math.min(input.capacity, available - release);
            expect(storage).toBeGreaterThanOrEqual(0);
            expect(storage).toBeLessThanOrEqual(input.capacity);
        });
        expect(total).toBe(final.meta["answer"]);
    });

    it("is deterministic and terminates", () => {
        expect(frames(mod.defaultInput)).toEqual(frames(mod.defaultInput));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
