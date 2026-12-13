/**
 * tennis-game-win-probability-dp.test.ts - Forward probability propagation as
 * an independent oracle, plus frame shape, line coverage, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./tennis-game-win-probability-dp";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/**
 * Propagate probability mass forward through the score states instead of
 * solving the table backward. Scores above four are folded back onto the
 * deuce/advantage cycle, and the mass left after `maxSteps` points is far
 * below the comparison tolerance for every probability tested.
 */
function forwardOracle(p: number, maxSteps = 200): number {
    const q = 1 - p;
    const normalize = (a: number, b: number): string => {
        if (a > 3 && b > 3) {
            const shift = Math.min(a, b) - 3;
            return `${a - shift},${b - shift}`;
        }
        return `${Math.min(a, 4)},${Math.min(b, 4)}`;
    };

    let mass = new Map<string, number>([["0,0", 1]]);
    let won = 0;
    for (let step = 0; step < maxSteps && mass.size > 0; step += 1) {
        const next = new Map<string, number>();
        const add = (key: string, value: number): void => {
            next.set(key, (next.get(key) ?? 0) + value);
        };
        for (const [key, probability] of mass) {
            const [a = 0, b = 0] = key.split(",").map(Number);
            if (a >= 4 && a - b >= 2) {
                won += probability;
                continue;
            }
            if (b >= 4 && b - a >= 2) {
                continue;
            }
            // Terminal scores are detected on the raw score, before folding
            // back onto the deuce cycle.
            const push = (nextA: number, nextB: number, weight: number): void => {
                if (nextA >= 4 && nextA - nextB >= 2) won += weight;
                else if (nextB >= 4 && nextB - nextA >= 2) return;
                else add(normalize(nextA, nextB), weight);
            };
            push(a + 1, b, probability * p);
            push(a, b + 1, probability * q);
        }
        mass = next;
    }
    return won;
}

describe("Tennis Game Win Probability", () => {
    it("matches forward probability propagation for several point probabilities", () => {
        for (const p of [0, 0.25, 0.4, 0.5, 0.6, 0.75, 1]) {
            const last = frames({ servePointWinProbability: p }).at(-1);
            expect(Math.abs(Number(last?.meta.answer) - forwardOracle(p))).toBeLessThan(1e-9);
        }
    });

    it("is symmetric when both players win points equally often", () => {
        const last = frames({ servePointWinProbability: 0.5 }).at(-1);
        expect(Number(last?.meta.answer)).toBeCloseTo(0.5, 12);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const all = frames();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
