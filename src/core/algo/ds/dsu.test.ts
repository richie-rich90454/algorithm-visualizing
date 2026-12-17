/**
 * dsu.test.ts – Minimum viable test for DSU.
 */

import { describe, expect, it } from "vitest";
import dsu from "./dsu";

describe("Dsu", () => {
    it("yields at least one frame", () => {
        const generator = dsu.run(dsu.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("merges exactly the sets implied by the union list", () => {
        const input = dsu.defaultInput as { size: number; unions: Array<[number, number]> };
        const frames = [...dsu.run(input)];
        const final = frames[frames.length - 1];
        const parent = Array.from({ length: input.size }, (_, i) => i);
        const find = (x: number): number =>
            parent[x] === x ? x : (parent[x] = find(parent[x] as number));
        for (const [a, b] of input.unions) {
            const ra = find(a);
            const rb = find(b);
            if (ra !== rb) parent[rb] = ra;
        }
        const expected = new Set(Array.from({ length: input.size }, (_, i) => find(i))).size;
        expect(final?.meta["sets"]).toBe(expected);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = dsu.run(dsu.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
