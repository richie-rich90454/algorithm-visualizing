/**
 * parrondos-paradox.test.ts - Exact stationary drifts, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./parrondos-paradox";
import type { VisualFrame } from "@/types";

interface Input {
    rounds: number;
    epsilon: number;
    block: number;
    seed: number;
}

/** Stationary distribution of a finite irreducible chain by power iteration. */
function stationary(P: number[][]): number[] {
    let pi = [1 / 3, 1 / 3, 1 / 3];
    for (let it = 0; it < 20000; it += 1) {
        const next = [0, 0, 0];
        for (let i = 0; i < 3; i += 1) {
            for (let j = 0; j < 3; j += 1) {
                next[j] = (next[j] ?? 0) + (pi[i] ?? 0) * (P[i]?.[j] ?? 0);
            }
        }
        pi = next;
    }
    return pi;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(3);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Parrondo's Paradox", () => {
    it("matches the exact stationary drift of each strategy", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!.meta;
        const pA = Number(final["pA"]);
        const p1 = Number(final["p1"]);
        const p2 = Number(final["p2"]);

        const PB = Array.from({ length: 3 }, () => [0, 0, 0]);
        for (let s = 0; s < 3; s += 1) {
            const p = s === 0 ? p1 : p2;
            PB[s]![(s + 1) % 3] = p;
            PB[s]![(s + 2) % 3] = 1 - p;
        }
        const piB = stationary(PB);
        const driftB = piB[0]! * (2 * p1 - 1) + (piB[1]! + piB[2]!) * (2 * p2 - 1);

        const PMix = Array.from({ length: 3 }, () => [0, 0, 0]);
        for (let s = 0; s < 3; s += 1) {
            PMix[s]![(s + 1) % 3] = (PMix[s]![(s + 1) % 3] ?? 0) + 0.5 * pA;
            PMix[s]![(s + 2) % 3] = (PMix[s]![(s + 2) % 3] ?? 0) + 0.5 * (1 - pA);
            const p = s === 0 ? p1 : p2;
            PMix[s]![(s + 1) % 3] = (PMix[s]![(s + 1) % 3] ?? 0) + 0.5 * p;
            PMix[s]![(s + 2) % 3] = (PMix[s]![(s + 2) % 3] ?? 0) + 0.5 * (1 - p);
        }
        const piMix = stationary(PMix);
        const driftAB = piMix.reduce((sum, mass, s) => {
            const p = s === 0 ? p1 : p2;
            return sum + mass * (0.5 * (2 * pA - 1) + 0.5 * (2 * p - 1));
        }, 0);

        expect(Number(final["driftA"])).toBeCloseTo(2 * pA - 1, 2);
        expect(Number(final["driftB"])).toBeCloseTo(driftB, 2);
        expect(Number(final["driftAB"])).toBeCloseTo(driftAB, 2);
        expect(Number(final["driftA"])).toBeLessThan(0);
        expect(Number(final["driftB"])).toBeLessThan(0);
        expect(Number(final["driftAB"])).toBeGreaterThan(0);
    });

    it("keeps capital consistent with the reported drift", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]!.meta;
        expect(Number(final["capitalA"]) / input.rounds).toBeCloseTo(Number(final["driftA"]), 12);
        expect(Number(final["capitalB"]) / input.rounds).toBeCloseTo(Number(final["driftB"]), 12);
        expect(Number(final["capitalAB"]) / input.rounds).toBeCloseTo(Number(final["driftAB"]), 12);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});
