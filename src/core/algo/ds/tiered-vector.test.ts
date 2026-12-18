import { describe, expect, it } from "vitest";
import mod from "./tiered-vector";

describe("Tiered Vector", () => {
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

    it("matches a plain array after the insert and delete", () => {
        const items = (mod.defaultInput as { items: number[] }).items.slice(0, 8);
        const expected = [...items];
        expected.splice(Math.min(1, expected.length), 0, 9);
        expected.splice(0, 1);
        const last = [...mod.run(mod.defaultInput)].at(-1)!;
        expect(last.entities.map((entity) => entity.label)).toEqual(expected.map(String));
    });
});
