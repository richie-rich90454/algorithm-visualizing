import { describe, expect, it } from "vitest";
import mod from "./vf2-isomorphism";

describe("Graph Isomorphism (VF2)", () => {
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

    it("decides isomorphism independently of the greedy first choice", () => {
        const verdict = (g1: Record<string, string[]>, g2: Record<string, string[]>) => {
            const all = [...mod.run({ g1, g2 })] as Array<{ meta: Record<string, unknown> }>;
            return all[all.length - 1]?.meta.isomorphic;
        };
        // Isomorphic relabeling: a greedy match needs to undo its first choice.
        expect(
            verdict(
                { A: ["E"], B: ["C", "D"], C: ["B"], D: ["B"], E: ["A"] },
                { B: ["E"], C: ["A", "D"], A: ["C"], D: ["C"], E: ["B"] },
            ),
        ).toBe(true);
        // Triangle vs path: different degree sequences.
        expect(
            verdict(
                { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
                { X: ["Y"], Y: ["X", "Z"], Z: ["Y"] },
            ),
        ).toBe(false);
    });
});
