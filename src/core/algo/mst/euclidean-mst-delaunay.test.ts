import { describe, expect, it } from "vitest";
import mod from "./euclidean-mst-delaunay";

/** Independent oracle: Prim over the complete graph of rounded distances. */
function primWeight(points: Array<[number, number]>): number {
    const n = points.length;
    const inTree = new Array<boolean>(n).fill(false);
    const best = new Array<number>(n).fill(Infinity);
    best[0] = 0;
    let total = 0;
    for (let round = 0; round < n; round += 1) {
        let u = -1;
        for (let v = 0; v < n; v += 1) {
            if (!inTree[v] && (u === -1 || (best[v] as number) < (best[u] as number))) u = v;
        }
        if (u === -1 || !Number.isFinite(best[u] as number)) break;
        inTree[u] = true;
        total += best[u] as number;
        for (let v = 0; v < n; v += 1) {
            const a = points[u] as [number, number];
            const b = points[v] as [number, number];
            const d = Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) * 100) / 100;
            if (!inTree[v] && d < (best[v] as number)) best[v] = d;
        }
    }
    return Math.round(total * 100) / 100;
}

describe("Euclidean MST via Delaunay", () => {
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
    it("matches a Prim oracle on the complete distance graph", () => {
        const input = mod.defaultInput as { points: Array<[number, number]> };
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1] as { meta: Record<string, unknown> };
        expect(Number(last.meta.weight)).toBe(primWeight(input.points));
    });
});
