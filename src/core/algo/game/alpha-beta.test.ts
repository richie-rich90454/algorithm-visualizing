/**
 * alpha-beta.test.ts – Minimum viable test for Alpha-Beta.
 */

import { describe, expect, it } from "vitest";
import alphaBeta from "./alpha-beta";

describe("AlphaBeta", () => {
    /** Independent minimax over the depth-3 ternary tree of the first 27 leaves. */
    function minimax(leaves: number[]): number {
        const maxNodes = Array.from({ length: 9 }, (_, i) =>
            Math.max(...leaves.slice(3 * i, 3 * i + 3)),
        );
        const minNodes = Array.from({ length: 3 }, (_, i) =>
            Math.min(...maxNodes.slice(3 * i, 3 * i + 3)),
        );
        return Math.max(...minNodes);
    }

    it("matches an independent minimax value", () => {
        const input = alphaBeta.defaultInput as { leaves: number[] };
        const frames = [...alphaBeta.run(input)];
        const final = frames[frames.length - 1]!;
        expect(Number(final.meta["value"])).toBe(minimax(input.leaves.slice(0, 27)));
        expect(Number(final.meta["pruned"])).toBeGreaterThanOrEqual(0);
    });

    it("yields at least one frame", () => {
        const generator = alphaBeta.run(alphaBeta.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = alphaBeta.run(alphaBeta.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
