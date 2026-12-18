/**
 * radix-select.test.ts – Property checks for MSD Radix Select.
 *
 * The helper is cross-checked against a brute-force sort over many ranks, and
 * the generator is checked for frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod, { radixSelect } from "./radix-select";

const CASES: Array<{ array: number[]; k: number }> = [
    { array: [170, 45, 75, 90, 802, 24, 2, 66], k: 3 },
    { array: [170, 45, 75, 90, 802, 24, 2, 66], k: 1 },
    { array: [170, 45, 75, 90, 802, 24, 2, 66], k: 8 },
    { array: [7, 7, 7, 7], k: 2 },
    { array: [0, 1000, 10, 100], k: 3 },
    { array: [5], k: 1 },
];

describe("MSD Radix Select", () => {
    it("matches brute-force selection for every rank", () => {
        for (const { array, k } of CASES) {
            const expected = [...array].sort((a, b) => a - b)[k - 1];
            expect(radixSelect(array, k)).toBe(expected);
        }
    });

    it("returns null for an empty array", () => {
        expect(radixSelect([], 1)).toBeNull();
    });

    it("emits well-shaped frames", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(0);
        for (const frame of frames) {
            expect(frame.layout).toBe("array");
            expect(frame.entities).toHaveLength(8);
            expect(frame.description.length).toBeGreaterThan(0);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("bar");
                expect(typeof entity.value).toBe("number");
            }
        }
    });

    it("agrees with the pure helper", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1];
        expect(last?.meta.answer).toBe(radixSelect([170, 45, 75, 90, 802, 24, 2, 66], 3));
    });

    it("clamps an out-of-range k in the generator too", () => {
        const frames = [...mod.run({ array: [3, 1, 4], k: 0 })];
        expect(frames.at(-1)?.meta.answer).toBe(4);
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => f.description);
        const second = [...mod.run(mod.defaultInput)].map((f) => f.description);
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(1000);
    });
});
