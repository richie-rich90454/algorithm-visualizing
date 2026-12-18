/** s3-fifo-cache.test.ts - Independent simulation, capacity invariant, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./s3-fifo-cache";
import type { VisualFrame } from "@/types";

interface ReferenceResult {
    decisions: boolean[];
    small: number[];
    main: number[];
    ghost: number[];
}

/** Straightforward reference model of the same S3-FIFO policy. */
function reference(capacity: number, requests: number[]): ReferenceResult {
    const smallLimit = Math.max(1, Math.floor(capacity * 0.2));
    const small: number[] = [];
    const main: number[] = [];
    const ghost: number[] = [];
    const freq: Record<number, number> = {};
    const decisions: boolean[] = [];

    for (const key of requests) {
        const cached = small.includes(key) || main.includes(key);
        decisions.push(cached);
        if (cached) {
            freq[key] = Math.min(3, (freq[key] ?? 0) + 1);
        } else if (ghost.includes(key)) {
            ghost.splice(ghost.indexOf(key), 1);
            main.unshift(key);
            freq[key] = 0;
        } else {
            small.unshift(key);
            freq[key] = 0;
        }

        while (small.length + main.length > capacity) {
            if (small.length > smallLimit || main.length === 0) {
                const victim = small.pop() as number;
                if ((freq[victim] ?? 0) > 0) {
                    freq[victim] -= 1;
                    main.unshift(victim);
                } else {
                    delete freq[victim];
                    ghost.push(victim);
                    if (ghost.length > capacity) ghost.shift();
                }
            } else {
                const victim = main.pop() as number;
                if ((freq[victim] ?? 0) > 0) {
                    freq[victim] -= 1;
                    main.unshift(victim);
                } else {
                    delete freq[victim];
                }
            }
        }
    }
    return { decisions, small, main, ghost };
}

function checkFrames(frames: VisualFrame[], requests: number[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(requests.length);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const small = frame.meta["small"] as number[];
        const main = frame.meta["main"] as number[];
        const settled = [0, 5].includes(frame.codeLineNumber ?? -1);
        if (settled)
            expect(small.length + main.length).toBeLessThanOrEqual(Number(frame.meta["capacity"]));
    });
}

describe("S3FIFOCache", () => {
    const cases = [
        { capacity: 3, requests: [1, 2, 3, 1, 1, 1, 1, 4, 2, 1, 5, 2, 6, 1, 2] },
        { capacity: 2, requests: [1, 2, 3, 4, 1, 2, 5, 1, 2, 3] },
        { capacity: 5, requests: [1, 2, 3, 4, 5, 6, 1, 2, 3, 7, 1, 2, 8, 9, 1] },
    ];

    it("matches an independent policy simulation", () => {
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames, input.requests);
            const expected = reference(input.capacity, input.requests);
            const last = frames[frames.length - 1]!.meta;
            expect(last["hits"]).toBe(expected.decisions.filter(Boolean).length);
            expect(last["misses"]).toBe(expected.decisions.filter((d) => !d).length);
            expect(last["small"]).toEqual(expected.small);
            expect(last["main"]).toEqual(expected.main);
            expect(last["ghost"]).toEqual(expected.ghost);
        }
    });

    it("only reports hits for keys present in the previous cache state", () => {
        const frames = [...mod.run(cases[0]!)];
        for (let i = 1; i < frames.length; i += 1) {
            const frame = frames[i]!;
            if (frame.meta["result"] !== "hit") continue;
            const key = Number(frame.meta["key"]);
            const previous = frames[i - 1]!.meta;
            const live = [...(previous["small"] as number[]), ...(previous["main"] as number[])];
            expect(live.includes(key)).toBe(true);
        }
    });

    it("exercises every pseudocode line in the default run", () => {
        const lines = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    });

    it("is deterministic for the same input", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
