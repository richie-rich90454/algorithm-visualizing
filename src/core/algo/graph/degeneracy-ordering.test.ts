import { describe, expect, it } from "vitest";
import mod from "./degeneracy-ordering";

describe("Degeneracy Ordering", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        let last: { meta: Record<string, unknown> } | undefined;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            last = frame;
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
        // Independent oracle: the diamond graph has degeneracy 2.
        expect(last?.meta.degeneracy).toBe(2);
    });
});
