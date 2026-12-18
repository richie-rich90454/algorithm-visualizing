import { describe, expect, it } from "vitest";
import mod from "./paging-algorithms-race";

describe("PagingAlgorithmsRace", () => {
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

    it("oracle: OPT is never worse than FIFO or LRU", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const { fifo, lru, opt } = frames[frames.length - 1]!.meta as {
            fifo: number;
            lru: number;
            opt: number;
        };
        expect(opt).toBeLessThanOrEqual(fifo);
        expect(opt).toBeLessThanOrEqual(lru);
    });
});
