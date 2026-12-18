import { describe, expect, it } from "vitest";
import proofNumberSearch from "./proof-number-search";

describe("ProofNumberSearch", () => {
    it("yields at least one frame", () => {
        const generator = proofNumberSearch.run(proofNumberSearch.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = proofNumberSearch.run(proofNumberSearch.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("derives root pn=0 from the winning leaf and proves a first-player win", () => {
        const frames = [...proofNumberSearch.run(proofNumberSearch.defaultInput)];
        const last = frames.at(-1)!;
        expect(last.meta?.root).toEqual([0, 999]);
        expect(last.meta?.winner).toBe("first");
        const andFrame = frames[2]!;
        expect(andFrame.meta?.andA).toEqual([999, 0]);
    });
});
