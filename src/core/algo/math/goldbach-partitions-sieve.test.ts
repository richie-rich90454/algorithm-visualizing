import { describe, expect, it } from "vitest";
import mod from "./goldbach-partitions-sieve";
describe("GoldbachPartitionsSieve", () => {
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
    it("counts every partition, not just the first few tests", () => {
        for (const [n, expected] of [
            [20, 2],
            [50, 4],
            [100, 6],
        ] as const) {
            const frames = [...mod.run({ n })];
            expect(frames.at(-1)?.meta["count"]).toBe(expected);
        }
    });
});
