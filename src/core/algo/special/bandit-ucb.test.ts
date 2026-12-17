import { describe, expect, it } from "vitest";
import mod from "./bandit-ucb";

describe("BanditUcb", () => {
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

    it("oracle: UCB1 tries each arm once before exploiting", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const third = frames.find((f) => f.meta?.round === 3);
        expect(third?.meta?.counts).toEqual([1, 1, 1]);
    });
});
