import { describe, expect, it } from "vitest";
import mod from "./shamir-secret-sharing";
import type { VisualFrame } from "@/types";
describe("ShamirSecretSharing", () => {
    it("rebuilds the hidden secret from the shares", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1] as VisualFrame;
        expect(last.meta["rec"]).toBe(7);
    });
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
});
