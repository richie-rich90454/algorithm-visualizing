import { describe, expect, it } from "vitest";
import kayles from "./kayles";

describe("Kayles", () => {
    it("yields at least one frame", () => {
        const generator = kayles.run(kayles.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = kayles.run(kayles.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches the known Kayles values G(8)=1 and winning move [3,4]", () => {
        const frames = [...kayles.run(kayles.defaultInput)];
        expect(frames[0]!.meta?.grundy).toBe(1);
        const win = frames.find((f) => Array.isArray(f.meta?.move))!;
        expect(win.meta?.move).toEqual([3, 4]);
    });
});
