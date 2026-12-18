import { describe, expect, it } from "vitest";
import mod from "./segmented-sieve";
describe("SegmentedSieve", () => {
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
    it("lists the same primes as trial division", () => {
        const naive = (limit: number): number[] => {
            const out: number[] = [];
            for (let n = 2; n <= limit; n += 1) {
                let prime = true;
                for (let d = 2; d * d <= n; d += 1)
                    if (n % d === 0) {
                        prime = false;
                        break;
                    }
                if (prime) out.push(n);
            }
            return out;
        };
        for (const limit of [2, 3, 10, 30, 97]) {
            const frames = [...mod.run({ limit })];
            const last = frames[frames.length - 1]!;
            expect(last.meta["count"]).toBe(naive(limit).length);
            expect(last.entities.map((entity) => Number(entity.value))).toEqual(naive(limit));
        }
    });
});
