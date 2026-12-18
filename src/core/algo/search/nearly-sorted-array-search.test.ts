/**
 * nearly-sorted-array-search.test.ts – Minimum viable test for Nearly Sorted Array Search.
 */

import { describe, expect, it } from "vitest";
import nearlySortedArraySearch from "./nearly-sorted-array-search";

describe("NearlySortedArraySearch", () => {
    it("yields at least one frame", () => {
        const generator = nearlySortedArraySearch.run(nearlySortedArraySearch.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = nearlySortedArraySearch.run(nearlySortedArraySearch.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("keeps scanning past the frame budget instead of stopping early", () => {
        const arr = Array.from({ length: 20 }, (_, i) => i);
        const frames = [...nearlySortedArraySearch.run({ array: arr, target: 19, k: 1 })];
        const last = frames[frames.length - 1]!;
        expect(last.meta.foundIndex).toBe(19);
        expect(Number(last.meta.comparisons)).toBeGreaterThanOrEqual(arr.length);
    });

    it("finds the target in a k-sorted array for k > 1", () => {
        const sorted = Array.from({ length: 12 }, (_, i) => i * 10);
        const arr = [...sorted];
        for (let i = 0; i + 3 < arr.length; i += 4) {
            const tmp = arr[i] as number;
            arr[i] = arr[i + 3] as number;
            arr[i + 3] = tmp;
        }
        for (const target of [0, 30, 50, 110]) {
            const frames = [...nearlySortedArraySearch.run({ array: arr, target, k: 3 })];
            const last = frames[frames.length - 1]!;
            if (last.meta.foundIndex === undefined) expect(arr).not.toContain(target);
            else expect(arr[last.meta.foundIndex as number]).toBe(target);
        }
    });
});
