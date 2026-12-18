/** art-gallery-guard-fisk.test.ts – Minimum viable test. */
import { describe, expect, it } from "vitest";
import mod from "./art-gallery-guard-fisk";

describe("ArtGalleryGuardFisk", () => {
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

    it("colors the fan properly and places a guard in every triangle", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const n = 6;
        const colored = frames.find((frame) => frame.codeLineNumber === 2)!;
        const color = new Map(
            colored.entities.map((entity) => [Number(entity.label), entity.state]),
        );
        for (let i = 1; i + 1 < n; i += 1) {
            const triangle = [0, i, i + 1];
            expect(new Set(triangle.map((v) => color.get(v))).size).toBe(3);
        }
        expect(color.get(0)).not.toBe(color.get(n - 1));

        const guards = (frames[frames.length - 1]!.meta.guards as number[]) ?? [];
        expect(guards.length).toBeLessThanOrEqual(Math.floor(n / 3));
        for (let i = 1; i + 1 < n; i += 1) {
            expect([0, i, i + 1].some((v) => guards.includes(v))).toBe(true);
        }
    });
});
