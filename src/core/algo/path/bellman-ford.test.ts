/**
 * bellman-ford.test.ts – Minimum viable test for Bellman-Ford.
 */

import { describe, expect, it } from "vitest";
import bellmanFord from "./bellman-ford";

describe("BellmanFord", () => {
    it("yields at least one frame", () => {
        const generator = bellmanFord.run(bellmanFord.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = bellmanFord.run(bellmanFord.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("reports the hand-computed A→F distance 4 via A-B-C-E-F", () => {
        const frames = [...bellmanFord.run(bellmanFord.defaultInput)];
        const last = frames.at(-1)!;
        expect(last.meta?.distance).toBe(4);
        expect(last.meta?.path).toBe("A→B→C→E→F");
        expect(last.meta?.negativeCycle).toBe(false);
    });
});
