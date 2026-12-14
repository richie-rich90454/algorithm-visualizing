/**
 * trellis-coded-modulation.test.ts - Exhaustive maximum-likelihood oracle,
 * set-partition distance growth, noiseless recovery, frame shape, coverage,
 * determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./trellis-coded-modulation";
import type { VisualFrame } from "@/types";

interface Input {
    bits: number[];
    noise: number;
    seed: number;
}

const input = mod.defaultInput as Input;

function framesOf(value: unknown = input): VisualFrame[] {
    return [...mod.run(value)];
}

function finalMeta(value: unknown = input): Record<string, unknown> {
    return framesOf(value).at(-1)!.meta as Record<string, unknown>;
}

/** Independent encoder written from the stated bit rule. */
function reference(state: number, b0: number, b1: number): { next: number; index: number } {
    const s0 = state % 2;
    const s1 = Math.floor(state / 2) % 2;
    const c0 = (b0 + s1) % 2;
    const c1 = (b0 + s0 + s1) % 2;
    return { next: 2 * s0 + b0, index: 4 * b1 + 2 * c1 + c0 };
}

const point = (index: number): [number, number] => [
    Math.cos((index * Math.PI) / 4),
    Math.sin((index * Math.PI) / 4),
];

function pathMetric(bits: number[], received: number[][]): number {
    let state = 0;
    let total = 0;
    for (let t = 0; t < bits.length / 2; t += 1) {
        const { next, index } = reference(state, bits[2 * t] as number, bits[2 * t + 1] as number);
        const [px, py] = point(index);
        const observation = received[t] as number[];
        total += ((observation[0] as number) - px) ** 2 + ((observation[1] as number) - py) ** 2;
        state = next;
    }
    return total;
}

describe("Trellis-coded modulation", () => {
    it("matches an exhaustive maximum-likelihood search", () => {
        const meta = finalMeta();
        const received = meta["received"] as number[][];
        const steps = received.length;
        let best = Number.POSITIVE_INFINITY;
        for (let mask = 0; mask < 2 ** (2 * steps); mask += 1) {
            const bits = Array.from({ length: 2 * steps }, (_, j) => (mask >> j) & 1);
            best = Math.min(best, pathMetric(bits, received));
        }
        expect(meta["finalMetric"] as number).toBeCloseTo(best, 8);
        const decoded = meta["decoded"] as number[];
        expect(pathMetric(decoded, received)).toBeCloseTo(best, 8);
    });

    it("transmits the set-partition points of the input bits", () => {
        const meta = finalMeta();
        const symbols = meta["symbols"] as number[][];
        let state = 0;
        for (let t = 0; t < symbols.length; t += 1) {
            const b0 = input.bits[2 * t] as number;
            const b1 = input.bits[2 * t + 1] as number;
            const { next, index } = reference(state, b0, b1);
            const [px, py] = point(index);
            expect(symbols[t]?.[0]).toBeCloseTo(px, 9);
            expect(symbols[t]?.[1]).toBeCloseTo(py, 9);
            state = next;
        }
    });

    it("grows the minimum distance at every set-partition level", () => {
        const levelDistance = (predicate: (index: number) => boolean): number => {
            const members = [0, 1, 2, 3, 4, 5, 6, 7].filter(predicate);
            let smallest = Number.POSITIVE_INFINITY;
            for (let a = 0; a < members.length; a += 1) {
                for (let b = a + 1; b < members.length; b += 1) {
                    const [ax, ay] = point(members[a] as number);
                    const [bx, by] = point(members[b] as number);
                    smallest = Math.min(smallest, (ax - bx) ** 2 + (ay - by) ** 2);
                }
            }
            return smallest;
        };
        const all = levelDistance(() => true);
        const parity = levelDistance((index) => index % 2 === 0);
        const pair = levelDistance((index) => index % 4 === 0);
        expect(all).toBeCloseTo(2 - Math.SQRT2, 12);
        expect(parity).toBeGreaterThan(all);
        expect(pair).toBeGreaterThan(parity);
        expect(pair).toBeCloseTo(4, 12);
    });

    it("recovers the input exactly when the channel is noiseless", () => {
        const meta = finalMeta({ ...input, noise: 0 });
        expect(meta["matchesInput"]).toBe(true);
        expect(meta["decoded"]).toEqual(input.bits);
    });

    it("emits well-formed grid frames covering every pseudocode line", () => {
        const frames = framesOf();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        for (const [index, frame] of frames.entries()) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            const history = frame.meta["metricHistory"] as number[][];
            expect(frame.entities.length).toBe(4 * history.length);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
        }
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(framesOf())).toBe(JSON.stringify(framesOf()));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
