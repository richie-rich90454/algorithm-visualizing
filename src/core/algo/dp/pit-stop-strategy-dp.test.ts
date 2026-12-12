/**
 * pit-stop-strategy-dp.test.ts - Pit-Stop Strategy.
 *
 * The oracle enumerates every stint composition and compound assignment and
 * keeps the fastest total, independently of the DP.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./pit-stop-strategy-dp";

interface Compound {
    name: string;
    base: number;
    degradation: number;
}

interface PitInput {
    laps: number;
    pitLoss: number;
    compounds: Compound[];
}

function stintTime(p: number, l: number, compound: Compound): number {
    const length = l - p;
    return length * compound.base + (compound.degradation * (length - 1) * length) / 2;
}

/** Exhaustive enumeration of stint partitions and compounds. */
function oracle(input: PitInput): number {
    let best = Number.POSITIVE_INFINITY;
    const walk = (lap: number, first: boolean, total: number): void => {
        if (lap === input.laps) {
            best = Math.min(best, total);
            return;
        }
        for (let length = 1; lap + length <= input.laps; length += 1) {
            for (const compound of input.compounds) {
                walk(
                    lap + length,
                    false,
                    total + stintTime(lap, lap + length, compound) + (first ? 0 : input.pitLoss),
                );
            }
        }
    };
    walk(0, true, 0);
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

const DEFAULT_INPUT = mod.defaultInput as PitInput;

const CASES: PitInput[] = [
    DEFAULT_INPUT,
    {
        laps: 6,
        pitLoss: 1,
        compounds: [
            { name: "Fast", base: 1, degradation: 0.5 },
            { name: "Slow", base: 1.4, degradation: 0.05 },
        ],
    },
    {
        laps: 7,
        pitLoss: 3,
        compounds: [
            { name: "A", base: 1.2, degradation: 0.2 },
            { name: "B", base: 1.1, degradation: 0.1 },
            { name: "C", base: 1.3, degradation: 0.02 },
        ],
    },
];

describe("PitStopStrategyDP", () => {
    it("matches the exhaustive stint oracle", () => {
        for (const input of CASES) {
            const fs = frames(input);
            shape(fs);
            expect(Number(fs[fs.length - 1]?.meta["answer"])).toBeCloseTo(oracle(input), 9);
        }
    });

    it("reconstructs a plan that sums to the optimum", () => {
        const input = CASES[2]!;
        const fs = frames(input);
        const final = fs[fs.length - 1]!;
        const planLaps = final.meta["planLaps"] as number[];
        const planCompounds = final.meta["planCompounds"] as number[];
        expect(planLaps.reduce((sum, length) => sum + length, 0)).toBe(input.laps);
        let start = 0;
        let total = 0;
        planLaps.forEach((length, index) => {
            const compound = input.compounds[planCompounds[index] ?? 0]!;
            total += stintTime(start, start + length, compound) + (index > 0 ? input.pitLoss : 0);
            start += length;
        });
        expect(total).toBeCloseTo(Number(final.meta["answer"]), 9);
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
