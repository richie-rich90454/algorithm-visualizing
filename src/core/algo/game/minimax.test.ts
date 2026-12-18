/**
 * minimax.test.ts – Minimum viable test for Minimax.
 */

import { describe, expect, it } from "vitest";
import minimax from "./minimax";

describe("Minimax", () => {
    it("matches an independent minimax on the leaf values", () => {
        const leaves = (minimax.defaultInput as { leaves: number[] }).leaves;
        const frames = [...minimax.run(minimax.defaultInput)];
        const last = frames.at(-1)!;
        const maxNodes = Array.from({ length: 9 }, (_, i) =>
            Math.max(...leaves.slice(3 * i, 3 * i + 3)),
        );
        const minNodes = Array.from({ length: 3 }, (_, i) =>
            Math.min(...maxNodes.slice(3 * i, 3 * i + 3)),
        );
        expect(last.meta?.["value"]).toBe(Math.max(...minNodes));
    });

    it("yields at least one frame", () => {
        const generator = minimax.run(minimax.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = minimax.run(minimax.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
