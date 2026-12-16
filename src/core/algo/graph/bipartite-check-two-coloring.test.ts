import { describe, expect, it } from "vitest";
import mod from "./bipartite-check-two-coloring";

describe("Bipartite Check (Two-Coloring)", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("reports a disconnected odd cycle as not bipartite", () => {
        const graph = { A: ["B"], B: ["A"], C: ["D", "E"], D: ["C", "E"], E: ["D", "C"] };
        const frames = [...mod.run({ graph })];
        expect(frames[frames.length - 1]!.meta["bipartite"]).toBe(false);
    });
});
