/**
 * lru-cache.test.ts - Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./lru-cache";

describe("LruCache", () => {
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

    it("matches a reference LRU simulation", () => {
        const input = mod.defaultInput as { capacity: number; accesses: string[] };
        const reference: string[] = [];
        let hits = 0;
        for (const key of input.accesses) {
            const at = reference.indexOf(key);
            if (at >= 0) {
                reference.splice(at, 1);
                reference.unshift(key);
                hits += 1;
            } else {
                reference.unshift(key);
                if (reference.length > input.capacity) reference.pop();
            }
        }
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1]!;
        expect(last.meta.hits).toBe(hits);
        expect(last.entities.map((entity) => entity.label)).toEqual(reference);
    });
});
