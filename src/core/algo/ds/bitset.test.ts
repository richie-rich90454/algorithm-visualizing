import { describe, expect, it } from "vitest";
import mod from "./bitset";

describe("Bitset", () => {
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

    it("matches a plain Set oracle for membership and cardinality", () => {
        const input = mod.defaultInput as { values: number[]; query: number };
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1]!;
        expect(last.meta.size).toBe(new Set(input.values).size);
        expect(last.meta.hit).toBe(input.values.includes(input.query));
        const hitFrame = frames.find(
            (frame) =>
                frame.description ===
                `Contains ${input.query}: ${input.values.includes(input.query)}.`,
        );
        expect(hitFrame).toBeDefined();
        expect(
            hitFrame?.entities.some(
                (entity) => entity.label === String(input.query) && entity.state === "highlight",
            ),
        ).toBe(true);
    });
});
