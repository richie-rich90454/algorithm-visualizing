/**
 * transportation-problem.test.ts – Exhaustive shipment-plan oracle, frames.
 */

import { describe, expect, it } from "vitest";
import mod from "./transportation-problem";

interface Input {
    supply: number[];
    demand: number[];
    cost: number[][];
}

/** Independent oracle: enumerate every nonnegative shipment matrix. */
function bruteOptimum(input: Input): number {
    const [s0, s1] = input.supply as [number, number];
    const [d0, d1] = input.demand as [number, number];
    let best = Infinity;
    const limit = s0 + s1;
    for (let x00 = 0; x00 <= limit; x00 += 1) {
        for (let x01 = 0; x01 <= limit; x01 += 1) {
            for (let x10 = 0; x10 <= limit; x10 += 1) {
                for (let x11 = 0; x11 <= limit; x11 += 1) {
                    if (x00 + x01 !== s0 || x10 + x11 !== s1) continue;
                    if (x00 + x10 !== d0 || x01 + x11 !== d1) continue;
                    const cost =
                        x00 * (input.cost[0]?.[0] ?? 0) +
                        x01 * (input.cost[0]?.[1] ?? 0) +
                        x10 * (input.cost[1]?.[0] ?? 0) +
                        x11 * (input.cost[1]?.[1] ?? 0);
                    best = Math.min(best, cost);
                }
            }
        }
    }
    return best;
}

const finalMeta = (input: unknown): Record<string, unknown> => {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]?.meta ?? {};
};

describe("Transportation Problem", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });
    it("finishes and the generator terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
    it("matches the exhaustive shipment-plan oracle", () => {
        const inputs: Input[] = [
            mod.defaultInput as Input,
            {
                supply: [4, 1],
                demand: [1, 4],
                cost: [
                    [2, 5],
                    [1, 3],
                ],
            },
            {
                supply: [5, 5],
                demand: [3, 7],
                cost: [
                    [4, 1],
                    [2, 6],
                ],
            },
        ];
        for (const input of inputs) {
            expect(finalMeta(input).optimum).toBe(bruteOptimum(input));
        }
    });
    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
