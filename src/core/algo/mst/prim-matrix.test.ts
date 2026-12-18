/**
 * prim-matrix.test.ts – Minimum viable test for Prim (Matrix).
 */

import { describe, expect, it } from "vitest";
import primMatrix from "./prim-matrix";

/** Independent Kruskal MST weight. */
function kruskalWeight(vertices: string[], edges: Array<[string, string, number]>): number {
    const parent = new Map(vertices.map((v) => [v, v]));
    const find = (x: string): string => {
        let r = x;
        while ((parent.get(r) ?? r) !== r) r = parent.get(r) as string;
        return r;
    };
    let total = 0;
    for (const [a, b, w] of [...edges].sort((x, y) => x[2] - y[2])) {
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) {
            parent.set(ra, rb);
            total += w;
        }
    }
    return total;
}

describe("PrimMatrix", () => {
    it("yields at least one frame", () => {
        const generator = primMatrix.run(primMatrix.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = primMatrix.run(primMatrix.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
    it("matches a Kruskal oracle for the MST weight", () => {
        const input = primMatrix.defaultInput as {
            vertices: string[];
            edges: Array<[string, string, number]>;
        };
        const frames = [...primMatrix.run(input)];
        const last = frames[frames.length - 1] as { meta: Record<string, unknown> };
        expect(Number(last.meta.totalWeight)).toBe(kruskalWeight(input.vertices, input.edges));
    });
});
