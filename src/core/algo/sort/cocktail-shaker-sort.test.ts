/**
 * cocktail-shaker-sort.test.ts – Minimum viable test for Cocktail Shaker Sort.
 */

import { describe, expect, it } from "vitest";
import cocktailShakerSort from "./cocktail-shaker-sort";

describe("CocktailShakerSort", () => {
    it("yields at least one frame", () => {
        const generator = cocktailShakerSort.run(cocktailShakerSort.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = cocktailShakerSort.run(cocktailShakerSort.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("sorts every input and preserves it as a multiset (oracle: Array.prototype.sort)", () => {
        const cases = [[], [7], [3, 3, 1], [5, -2, 0, 9, -8]];
        for (const input of cases) {
            const frames = [...cocktailShakerSort.run(input)];
            const final = frames[frames.length - 1]!.entities.map(
                (entity) => entity.value as number,
            );
            expect(final).toEqual([...input].sort((a, b) => a - b));
            for (const frame of frames) {
                const values = frame.entities.map((entity) => entity.value as number);
                expect([...values].sort((a, b) => a - b)).toEqual([...input].sort((a, b) => a - b));
            }
        }
    });
});
