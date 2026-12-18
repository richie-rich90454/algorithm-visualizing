/**
 * porter-stemmer.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./porter-stemmer";

describe("Porter Stemmer", () => {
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

    it("stems the documented examples", () => {
        const stem = (word: string): string => {
            const frames = [...mod.run({ word })];
            return frames[frames.length - 1]!.meta["stem"] as string;
        };
        expect(stem("caresses")).toBe("caress");
        expect(stem("cats")).toBe("cat");
        expect(stem("feeding")).toBe("feed");
        expect(stem("ponies")).toBe("poni");
    });
});
