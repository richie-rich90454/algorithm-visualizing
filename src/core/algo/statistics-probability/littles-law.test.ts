/**
 * littles-law.test.ts - Independent event sweep oracle, exact L = lambda W
 * identity, queue consistency, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./littles-law";
import type { VisualFrame } from "@/types";

interface Meta {
    horizon: number;
    arrivals: number[];
    departures: number[];
    services: number[];
    occupancySamples: number[];
    sampleTimes: number[];
    segments: number[];
    area: number;
    averageNumber: number;
    averageSojourn: number;
    lambda: number;
    lambdaTimesW: number;
    sojourns: number[];
}

function checkFrames(frames: VisualFrame[]): void {
    const seen = new Set<number>();
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seen.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Little's law", () => {
    it("matches an independent sweep of the event log", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const meta = frames.at(-1)!.meta as unknown as Meta;
        const T = meta.horizon;

        const events = [
            ...meta.arrivals.map((time) => ({ time, delta: 1 })),
            ...meta.departures.map((time) => ({ time, delta: -1 })),
        ].sort((a, b) => a.time - b.time || a.delta - b.delta);
        let occupancy = 0;
        let previous = 0;
        let area = 0;
        for (const event of events) {
            if (event.time > T) break;
            area += occupancy * (event.time - previous);
            previous = event.time;
            occupancy += event.delta;
        }
        area += occupancy * (T - previous);

        let sojourn = 0;
        meta.arrivals.forEach((arrival, i) => {
            sojourn += Math.min(meta.departures[i]!, T) - arrival;
        });

        expect(area).toBeCloseTo(meta.area, 10);
        expect(sojourn).toBeCloseTo(meta.sojourns.reduce((s, v) => s + v, 0), 10);
        expect(area / T).toBeCloseTo(meta.averageNumber, 12);
        expect(sojourn / meta.arrivals.length).toBeCloseTo(meta.averageSojourn, 12);
        expect(meta.lambda).toBeCloseTo(meta.arrivals.length / T, 12);
        expect(meta.lambdaTimesW).toBeCloseTo(meta.averageNumber, 12);
        expect(meta.segments.reduce((s, v) => s + v, 0)).toBeCloseTo(area, 10);
    });

    it("keeps the single-server queue consistent", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const meta = frames.at(-1)!.meta as unknown as Meta;
        let previousDeparture = 0;
        meta.arrivals.forEach((arrival, i) => {
            const service = meta.services[i]!;
            const start = Math.max(arrival, previousDeparture);
            expect(meta.departures[i]!).toBeCloseTo(start + service, 12);
            expect(meta.departures[i]!).toBeGreaterThanOrEqual(arrival);
            previousDeparture = meta.departures[i]!;
        });
        meta.sampleTimes.forEach((time, index) => {
            let count = 0;
            meta.arrivals.forEach((arrival, i) => {
                if (arrival <= time) count += 1;
                if (meta.departures[i]! <= time) count -= 1;
            });
            expect(meta.occupancySamples[index]).toBe(count);
        });
    });

    it("is deterministic and terminates cleanly", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
