import { describe, expect, it } from "vitest";
import mod from "./greenwald-khanna-quantiles";

describe("GreenwaldKhannaQuantiles", () => {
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

    it("oracle: median estimate is within eps*n of the true median rank", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1]!;
        const m = /Median estimate (\d+) vs true median (\d+)/.exec(last.description);
        expect(m).not.toBeNull();
        const est = Number(m![1]);
        const sorted = [7, 2, 9, 4, 1, 8, 3, 6, 5, 10].sort((a, b) => a - b);
        const rank = sorted.filter((v) => v <= est).length;
        expect(Math.abs(rank - 5)).toBeLessThanOrEqual(Math.floor(0.2 * 10));
    });
});
