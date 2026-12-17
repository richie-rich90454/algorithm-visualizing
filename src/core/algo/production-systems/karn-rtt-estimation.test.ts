/**
 * karn-rtt-estimation.test.ts - Independent estimator, Karn's rule, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod, { estimateRtt, type RttEvent } from "./karn-rtt-estimation";
import type { VisualFrame } from "@/types";

/** Independent estimator written as a fold with subtractive updates. */
function reference(events: RttEvent[]) {
    const accepted: number[] = [];
    let srtt = 0;
    let rttvar = 0;
    let rto = 1000;
    let seen = false;
    let backoffs = 0;
    for (const event of events) {
        if (event.kind === "timeout") {
            rto = Math.min(60000, rto * 2);
            backoffs += 1;
            continue;
        }
        if (event.retransmitted) continue;
        const sample = event.rtt ?? 0;
        if (!seen) {
            srtt = sample;
            rttvar = sample / 2;
            seen = true;
        } else {
            const error = Math.abs(srtt - sample);
            rttvar = rttvar - rttvar / 4 + error / 4;
            srtt = srtt - srtt / 8 + sample / 8;
        }
        accepted.push(sample);
        rto = Math.min(60000, Math.max(1000, srtt + Math.max(1, 4 * rttvar)));
        backoffs = 0;
    }
    return { srtt: seen ? srtt : null, rttvar, rto, accepted, backoffs };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(3);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Karn RTT Estimation", () => {
    it("matches an independent estimator on several traces", () => {
        const traces: RttEvent[][] = [
            [
                { kind: "ack", rtt: 100 },
                { kind: "ack", rtt: 120 },
                { kind: "timeout" },
                { kind: "ack", rtt: 200, retransmitted: true },
                { kind: "ack", rtt: 110 },
            ],
            [
                { kind: "ack", rtt: 40 },
                { kind: "ack", rtt: 40 },
                { kind: "ack", rtt: 40 },
            ],
            [
                { kind: "timeout" },
                { kind: "timeout" },
                { kind: "ack", rtt: 250, retransmitted: true },
            ],
            [
                { kind: "ack", rtt: 500 },
                { kind: "timeout" },
                { kind: "ack", rtt: 700 },
                { kind: "ack", rtt: 300 },
            ],
        ];
        for (const trace of traces) {
            const result = estimateRtt(trace);
            const expected = reference(trace);
            expect(result.accepted).toEqual(expected.accepted);
            expect(result.rto).toBeCloseTo(expected.rto, 9);
            expect(result.rttvar).toBeCloseTo(expected.rttvar, 9);
            if (expected.srtt === null) expect(result.srtt).toBeNull();
            else expect(result.srtt).toBeCloseTo(expected.srtt, 9);
        }
    });

    it("discards retransmitted samples and backs off on timeouts", () => {
        const trace: RttEvent[] = [
            { kind: "ack", rtt: 100 },
            { kind: "ack", rtt: 120, retransmitted: true },
            { kind: "timeout" },
        ];
        const result = estimateRtt(trace);
        expect(result.accepted).toEqual([100]);
        expect(result.srtt).toBe(100);
        expect(result.backoffs).toBe(1);
        // The computed 300 ms is floored at one second, then the timeout doubles it.
        expect(result.rto).toBe(2000);
    });

    it("emits well-formed, deterministic frames", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first);
        expect(second.map((frame) => frame.description)).toEqual(
            first.map((frame) => frame.description),
        );
        const final = first[first.length - 1]?.meta;
        const expected = reference((mod.defaultInput as { events: RttEvent[] }).events);
        expect(Number(final?.["rto"])).toBeCloseTo(expected.rto, 9);
        expect(Number(final?.["srtt"])).toBeCloseTo(expected.srtt ?? 0, 9);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
