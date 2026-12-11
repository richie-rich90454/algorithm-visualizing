/**
 * pig-dice-optimal-dp.test.ts - Bellman residual, probability properties,
 * seeded Monte Carlo policy check, frame shape, pseudocode coverage,
 * termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, { solvePig } from "./pig-dice-optimal-dp";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return Array.from(mod.run(input));
}

/** Play the extracted policy with a deterministic LCG and count first-player wins. */
function simulate(goal: number, games: number, seed: number): number {
    const { value, holdThreshold } = solvePig(goal);
    let state = seed >>> 0;
    const random = (): number => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 2 ** 32;
    };
    const die = (): number => 1 + Math.floor(random() * 6);
    void value;
    let wins = 0;
    for (let g = 0; g < games; g += 1) {
        const scores = [0, 0];
        let current = 0;
        let turn = 0;
        for (;;) {
            const d = die();
            if (d === 1) {
                turn = 0;
                current = 1 - current;
                continue;
            }
            turn += d;
            if ((scores[current] ?? 0) + turn >= goal) {
                if (current === 0) wins += 1;
                break;
            }
            const i = scores[current] ?? 0;
            const j = scores[1 - current] ?? 0;
            const threshold = holdThreshold[i]?.[j] ?? -1;
            if (threshold >= 0 && turn >= threshold) {
                scores[current] = i + turn;
                if ((scores[current] ?? 0) >= goal) {
                    if (current === 0) wins += 1;
                    break;
                }
                turn = 0;
                current = 1 - current;
            }
        }
    }
    return wins / games;
}

describe("PigOptimalStrategy", () => {
    it("keeps probabilities bounded, absorbing at the goal, and monotone in turn total", () => {
        const { goal, value } = solvePig(8);
        for (let i = 0; i < goal; i += 1) {
            for (let j = 0; j < goal; j += 1) {
                for (let t = 0; t < goal; t += 1) {
                    const v = value[i]?.[j]?.[t] ?? -1;
                    expect(v).toBeGreaterThanOrEqual(0);
                    expect(v).toBeLessThanOrEqual(1);
                    if (i + t >= goal) expect(v).toBeCloseTo(1, 12);
                    if (t + 1 < goal) {
                        expect(value[i]?.[j]?.[t + 1] ?? 0).toBeGreaterThanOrEqual(v - 1e-9);
                    }
                }
            }
        }
    });

    it("satisfies the Bellman optimality equations", () => {
        const { goal, value } = solvePig(8);
        const get = (i: number, j: number, t: number): number =>
            i + t >= goal ? 1 : (value[i]?.[j]?.[t] ?? 0);
        for (let i = 0; i < goal; i += 1) {
            for (let j = 0; j < goal; j += 1) {
                for (let t = 0; t < goal; t += 1) {
                    const hold = i + t >= goal ? 1 : 1 - get(j, i + t, 0);
                    let roll = (1 / 6) * (1 - get(j, i, 0));
                    for (let r = 2; r <= 6; r += 1) roll += (1 / 6) * get(i, j, t + r);
                    expect(Math.abs((value[i]?.[j]?.[t] ?? 0) - Math.max(hold, roll))).toBeLessThan(1e-9);
                }
            }
        }
    });

    it("gives the first player an edge", () => {
        for (const goal of [5, 10, 20]) {
            expect(solvePig(goal).value[0]?.[0]?.[0] ?? 0).toBeGreaterThan(0.5);
        }
    });

    it("agrees with a seeded Monte Carlo simulation of its own policy", () => {
        const goal = 10;
        const expected = solvePig(goal).value[0]?.[0]?.[0] ?? 0;
        const observed = simulate(goal, 40000, 12345);
        expect(Math.abs(observed - expected)).toBeLessThan(0.02);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const all = frames();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBe(20 * 20);
            expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber ?? 0);
        });
        expect(used.size).toBe(lines.length);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeLessThan(5000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
