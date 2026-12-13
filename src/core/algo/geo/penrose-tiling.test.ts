/**
 * penrose-tiling.test.ts – Companion test for Robinson triangle inflation.
 */

import { describe, expect, it } from "vitest";
import mod from "./penrose-tiling";

function finalFrame(input: unknown) {
    let last;
    for (const frame of mod.run(input)) {
        last = frame;
    }
    if (!last) throw new Error("no frames");
    return last;
}

describe("PenroseTiling", () => {
    it("yields well-formed frames", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
        expect(first.value?.layout).toBe("point");
        for (const frame of mod.run(mod.defaultInput)) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(7);
        }
    });

    it("matches the independent substitution-matrix oracle", () => {
        const rounds = (mod.defaultInput as { rounds: number }).rounds;
        let obtuse = 1;
        let acute = 0;
        for (let i = 0; i < rounds; i += 1) {
            const nextObtuse = 2 * obtuse + acute;
            const nextAcute = obtuse + acute;
            obtuse = nextObtuse;
            acute = nextAcute;
        }
        const last = finalFrame(mod.defaultInput);
        expect(last.meta["obtuse"]).toBe(obtuse);
        expect(last.meta["acute"]).toBe(acute);

        // The seed area is half the sine of 108 degrees and is preserved.
        const seedArea = Math.sin((108 * Math.PI) / 180) / 2;
        expect(Number(last.meta["area"])).toBeCloseTo(seedArea, 6);
    });

    it("is deterministic and terminates", () => {
        const a = [...mod.run(mod.defaultInput)].map((f) => f.description);
        const b = [...mod.run(mod.defaultInput)].map((f) => f.description);
        expect(a).toEqual(b);
        expect(a.length).toBeGreaterThan(0);
    });
});
