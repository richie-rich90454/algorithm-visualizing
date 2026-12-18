/**
 * saddleback-search.test.ts – Minimum viable test for Saddleback Search.
 */

import { describe, expect, it } from "vitest";
import saddlebackSearch from "./saddleback-search";

describe("SaddlebackSearch", () => {
    it("yields at least one frame", () => {
        const generator = saddlebackSearch.run(saddlebackSearch.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("agrees with a brute-force oracle on hits and misses", () => {
        const lastFrame = (input: unknown) => {
            const frames = [...saddlebackSearch.run(input)];
            return frames[frames.length - 1]!;
        };
        const matrix = [
            [1, 4, 7, 10],
            [2, 5, 8, 11],
            [3, 6, 9, 12],
        ];
        for (const target of [1, 5, 12, 0, 8, 13]) {
            const expected: [number, number] | null = (() => {
                for (let r = 0; r < matrix.length; r += 1)
                    for (let c = 0; c < (matrix[r] as number[]).length; c += 1)
                        if (matrix[r]![c] === target) return [r, c];
                return null;
            })();
            const frame = lastFrame({ matrix, target });
            if (expected) {
                expect(frame.meta.found).toEqual(expected);
            } else {
                expect(frame.meta.found).toBeUndefined();
                expect(frame.meta.undecided).toBe(false);
                expect(frame.description).toContain("not in the matrix");
            }
        }
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = saddlebackSearch.run(saddlebackSearch.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
