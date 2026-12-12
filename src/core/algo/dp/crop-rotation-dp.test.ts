/**
 * crop-rotation-dp.test.ts - Crop Rotation.
 *
 * The oracle enumerates every crop sequence and scores it with the same
 * agronomic rule stated in the module, independently of the DP.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./crop-rotation-dp";

interface Crop {
    name: string;
    profit: number;
    nitrogenDelta: number;
    nitrogenBonus: number;
}

interface CropInput {
    crops: Crop[];
    seasons: number;
    maxNitrogen: number;
    initialNitrogen: number;
}

/** Score one full rotation with the stated profit rule. */
function score(input: CropInput, sequence: number[]): number {
    let previous = -1;
    let nitrogen = input.initialNitrogen;
    let total = 0;
    for (const c of sequence) {
        const crop = input.crops[c]!;
        const rotation = previous < 0 ? 0 : previous === c ? -2 : 1;
        total += crop.profit + rotation + crop.nitrogenBonus * nitrogen;
        nitrogen = Math.max(0, Math.min(input.maxNitrogen, nitrogen + crop.nitrogenDelta));
        previous = c;
    }
    return total;
}

/** Exhaustive sequence enumeration. */
function oracle(input: CropInput): number {
    let best = Number.NEGATIVE_INFINITY;
    const sequence: number[] = [];
    const walk = (season: number): void => {
        if (season === input.seasons) {
            best = Math.max(best, score(input, sequence));
            return;
        }
        for (let c = 0; c < input.crops.length; c += 1) {
            sequence.push(c);
            walk(season + 1);
            sequence.pop();
        }
    };
    walk(0);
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

const DEFAULT_INPUT = mod.defaultInput as CropInput;

const CASES: CropInput[] = [
    DEFAULT_INPUT,
    {
        crops: [
            { name: "Corn", profit: 5, nitrogenDelta: -1, nitrogenBonus: 1 },
            { name: "Soy", profit: 2, nitrogenDelta: 1, nitrogenBonus: 0 },
        ],
        seasons: 4,
        maxNitrogen: 1,
        initialNitrogen: 0,
    },
    {
        crops: [
            { name: "A", profit: 3, nitrogenDelta: 0, nitrogenBonus: 0 },
            { name: "B", profit: 1, nitrogenDelta: 1, nitrogenBonus: 1 },
            { name: "C", profit: 2, nitrogenDelta: -1, nitrogenBonus: 0 },
            { name: "D", profit: 4, nitrogenDelta: 0, nitrogenBonus: 1 },
        ],
        seasons: 4,
        maxNitrogen: 2,
        initialNitrogen: 1,
    },
];

describe("CropRotationDP", () => {
    it("matches the exhaustive rotation oracle", () => {
        for (const input of CASES) {
            const fs = frames(input);
            shape(fs);
            expect(fs[fs.length - 1]?.meta["answer"]).toBe(oracle(input));
        }
    });

    it("reports a rotation whose score equals the optimum", () => {
        const input = CASES[1]!;
        const fs = frames(input);
        const final = fs[fs.length - 1]!;
        const names = final.meta["rotation"] as string[];
        const sequence = names.map((name) => input.crops.findIndex((crop) => crop.name === name));
        expect(sequence.every((index) => index >= 0)).toBe(true);
        expect(score(input, sequence)).toBe(final.meta["answer"]);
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
