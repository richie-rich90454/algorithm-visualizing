import { describe, expect, it } from "vitest";
import mod from "./lu-decomposition";
describe("LuDecomposition", () => {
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
    it("reconstructs the original matrix as L times U", () => {
        for (const matrix of [
            [
                [4, 2],
                [2, 3],
            ],
            [
                [2, 1, 1],
                [1, 3, 2],
                [1, 2, 4],
            ],
        ]) {
            const frames = [...mod.run({ matrix })];
            const product = frames.at(-1)?.meta["product"] as number[];
            expect(product.length).toBe(matrix.flat().length);
            matrix.flat().forEach((value, i) => expect(product[i]).toBeCloseTo(value, 9));
        }
    });
});
