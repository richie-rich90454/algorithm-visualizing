/**
 * beam-search.test.ts – Minimum viable test for Beam Search.
 */

import { describe, expect, it } from "vitest";
import beamSearch from "./beam-search";

describe("BeamSearch", () => {
    it("yields at least one frame", () => {
        const generator = beamSearch.run(beamSearch.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = beamSearch.run(beamSearch.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("reports the goal as found when it survives the beam", () => {
        const frames = [...beamSearch.run(beamSearch.defaultInput)];
        expect(frames[frames.length - 1]?.description).toContain("survived");

        const same = [...beamSearch.run({ start: "G", goal: "G", width: 2 })];
        expect(same[same.length - 1]?.description).toContain("start node");
    });
});
