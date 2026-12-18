import { describe, expect, it } from "vitest";
import mod from "./girvan-newman-edge-betweenness";

describe("Girvan–Newman (Edge Betweenness)", () => {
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

    it("cuts the barbell bridge C-D and leaves two communities", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const cuts = frames.flatMap((f) => (f.meta?.cut ? [String(f.meta.cut)] : []));
        expect(new Set(cuts)).toEqual(new Set(["C-D"]));
        expect(frames[frames.length - 1]?.meta?.communities).toBe(2);
    });
});
