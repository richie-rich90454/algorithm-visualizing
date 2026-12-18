import { describe, expect, it } from "vitest";
import snort from "./snort";

describe("Snort", () => {
    it("yields at least one frame", () => {
        const generator = snort.run(snort.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = snort.run(snort.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("never claims next to an enemy and adapts the winner to the strip size", () => {
        const check = (size: number): void => {
            const frames = [...snort.run({ size })];
            for (const frame of frames) {
                const cells = frame.entities.map((e) => e.label);
                for (let i = 0; i < cells.length; i += 1) {
                    if (cells[i] === "L") expect(cells[i + 1]).not.toBe("R");
                    if (cells[i] === "R") expect(cells[i + 1]).not.toBe("L");
                }
            }
            expect(frames.at(-1)!.meta?.winner).toBe(size === 3 ? "Right" : "Left");
        };
        check(4);
        check(3);
        check(2);
    });
});
