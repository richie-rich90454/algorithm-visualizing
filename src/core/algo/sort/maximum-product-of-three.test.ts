/**
 * maximum-product-of-three.test.ts – Companion test for Maximum Product of
 * Three.
 *
 * The oracle checks every triple with three nested loops, so it shares no
 * logic with the single-pass extreme tracking in the module.
 */

import { describe, expect, it } from "vitest";
import mod from "./maximum-product-of-three";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function bruteForce(values: number[]): number {
    if (values.length < 3) return 0;
    let best = -Infinity;
    for (let i = 0; i < values.length; i += 1) {
        for (let j = i + 1; j < values.length; j += 1) {
            for (let k = j + 1; k < values.length; k += 1) {
                best = Math.max(
                    best,
                    (values[i] as number) * (values[j] as number) * (values[k] as number),
                );
            }
        }
    }
    return best;
}

const CASES: number[][] = [
    [-10, -10, 5, 2],
    [1, 2, 3],
    [1, 2, 3, 4],
    [-5, -4, 1, 2],
    [-1, -2, -3],
    [0, 0, 0],
    [0, -1, 2],
    [7, 7, 7],
    [-100, -2, 3, 4],
    [2, -3, 4, -5, 6],
];

describe("Maximum Product of Three", () => {
    it("agrees with the exhaustive triple oracle", () => {
        for (const values of CASES) {
            const frames = collect(values);
            const last = frames[frames.length - 1];
            expect(last?.meta.answer, JSON.stringify(values)).toBe(bruteForce(values));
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
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.edges).toHaveLength(0);
            expect(typeof frame.description).toBe("string");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.id).toMatch(/^bar-\d+$/);
                expect(entity.type).toBe("bar");
                expect(typeof entity.value).toBe("number");
            }
        });

        expect([...used].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("terminates on empty, short, and long arrays", () => {
        for (const input of [[], [1], [1, 2], Array.from({ length: 40 }, (_, i) => 40 - i)]) {
            const generator = mod.run(input);
            let frames = 0;
            for (const frame of generator) {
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
