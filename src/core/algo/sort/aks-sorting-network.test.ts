/**
 * aks-sorting-network.test.ts – Minimum viable test for AKS Sorting Network.
 */
import { describe, expect, it } from "vitest";
import mod from "./aks-sorting-network";
describe("AKS Sorting Network", () => {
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
    it("sorts the input", () => {
        const input = [8, 4, 6, 2, 7, 3, 5, 1];
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]!;
        expect(final.entities.map((entity) => entity.value)).toEqual(
            [...input].sort((a, b) => a - b),
        );
    });
});
