/**
 * floyd-warshall.test.ts – Minimum viable test for Floyd-Warshall.
 */

import { describe, expect, it } from "vitest";
import floydWarshall from "./floyd-warshall";

describe("FloydWarshall", () => {
    it("yields at least one frame", () => {
        const generator = floydWarshall.run(floydWarshall.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = floydWarshall.run(floydWarshall.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches the hand-computed all-pairs distances on the default graph", () => {
        const frames = [...floydWarshall.run(floydWarshall.defaultInput)];
        const last = frames.at(-1)!;
        const at = (r: number, c: number): string | undefined =>
            last.entities.find((e) => e.id === `cell-${r}-${c}`)?.label;
        // A=0 B=1 C=2 D=3; verified by hand over A→B→C→D edges incl. negative C→A.
        expect(at(0, 3)).toBe("6");
        expect(at(1, 0)).toBe("-2");
        expect(at(2, 1)).toBe("-1");
        expect(at(3, 0)).toBe("1");
        expect(last.meta?.negativeCycle).toBe(false);
    });
});
