/** singleflight.test.ts - Independent table simulation, coalescing counts, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./singleflight";
import type { VisualFrame } from "@/types";

interface Request {
    key: string;
    start: number;
    duration: number;
}

/** Independent replay of the leader/follower table. */
function reference(requests: Request[]): { backendCalls: number; effective: number[] } {
    const sorted = [...requests].sort((a, b) => a.start - b.start);
    const table = new Map<string, number>();
    const effective: number[] = [];
    let backendCalls = 0;
    for (const request of sorted) {
        for (const [key, end] of [...table]) if (end <= request.start) table.delete(key);
        const leaderEnd = table.get(request.key);
        if (leaderEnd === undefined) {
            backendCalls += 1;
            const end = request.start + request.duration;
            table.set(request.key, end);
            effective.push(end);
        } else {
            effective.push(leaderEnd);
        }
    }
    return { backendCalls, effective };
}

function checkFrames(frames: VisualFrame[], count: number): void {
    expect(frames.length).toBeGreaterThan(count);
    const covered = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(count);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        covered.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(covered.has(line)).toBe(true);
    }
}

describe("Singleflight Request Coalescing", () => {
    it("matches an independent table replay", () => {
        const input = mod.defaultInput as { requests: Request[] };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.requests.length);
        const expected = reference(input.requests);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["backendCalls"]).toBe(expected.backendCalls);
        expect(final?.["effective"]).toEqual(expected.effective);
        expect(expected.backendCalls).toBeLessThan(input.requests.length);
    });

    it("never runs more backend calls than requests", () => {
        const input = mod.defaultInput as { requests: Request[] };
        const frames = [...mod.run(input)];
        for (const frame of frames) {
            expect(Number(frame.meta["backendCalls"])).toBeGreaterThanOrEqual(0);
            expect(Number(frame.meta["backendCalls"])).toBeLessThanOrEqual(input.requests.length);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
