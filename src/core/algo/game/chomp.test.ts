import { describe, expect, it } from "vitest";
import chomp from "./chomp";

describe("Chomp", () => {
    it("yields at least one frame", () => {
        const generator = chomp.run(chomp.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("matches the strategy-stealing theorem on tiny boards", () => {
        for (const [rows, cols] of [
            [1, 1],
            [1, 2],
            [2, 2],
            [2, 3],
            [3, 3],
        ] as Array<[number, number]>) {
            const frames = [...chomp.run({ rows, cols })];
            const winning = Boolean(frames[0]?.meta["winning"]);
            expect(winning).toBe(!(rows === 1 && cols === 1));
        }
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = chomp.run(chomp.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
