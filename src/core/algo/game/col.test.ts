import { describe, expect, it } from "vitest";
import col from "./col";

describe("Col", () => {
    it("yields at least one frame", () => {
        const generator = col.run(col.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = col.run(col.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("keeps same-colored cells non-adjacent and names the last mover as winner", () => {
        const frames = [...col.run(col.defaultInput)];
        const board = frames.at(-1)!.entities.map((e) => e.label);
        for (let i = 1; i < board.length; i += 1) {
            expect(board[i] === "" || board[i] !== board[i - 1]).toBe(true);
        }
        const painted = board.filter((v) => v !== "");
        expect(frames.at(-1)!.meta?.winner).toBe(painted.length % 2 === 0 ? "Right" : "Left");
    });
});
