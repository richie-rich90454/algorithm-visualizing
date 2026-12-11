/** tcp-hybla.test.ts - Independent window recurrence, Reno limit, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./tcp-hybla";
import type { VisualFrame } from "@/types";

interface Input {
    rtt0: number;
    rtt: number;
    acks: number;
    lossAt: number[];
}

/** Independent recurrence for the simplified Hybla model. */
function reference(input: Input): { trace: number[]; cwnd: number; ssthresh: number } {
    const rhoSquared = (input.rtt / input.rtt0) ** 2;
    let cwnd = 1;
    let ssthresh = 8;
    const trace: number[] = [];
    for (let i = 0; i < input.acks; i += 1) {
        if (input.lossAt.includes(i)) {
            ssthresh = Math.max(cwnd / 2, 2);
            cwnd = 2;
        } else if (cwnd < ssthresh) {
            cwnd += rhoSquared;
        } else {
            cwnd += rhoSquared / cwnd;
        }
        trace.push(cwnd);
    }
    return { trace, cwnd, ssthresh };
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(4);
    const covered = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(input.acks);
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

describe("TCP Hybla", () => {
    it("matches the independent window recurrence", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input);
        const expected = reference(input);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["cwnd"])).toBeCloseTo(expected.cwnd, 9);
        expect(Number(final?.["ssthresh"])).toBeCloseTo(expected.ssthresh, 9);
        const trace = final?.["trace"] as number[];
        expect(trace.length).toBe(expected.trace.length);
        trace.forEach((value, index) => expect(value).toBeCloseTo(expected.trace[index] ?? 0, 9));
    });

    it("reduces to Reno when rtt equals the reference", () => {
        const input: Input = { rtt0: 25, rtt: 25, acks: 10, lossAt: [6] };
        const frames = [...mod.run(input)];
        checkFrames(frames, input);
        const trace = frames[frames.length - 1]?.meta["trace"] as number[];
        expect(trace[0]).toBeCloseTo(2, 9);
        for (let i = 1; i <= 5; i += 1) {
            expect((trace[i] ?? 0) - (trace[i - 1] ?? 0)).toBeCloseTo(1, 9);
        }
        expect(trace[6]).toBe(2);
        expect(Number(frames[frames.length - 1]?.meta["ssthresh"])).toBeCloseTo(3.5, 9);
        expect((trace[7] ?? 0) - (trace[6] ?? 0)).toBeCloseTo(1, 9);
    });

    it("grows faster when the round-trip time is larger", () => {
        const base = { rtt0: 25, acks: 8, lossAt: [] as number[] };
        const slow = [...mod.run({ ...base, rtt: 25 })];
        const fast = [...mod.run({ ...base, rtt: 100 })];
        expect(Number(fast[fast.length - 1]?.meta["cwnd"])).toBeGreaterThan(
            Number(slow[slow.length - 1]?.meta["cwnd"]),
        );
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
