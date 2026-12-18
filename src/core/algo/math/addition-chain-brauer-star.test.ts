import { describe, expect, it } from "vitest";
import mod from "./addition-chain-brauer-star";
describe("AdditionChainBrauerStar", () => {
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
    it("builds a valid star chain that reaches e", () => {
        for (const e of [2, 5, 10, 15, 100, 255]) {
            const frames = [...mod.run({ e })];
            const final = frames[frames.length - 1];
            const chain = final?.meta["chain"] as number[];
            expect(final?.meta["valid"]).toBe(true);
            expect(chain[chain.length - 1]).toBe(e);
            chain.forEach((x, i) => {
                if (i === 0) {
                    expect(x).toBe(1);
                    return;
                }
                expect(chain.slice(0, i)).toContain(x - chain[i - 1]);
            });
        }
    });
});
