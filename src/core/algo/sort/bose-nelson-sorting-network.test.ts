/**
 * bose-nelson-sorting-network.test.ts – Minimum viable test for Bose-Nelson Sorting Network.
 */
import { describe, expect, it } from "vitest";
import mod from "./bose-nelson-sorting-network";
describe("Bose-Nelson Sorting Network", () => {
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
    it("sorts the wires with its own network (independent oracle)", () => {
        for (const input of [mod.defaultInput, [5, 1, 4, 2, 8, 0, 7, 3, 6], [2, 2, 1]]) {
            const frames = [...mod.run(input)];
            const final = frames[frames.length - 1]!;
            const values = final.entities.map((entity) => Number(entity.value));
            expect(values).toEqual([...(input as number[])].sort((a, b) => a - b));
        }
    });
});
