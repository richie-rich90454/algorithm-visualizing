import { describe, expect, it } from "vitest";
import mod from "./mst-sensitivity-analysis";

/** Independent Kruskal MST weight. */
function mstWeight(vertices: string[], edges: Array<[string, string, number]>): number {
    const parent = new Map(vertices.map((v) => [v, v]));
    const find = (x: string): string => {
        let r = x;
        while ((parent.get(r) ?? r) !== r) r = parent.get(r) as string;
        return r;
    };
    let total = 0;
    let used = 0;
    for (const [a, b, w] of [...edges].sort((x, y) => x[2] - y[2])) {
        const ra = find(a);
        const rb = find(b);
        if (ra === rb) continue;
        parent.set(ra, rb);
        total += w;
        used += 1;
    }
    expect(used).toBe(vertices.length - 1);
    return total;
}

describe("MST Sensitivity Analysis", () => {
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
    it("reports the true MST weight for any input, not just the default", () => {
        const input = {
            vertices: ["A", "B", "C"],
            edges: [
                ["A", "B", 5],
                ["B", "C", 1],
                ["A", "C", 2],
            ] as Array<[string, string, number]>,
        };
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1] as { meta: Record<string, unknown> };
        expect(Number(last.meta.totalWeight)).toBe(mstWeight(input.vertices, input.edges));
    });
});
