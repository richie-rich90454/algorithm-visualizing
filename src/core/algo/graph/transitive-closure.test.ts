import { describe, expect, it } from "vitest";
import mod from "./transitive-closure";

describe("Transitive Closure (Warshall)", () => {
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

    it("matches an independent reachability closure (non-reflexive pairs)", () => {
        const graph = (mod.defaultInput as { graph: Record<string, string[]> }).graph;
        const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])];
        const reach = new Map<string, Set<string>>(labels.map((label) => [label, new Set()]));
        for (const [u, vs] of Object.entries(graph)) {
            for (const v of vs) reach.get(u)?.add(v);
        }
        for (const k of labels) {
            for (const i of labels) {
                if (!reach.get(i)?.has(k)) continue;
                for (const j of reach.get(k) ?? []) reach.get(i)?.add(j);
            }
        }
        let pairs = 0;
        for (const [u, targets] of reach) {
            for (const v of targets) if (u !== v) pairs += 1;
        }
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.at(-1)?.meta["pairs"]).toBe(pairs);
    });
});
