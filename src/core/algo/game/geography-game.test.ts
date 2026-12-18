import { describe, expect, it } from "vitest";
import geographyGame from "./geography-game";

describe("GeographyGame", () => {
    it("classifies each start from the fixed graph", () => {
        const expected: Record<string, boolean> = { A: false, B: true, C: true, D: false };
        for (const [start, winning] of Object.entries(expected)) {
            const frames = [...geographyGame.run({ start })];
            expect(Boolean(frames[0]!.meta?.winning)).toBe(winning);
        }
    });

    it("yields at least one frame", () => {
        const generator = geographyGame.run(geographyGame.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = geographyGame.run(geographyGame.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
