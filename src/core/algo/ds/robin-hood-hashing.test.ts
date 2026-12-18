import { describe, expect, it } from "vitest";
import mod from "./robin-hood-hashing";

describe("Robin Hood Hashing", () => {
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

    it("lookup agrees with the plain array of inserted keys", () => {
        const input = mod.defaultInput as { keys: number[]; query: number };
        for (const query of [...input.keys, 999]) {
            const frames = [...mod.run({ keys: input.keys, query })];
            const hit = frames[frames.length - 1]!.meta.hit;
            expect(hit).toBe(input.keys.includes(query));
        }
    });
});
