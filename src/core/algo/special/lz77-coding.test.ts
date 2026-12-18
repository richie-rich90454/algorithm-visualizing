import { describe, expect, it } from "vitest";
import mod from "./lz77-coding";

describe("Lz77Coding", () => {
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

    it("oracle: triples independently replay to the source text", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const tokens = frames[frames.length - 1]!.meta?.tokens as string[];
        let out = "";
        for (const s of tokens) {
            const m = /^\((\d+),(\d+),(.*)\)$/.exec(s)!;
            const off = Number(m[1]);
            const len = Number(m[2]);
            const next = m[3] === "∅" ? "" : m[3];
            for (let k = 0; k < len; k += 1) out += out[out.length - off];
            out += next;
        }
        expect(out).toBe("abcababcab");
    });
});
