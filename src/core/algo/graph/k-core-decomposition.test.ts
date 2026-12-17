import { describe, expect, it } from "vitest";
import mod from "./k-core-decomposition";

/** Independent oracle: largest k whose k-core (peeled by degree) is nonempty. */
function degeneracy(graph: Record<string, string[]>): number {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])];
    const adj = new Map(labels.map((v) => [v, new Set<string>()]));
    for (const [u, list] of Object.entries(graph)) {
        for (const v of list) {
            if (u === v) continue;
            adj.get(u)?.add(v);
            adj.get(v)?.add(u);
        }
    }
    let best = 0;
    for (let k = 1; k <= labels.length; k += 1) {
        const alive = new Set(labels);
        let changed = true;
        while (changed) {
            changed = false;
            for (const v of [...alive]) {
                const degree = [...(adj.get(v) ?? [])].filter((u) => alive.has(u)).length;
                if (degree < k) {
                    alive.delete(v);
                    changed = true;
                }
            }
        }
        if (alive.size > 0) best = k;
    }
    return best;
}

describe("K-Core Decomposition", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("reports the degeneracy of symmetric and one-directional graphs", () => {
        const graphs: Array<Record<string, string[]>> = [
            { A: ["B", "C", "D"], B: ["A", "C"], C: ["A", "B"], D: ["A"] },
            { A: ["B"], B: ["C"], C: ["A"] },
            { A: ["B", "C"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["B", "C", "E"], E: ["D"] },
        ];
        for (const graph of graphs) {
            const frames = [...mod.run({ graph })];
            expect(frames.at(-1)?.meta.degeneracy).toBe(degeneracy(graph));
        }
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
});
