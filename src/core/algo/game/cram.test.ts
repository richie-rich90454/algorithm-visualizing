import { describe, expect, it } from "vitest";
import cram from "./cram";

describe("Cram", () => {
    it("yields at least one frame", () => {
        const generator = cram.run(cram.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = cram.run(cram.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("leaves one stranded cell and awards the win to the last mover", () => {
        const frames = [...cram.run(cram.defaultInput)];
        const last = frames.at(-1)!;
        const placed = last.entities.filter((e) => e.label !== "").length;
        expect(placed).toBe(8);
        expect(last.meta?.free).toBe(1);
        expect(last.meta?.winner).toBe((placed / 2) % 2 === 0 ? "Second" : "First");
    });
});
