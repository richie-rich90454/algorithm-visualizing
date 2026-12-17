import { describe, expect, it } from "vitest";
import mod from "./hamiltonian-cycle-backtracking";

describe("Hamiltonian Cycle (Backtracking)", () => {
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

    it("finds a Hamiltonian cycle on the house graph when the first branch dead-ends", () => {
        const graph = {
            A: ["B", "D"],
            B: ["A", "C"],
            C: ["B", "D", "E"],
            D: ["A", "C", "E"],
            E: ["C", "D"],
        };
        const frames = [...mod.run({ graph, start: "A" })];
        expect(frames[frames.length - 1]?.description).toContain("Hamiltonian cycle found");
    });
});
