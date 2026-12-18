import { describe, expect, it } from "vitest";
import expectiminimax from "./expectiminimax";

describe("Expectiminimax", () => {
    it("picks the chance node with the larger expected value", () => {
        const leaves = [10, 0, 8, 4];
        const frames = [...expectiminimax.run({ leaves })];
        const last = frames.at(-1)!;
        const ev1 = (leaves[0]! + leaves[1]!) / 2;
        const ev2 = (leaves[2]! + leaves[3]!) / 2;
        expect(last.meta?.value).toBe(Math.max(ev1, ev2));
        expect(last.meta?.pick).toBe(ev1 >= ev2 ? "C1" : "C2");
    });

    it("yields at least one frame", () => {
        const generator = expectiminimax.run(expectiminimax.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = expectiminimax.run(expectiminimax.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
