/**
 * two-city-scheduling.test.ts – Companion test for Two City Scheduling.
 *
 * The oracle tries every subset of exactly half the workers for city A and
 * keeps the cheapest total. The module's sorted split must match.
 */

import { describe, expect, it } from "vitest";
import mod from "./two-city-scheduling";

function bruteForce(costs: number[][]): number {
    const people = costs.slice(0, costs.length - (costs.length % 2));
    const half = people.length / 2;
    let best = Number.POSITIVE_INFINITY;
    for (let mask = 0; mask < 1 << people.length; mask += 1) {
        let bits = 0;
        for (let index = 0; index < people.length; index += 1) {
            if (mask & (1 << index)) bits += 1;
        }
        if (bits !== half) continue;
        let total = 0;
        for (let index = 0; index < people.length; index += 1) {
            const pair = people[index] as number[];
            total += mask & (1 << index) ? (pair[0] as number) : (pair[1] as number);
        }
        best = Math.min(best, total);
    }
    return half === 0 ? 0 : best;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

describe("Two City Scheduling", () => {
    const CASES: number[][][] = [
        [
            [10, 20],
            [30, 200],
            [400, 50],
            [30, 20],
        ],
        [],
        [[5, 9]],
        [
            [1, 2],
            [3, 4],
        ],
        [
            [259, 770],
            [448, 54],
            [926, 667],
            [184, 139],
            [840, 118],
            [577, 469],
        ],
        [
            [0, 0],
            [0, 0],
            [0, 0],
            [0, 0],
        ],
        [
            [5, 1],
            [5, 1],
            [5, 1],
            [5, 1],
        ],
    ];

    it("agrees with the exhaustive subset oracle", () => {
        for (const costs of CASES) {
            const frames = collect({ costs });
            const last = frames[frames.length - 1];
            expect(last?.meta.total, JSON.stringify(costs)).toBe(bruteForce(costs));
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);

        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.edges).toHaveLength(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.id).toMatch(/^worker-\d+$/);
                expect(entity.type).toBe("bar");
            }
        });

        expect([...used].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("terminates on empty and single-worker inputs", () => {
        const inputs: unknown[] = [{ costs: [] }, { costs: [[1, 2]] }, {}];
        for (const input of inputs) {
            let frames = 0;
            for (const frame of mod.run(input)) {
                expect(Array.isArray(frame.entities)).toBe(true);
                frames += 1;
                if (frames > 5000) throw new Error("generator did not terminate");
            }
            expect(frames).toBeGreaterThan(0);
        }
    });

    it("is deterministic", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
