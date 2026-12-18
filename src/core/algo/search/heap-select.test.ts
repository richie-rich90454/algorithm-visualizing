/**
 * heap-select.test.ts – Property checks for Heap Select.
 *
 * Cross-checks the exported helper against a brute-force sort for many ranks,
 * then validates frame shape, termination, and determinism of the generator.
 */

import { describe, expect, it } from "vitest";
import mod, { heapSelect } from "./heap-select";

const CASES: Array<{ array: number[]; k: number }> = [
    { array: [9, 3, 7, 1, 5, 8, 2, 6, 4], k: 5 },
    { array: [4], k: 1 },
    { array: [2, 2, 2, 2], k: 3 },
    { array: [10, -1, 7, 0, 3], k: 1 },
    { array: [10, -1, 7, 0, 3], k: 5 },
    { array: [-5, -9, -2, -7], k: 2 },
];

describe("Heap Select", () => {
    it("matches brute-force selection for every rank", () => {
        for (const { array, k } of CASES) {
            const expected = [...array].sort((a, b) => a - b)[k - 1];
            expect(heapSelect(array, k)).toBe(expected);
        }
    });

    it("returns null for an empty array and clamps out-of-range ranks", () => {
        expect(heapSelect([], 3)).toBeNull();
        expect(heapSelect([5, 1, 9], 0)).toBe(1);
        expect(heapSelect([5, 1, 9], 99)).toBe(9);
    });

    it("emits well-shaped frames", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(0);
        for (const frame of frames) {
            expect(frame.layout).toBe("array");
            expect(frame.entities).toHaveLength(9);
            expect(typeof frame.description).toBe("string");
            expect(frame.description.length).toBeGreaterThan(0);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("bar");
                expect(typeof entity.id).toBe("string");
                expect(["idle", "comparing", "highlight", "visited", "sorted"]).toContain(
                    entity.state,
                );
            }
        }
    });

    it("reports the correct answer in the final frame", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1];
        expect(last?.meta.answer).toBe(5);
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => f.description);
        const second = [...mod.run(mod.defaultInput)].map((f) => f.description);
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(1000);
    });
});
