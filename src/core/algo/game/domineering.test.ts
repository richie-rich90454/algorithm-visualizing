import { describe, expect, it } from "vitest";
import domineering from "./domineering";

describe("Domineering", () => {
    it("ends with no horizontal move for Right, so Left wins", () => {
        const frames = [...domineering.run(domineering.defaultInput)];
        const occupied = frames.at(-1)!.entities.map((entity) => entity.label !== "");
        let rightHasMove = false;
        for (let row = 0; row < 4; row += 1) {
            for (let col = 0; col + 1 < 4; col += 1) {
                if (!occupied[row * 4 + col] && !occupied[row * 4 + col + 1]) rightHasMove = true;
            }
        }
        expect(rightHasMove).toBe(false);
        expect(frames.at(-1)!.meta?.winner).toBe("Left");
    });

    it("yields at least one frame", () => {
        const generator = domineering.run(domineering.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = domineering.run(domineering.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
