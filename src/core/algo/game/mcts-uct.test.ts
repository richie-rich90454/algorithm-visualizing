import { describe, expect, it } from "vitest";
import mctsUct from "./mcts-uct";

describe("MctsUct", () => {
    it("spends exactly the simulation budget across the arms", () => {
        const frames = [...mctsUct.run(mctsUct.defaultInput)];
        const last = frames.at(-1)!;
        const visits = last.meta?.["visits"] as number[];
        expect(visits.reduce((a, b) => a + b, 0)).toBe(9);
        expect(visits.every((v) => v > 0)).toBe(true);
        let best = 0;
        for (let i = 1; i < visits.length; i += 1) if (visits[i]! > visits[best]!) best = i;
        expect(last.meta?.["best"]).toBe(["A", "B", "C"][best]);
    });

    it("yields at least one frame", () => {
        const generator = mctsUct.run(mctsUct.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = mctsUct.run(mctsUct.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
