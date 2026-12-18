/**
 * ghz-game.test.ts - Analytic parity oracle, classical bound, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./ghz-game";
import type { VisualFrame } from "@/types";

const SETTINGS: Array<[number, number, number]> = [
    [0, 0, 0],
    [0, 1, 1],
    [1, 0, 1],
    [1, 1, 0],
];

function parity(value: number): number {
    let bits = value;
    let count = 0;
    while (bits > 0) {
        count ^= bits & 1;
        bits >>= 1;
    }
    return count;
}

/** Best classical win rate over all deterministic strategies. */
function classicalBound(): number {
    const functions: Array<(bit: number) => number> = [
        () => 0,
        () => 1,
        (bit) => bit,
        (bit) => 1 - bit,
    ];
    let best = 0;
    for (const fa of functions) {
        for (const fb of functions) {
            for (const fc of functions) {
                let wins = 0;
                for (const [x, y, z] of SETTINGS) {
                    if ((fa(x) ^ fb(y) ^ fc(z)) === (x | y | z)) wins += 1;
                }
                best = Math.max(best, wins / SETTINGS.length);
            }
        }
    }
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBe(14);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(8);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("GhzGame", () => {
    it("wins every round with the GHZ strategy", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        for (const frame of frames.filter((f) => f.meta["stage"] === "test")) {
            const setting = frame.meta["setting"] as [number, number, number];
            const k = setting[0] + setting[1] + setting[2];
            const expectedParity = (k >> 1) & 1;
            const distribution = frame.meta["distribution"] as number[];
            expect(distribution.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 9);
            distribution.forEach((probability, index) => {
                if (probability > 1e-9) expect(parity(index)).toBe(expectedParity);
            });
            expect(frame.meta["winProbability"]).toBeCloseTo(1, 9);
            expect(frame.meta["requiredParity"]).toBe(setting[0] | setting[1] | setting[2]);
        }
    });

    it("beats the best classical strategy", () => {
        expect(classicalBound()).toBeCloseTo(0.75, 12);
        const final = [...mod.run(mod.defaultInput)].pop()!;
        expect(final.meta["averageWinProbability"]).toBeCloseTo(1, 9);
        expect(Number(final.meta["averageWinProbability"])).toBeGreaterThan(classicalBound());
    });

    it("is deterministic and covers every pseudocode line", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second).toEqual(first);
        const covered = new Set(first.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(covered.has(line)).toBe(true);
        }
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(14);
        expect(generator.next().done).toBe(true);
    });
});
