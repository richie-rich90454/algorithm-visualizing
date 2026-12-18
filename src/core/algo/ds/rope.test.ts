import { describe, expect, it } from "vitest";
import mod from "./rope";

describe("Rope", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const first = g.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const g = mod.run(mod.defaultInput);
        let frames = 0;
        for (const frame of g) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("indexes and splits the concatenated chunks correctly", () => {
        const input = mod.defaultInput as { chunks: string[]; index: number };
        const full = input.chunks.slice(0, 6).join("");
        const frames = [...mod.run(mod.defaultInput)];
        const charFrame = frames.find((frame) => frame.codeLineNumber === 3)!;
        const ch = full.length > 0 ? full[Math.min(input.index, full.length - 1)] : "";
        expect(charFrame.description).toContain(`charAt(${input.index}) = "${ch}"`);
        const at = Math.min(input.index, full.length);
        expect(frames[frames.length - 1]!.description).toContain(
            `"${full.slice(0, at)}" | "${full.slice(at)}"`,
        );
    });
});
