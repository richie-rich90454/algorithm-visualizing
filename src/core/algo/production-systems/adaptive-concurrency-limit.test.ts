/** adaptive-concurrency-limit.test.ts - Independent recurrence, monotonicity, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./adaptive-concurrency-limit";
import type { VisualFrame } from "@/types";

interface Input {
    initialLimit: number;
    rtts: number[];
    drops: number[];
}

/** Independent implementation of the Gradient2-style update. */
function reference(input: Input): number[] {
    let limit = input.initialLimit;
    let minRtt = Number.POSITIVE_INFINITY;
    const trace: number[] = [];
    input.rtts.forEach((rtt, index) => {
        if (input.drops.includes(index)) {
            limit = Math.max(1, Math.floor(limit * 0.9));
        } else {
            minRtt = Math.min(minRtt, rtt);
            const gradient = Math.max(0.5, Math.min(1, minRtt / rtt));
            limit = Math.max(1, Math.round(limit * gradient + Math.sqrt(limit)));
        }
        trace.push(limit);
    });
    return trace;
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(4);
    const covered = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(input.rtts.length);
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

describe("Adaptive Concurrency Limit", () => {
    it("matches the independent recurrence", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input);
        const expected = reference(input);
        expect(frames[frames.length - 1]?.meta["trace"]).toEqual(expected);
        expect(Number(frames[frames.length - 1]?.meta["limit"])).toBe(
            expected[expected.length - 1],
        );
    });

    it("never shrinks when latency stays at its minimum and nothing drops", () => {
        const input: Input = { initialLimit: 5, rtts: new Array<number>(12).fill(20), drops: [] };
        const frames = [...mod.run(input)];
        const trace = frames[frames.length - 1]?.meta["trace"] as number[];
        for (let i = 1; i < trace.length; i += 1) {
            expect(trace[i] ?? 0).toBeGreaterThanOrEqual(trace[i - 1] ?? 0);
        }
    });

    it("shrinks the limit on a dropped sample", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const trace = frames[frames.length - 1]?.meta["trace"] as number[];
        for (const index of input.drops) {
            if (index > 0 && (trace[index - 1] ?? 0) >= 2) {
                expect(trace[index] ?? 0).toBeLessThan(trace[index - 1] ?? 0);
            }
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
