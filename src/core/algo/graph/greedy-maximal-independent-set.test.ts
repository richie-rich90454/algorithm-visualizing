import { describe, expect, it } from "vitest";
import mod from "./greedy-maximal-independent-set";

describe("Maximal Independent Set (Greedy)", () => {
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

    it("returns an independent, maximal set on the default graph", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1]!;
        const taken = new Set(
            last.entities.filter((e) => e.state === "path").map((e) => String(e.label)),
        );
        expect([...taken].sort()).toEqual(["A", "D"]);
        const adjacency = (mod.defaultInput as { graph: Record<string, string[]> }).graph;
        for (const v of Object.keys(adjacency)) {
            if (taken.has(v)) {
                for (const nb of adjacency[v] ?? []) expect(taken.has(nb)).toBe(false);
            } else {
                expect((adjacency[v] ?? []).some((nb) => taken.has(nb))).toBe(true);
            }
        }
    });
});
