/**
 * water-filling-power-allocation.test.ts - Independent bisection oracle for the
 * water level, KKT checks, allocation monotonicity, sort invariants, frame
 * shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./water-filling-power-allocation";
import type { VisualFrame } from "@/types";

interface Input {
    noise: number[];
    power: number;
}

function framesOf(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Solve sum max(0, mu - N) = P by bisection, independent of the sweep. */
function oracle({ noise, power }: Input): { mu: number; powers: number[]; capacity: number } {
    let low = Math.min(...noise);
    let high = Math.max(...noise) + power + 1;
    for (let iteration = 0; iteration < 200; iteration += 1) {
        const mid = (low + high) / 2;
        const used = noise.reduce((sum, value) => sum + Math.max(0, mid - value), 0);
        if (used < power) low = mid;
        else high = mid;
    }
    const mu = (low + high) / 2;
    const powers = noise.map((value) => Math.max(0, mu - value));
    const capacity = powers.reduce((sum, p, index) => (p > 0 ? sum + Math.log2(1 + p / (noise[index] as number)) : sum), 0);
    return { mu, powers, capacity };
}

describe("Water-Filling Power Allocation", () => {
    const input = mod.defaultInput as Input;

    it("matches the bisection oracle for the water level, powers, and capacity", () => {
        const expected = oracle(input);
        const last = framesOf(input).at(-1)!;
        expect(Number(last.meta["waterLevel"])).toBeCloseTo(expected.mu, 4);
        (last.meta["powers"] as number[]).forEach((p, index) => {
            expect(p).toBeCloseTo(expected.powers[index] as number, 4);
            expect(p).toBeGreaterThanOrEqual(0);
        });
        expect(Number(last.meta["capacity"])).toBeCloseTo(expected.capacity, 4);
    });

    it("satisfies the KKT conditions and spends the whole budget", () => {
        const last = framesOf(input).at(-1)!;
        const mu = Number(last.meta["waterLevel"]);
        const powers = last.meta["powers"] as number[];
        expect(powers.reduce((sum, p) => sum + p, 0)).toBeCloseTo(input.power, 6);
        powers.forEach((p, index) => {
            const noise = input.noise[index] as number;
            if (p > 1e-9) expect(noise + p).toBeCloseTo(mu, 6);
            else expect(mu).toBeLessThanOrEqual(noise + 1e-9);
        });
    });

    it("never decreases a channel's power when the budget grows", () => {
        const small = framesOf({ ...input, power: 1 }).at(-1)!.meta["powers"] as number[];
        const large = framesOf({ ...input, power: 6 }).at(-1)!.meta["powers"] as number[];
        small.forEach((p, index) => expect(large[index] as number).toBeGreaterThanOrEqual(p - 1e-9));
    });

    it("sorts the noise ascending without losing a channel", () => {
        const last = framesOf(input).at(-1)!;
        const sorted = last.meta["sortedNoise"] as number[];
        expect([...sorted].sort((a, b) => a - b)).toEqual([...input.noise].sort((a, b) => a - b));
        for (let i = 1; i < sorted.length; i += 1) expect(sorted[i]!).toBeGreaterThanOrEqual(sorted[i - 1]!);
        expect(new Set(last.meta["order"] as number[]).size).toBe(input.noise.length);
    });

    it("gives a single channel the whole budget", () => {
        const last = framesOf({ noise: [2], power: 5 }).at(-1)!;
        expect(Number(last.meta["waterLevel"])).toBeCloseTo(7, 6);
        expect((last.meta["powers"] as number[])[0]).toBeCloseTo(5, 6);
        expect(Number(last.meta["capacity"])).toBeCloseTo(Math.log2(1 + 5 / 2), 5);
    });

    it("handles zero power", () => {
        const last = framesOf({ noise: [1, 3], power: 0 }).at(-1)!;
        expect((last.meta["powers"] as number[]).every((p) => p === 0)).toBe(true);
        expect(Number(last.meta["capacity"])).toBe(0);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = framesOf(input);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities.length).toBe(input.noise.length);
            expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber as number);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode?.map((_, i) => i));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(framesOf())).toBe(JSON.stringify(framesOf()));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(framesOf().length);
        expect(generator.next().done).toBe(true);
    });
});
