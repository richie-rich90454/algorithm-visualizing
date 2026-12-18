/**
 * sprague-grundy.test.ts – Minimum viable test for Sprague-Grundy.
 */

import { describe, expect, it } from "vitest";
import spragueGrundy from "./sprague-grundy";

describe("SpragueGrundy", () => {
    it("yields at least one frame", () => {
        const generator = spragueGrundy.run(spragueGrundy.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = spragueGrundy.run(spragueGrundy.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("produces the period-4 subtraction sequence with G(20)=0", () => {
        const frames = [...spragueGrundy.run(spragueGrundy.defaultInput)];
        const last = frames.at(-1)!;
        const table = last.meta?.grundy as number[];
        expect(table).toHaveLength(21);
        table.forEach((g, i) => expect(g).toBe(i % 4));
        expect(last.meta?.winner).toBe("second");
    });
});
