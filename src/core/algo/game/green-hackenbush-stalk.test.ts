import { describe, expect, it } from "vitest";
import greenHackenbushStalk from "./green-hackenbush-stalk";

describe("GreenHackenbushStalk", () => {
    it("yields at least one frame", () => {
        const generator = greenHackenbushStalk.run(greenHackenbushStalk.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = greenHackenbushStalk.run(greenHackenbushStalk.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("treats a 5-stalk as a winning Nim heap and an empty stalk as losing", () => {
        const won = [...greenHackenbushStalk.run(greenHackenbushStalk.defaultInput)];
        expect(won.at(-1)!.meta?.winner).toBe("First");
        expect(won.at(-1)!.meta?.heap).toBe(0);
        const empty = [...greenHackenbushStalk.run({ edges: 0 })];
        expect(empty.at(-1)!.meta?.winning).toBe(false);
    });
});
