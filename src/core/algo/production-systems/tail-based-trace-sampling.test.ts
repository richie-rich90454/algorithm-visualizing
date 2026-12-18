/**
 * tail-based-trace-sampling.test.ts - Policy oracle, counter invariants,
 * sampling-rate property, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod, {
    decide,
    hashTrace,
    traceErrored,
    traceLatency,
    type Policy,
    type Trace,
} from "./tail-based-trace-sampling";
import type { VisualFrame } from "@/types";

const POLICY: Policy = { slowThreshold: 100, samplePercent: 50 };

const TRACES: Trace[] = [
    { traceId: "a", spans: [{ service: "api", latency: 10, error: false }] },
    { traceId: "b", spans: [{ service: "api", latency: 150, error: false }] },
    { traceId: "c", spans: [{ service: "api", latency: 10, error: true }] },
    { traceId: "d", spans: [{ service: "api", latency: 500, error: true }] },
    { traceId: "e", spans: [{ service: "api", latency: 90, error: false }] },
];

/** Independent FNV-1a implementation with BigInt arithmetic. */
function referenceHash(traceId: string): number {
    let hash = 2166136261n;
    for (const character of traceId) {
        hash ^= BigInt(character.charCodeAt(0));
        hash = (hash * 16777619n) & 0xffffffffn;
    }
    return Number(hash);
}

function makeFrames(): VisualFrame[] {
    return [...mod.run({ traces: TRACES, policy: POLICY })];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length % 5).toBe(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("TailBasedTraceSampling", () => {
    it("matches an independent hash and the policy cascade", () => {
        for (const trace of TRACES) {
            expect(hashTrace(trace.traceId)).toBe(referenceHash(trace.traceId));
            const decision = decide(trace, POLICY);
            if (traceErrored(trace)) {
                expect(decision).toEqual({ policy: "error", keep: true });
            } else if (traceLatency(trace) > POLICY.slowThreshold) {
                expect(decision).toEqual({ policy: "slow", keep: true });
            } else {
                expect(decision.policy).toBe("probabilistic");
                expect(decision.keep).toBe(
                    referenceHash(trace.traceId) % 100 < POLICY.samplePercent,
                );
            }
        }
    });

    it("keeps every error and slow trace and counts policies correctly", () => {
        const frames = makeFrames();
        checkFrames(frames);
        const last = frames[frames.length - 1]?.meta;
        const errorCount = TRACES.filter(traceErrored).length;
        const slowCount = TRACES.filter(
            (trace) => !traceErrored(trace) && traceLatency(trace) > POLICY.slowThreshold,
        ).length;
        const probCount = TRACES.length - errorCount - slowCount;
        expect(last?.["errorSeen"]).toBe(errorCount);
        expect(last?.["errorKept"]).toBe(errorCount);
        expect(last?.["slowSeen"]).toBe(slowCount);
        expect(last?.["slowKept"]).toBe(slowCount);
        expect(last?.["probSeen"]).toBe(probCount);
        expect(Number(last?.["probKept"])).toBeLessThanOrEqual(probCount);
        expect(last?.["kept"]).toBe(errorCount + slowCount + Number(last?.["probKept"]));
        expect(last?.["done"]).toBe(true);
    });

    it("keeps ordinary traces at approximately the configured rate", () => {
        const traces: Trace[] = Array.from({ length: 400 }, (_, index) => ({
            traceId: `trace-${index}`,
            spans: [{ service: "api", latency: 5, error: false }],
        }));
        const kept = traces.filter(
            (trace) => decide(trace, { slowThreshold: 100, samplePercent: 30 }).keep,
        ).length;
        expect(kept / traces.length).toBeGreaterThan(0.2);
        expect(kept / traces.length).toBeLessThan(0.4);
    });

    it("never keeps more than it sees", () => {
        const frames = makeFrames();
        for (const frame of frames) {
            const meta = frame.meta;
            expect(Number(meta["errorKept"])).toBeLessThanOrEqual(Number(meta["errorSeen"]));
            expect(Number(meta["slowKept"])).toBeLessThanOrEqual(Number(meta["slowSeen"]));
            expect(Number(meta["probKept"])).toBeLessThanOrEqual(Number(meta["probSeen"]));
        }
    });

    it("produces identical frames on every run", () => {
        const first = makeFrames().map((frame) => JSON.stringify(frame));
        const second = makeFrames().map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
    });
});
