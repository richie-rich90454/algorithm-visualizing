/**
 * dot-plot-alignment.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./dot-plot-alignment";

describe("Dot Plot", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const f = g.next();
        expect(f.done).toBe(false);
        expect(Array.isArray((f.value as unknown as { entities: unknown }).entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const g = mod.run(mod.defaultInput);
        let n = 0;
        for (const fr of g) {
            expect(fr.entities.length).toBeGreaterThan(0);
            n += 1;
        }
        expect(n).toBeGreaterThan(0);
    });

    it("marks exactly the matching pairs in a complete grid", () => {
        const a = "GATT";
        const b = "GCAT";
        const frames = [...mod.run({ a, b })];
        const last = frames[frames.length - 1]!;
        expect(last.entities.length).toBe(a.length * b.length);
        const marked = last.entities
            .filter((entity) => entity.label === "•")
            .map((entity) => `${entity.metadata["row"]},${entity.metadata["col"]}`)
            .sort();
        const expected: string[] = [];
        for (let i = 0; i < a.length; i += 1)
            for (let j = 0; j < b.length; j += 1) if (a[i] === b[j]) expected.push(`${i},${j}`);
        expect(marked).toEqual(expected.sort());
    });
});
