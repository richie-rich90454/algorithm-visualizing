import { describe, expect, it } from "vitest";
import mod from "./hyperloglog";

describe("HyperLogLog", () => {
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

    it("oracle: true distinct count is right and registers never shrink", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames[frames.length - 1]!.meta?.trueCount).toBe(6);
        const regs = frames.map((f) =>
            f.entities.filter((e) => e.id.startsWith("reg-")).map((e) => e.value as number),
        );
        for (let i = 1; i < regs.length; i += 1) {
            for (let j = 0; j < regs[i]!.length; j += 1) {
                expect(regs[i]![j]).toBeGreaterThanOrEqual(regs[i - 1]![j]!);
            }
        }
    });
});
