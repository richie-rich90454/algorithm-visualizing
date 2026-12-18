import { describe, expect, it } from "vitest";
import mod from "./prime-counting-meissel-lehmer";
function bruteCount(x: number): number {
    if (x < 2) return 0;
    const composite = new Array<boolean>(x + 1).fill(false);
    let count = 0;
    for (let i = 2; i <= x; i += 1) {
        if (!composite[i]) {
            count += 1;
            if (i * i <= x) for (let j = i * i; j <= x; j += i) composite[j] = true;
        }
    }
    return count;
}

describe("PrimeCountingMeisselLehmer", () => {
    it("matches a sieve prime count for many n", () => {
        for (let n = 2; n <= 2500; n += 1) {
            const frames = [...mod.run({ n })];
            expect(frames[frames.length - 1]?.meta["pi"], `n=${n}`).toBe(bruteCount(n));
        }
    });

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
});
