import { describe, expect, it } from "vitest";
import mod from "./weisfeiler-leman-refinement";

describe("Weisfeiler–Lehman Refinement", () => {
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

    it("distinguishes triangle from path but not a relabeled triangle", () => {
        const verdict = (g1: Record<string, string[]>, g2: Record<string, string[]>) => {
            const all = [...mod.run({ g1, g2 })] as Array<{ meta: Record<string, unknown> }>;
            return all[all.length - 1]?.meta.distinguishable;
        };
        expect(
            verdict(
                { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
                { X: ["Y"], Y: ["X", "Z"], Z: ["Y"] },
            ),
        ).toBe(true);
        expect(
            verdict(
                { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
                { P: ["Q", "R"], Q: ["P", "R"], R: ["P", "Q"] },
            ),
        ).toBe(false);
    });
});
