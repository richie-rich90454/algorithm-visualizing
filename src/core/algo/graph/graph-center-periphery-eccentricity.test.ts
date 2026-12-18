import { describe, expect, it } from "vitest";
import mod from "./graph-center-periphery-eccentricity";

describe("Center / Periphery (Eccentricity)", () => {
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

    it("reports radius 2, diameter 4, center C, and periphery A,E on the path", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1];
        expect(last?.meta?.radius).toBe(2);
        expect(last?.meta?.diameter).toBe(4);
        const sorted = last?.entities.filter((e) => e.state === "sorted").map((e) => e.label);
        const periphery = last?.entities.filter((e) => e.state === "highlight").map((e) => e.label);
        expect(sorted).toEqual(["C"]);
        expect(periphery).toEqual(["A", "E"]);
    });
});
