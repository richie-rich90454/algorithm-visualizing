import { describe, expect, it } from "vitest";
import treblecross from "./treblecross";

describe("Treblecross", () => {
    it("yields at least one frame", () => {
        const generator = treblecross.run(treblecross.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finds the hand-computed winning reply on the default strip", () => {
        const frames = [...treblecross.run(treblecross.defaultInput)];
        const threats = frames.find((frame) => frame.codeLineNumber === 1);
        expect(threats?.meta?.threats).toEqual([1, 4]);
        expect(frames.at(-1)?.meta?.winner).toBe("mover");
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = treblecross.run(treblecross.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
