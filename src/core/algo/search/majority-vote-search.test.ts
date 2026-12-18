/**
 * majority-vote-search.test.ts – Minimum viable test for Majority Vote Search.
 */

import { describe, expect, it } from "vitest";
import majorityVoteSearch from "./majority-vote-search";

describe("MajorityVoteSearch", () => {
    it("yields at least one frame", () => {
        const generator = majorityVoteSearch.run(majorityVoteSearch.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = majorityVoteSearch.run(majorityVoteSearch.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("agrees with an independent majority oracle on long arrays", () => {
        const cases = [
            [2, 2, 1, 2, 3, 2, 2],
            [1, 2, 1, 2, 1, 2, 2],
            [1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2],
            [1, 2, 3, 4],
            [5],
            [3, 3, 3, 1, 1, 1, 2],
        ];
        for (const arr of cases) {
            const counts = new Map<number, number>();
            for (const v of arr) counts.set(v, (counts.get(v) ?? 0) + 1);
            const majority = [...counts.entries()].find(([, c]) => c > arr.length / 2)?.[0];
            const frames = [...majorityVoteSearch.run(arr)];
            const last = frames[frames.length - 1]!;
            if (majority === undefined) expect(last.meta.foundIndex).toBeUndefined();
            else expect(last.meta.foundIndex).toBe(arr.indexOf(majority));
        }
    });
});
