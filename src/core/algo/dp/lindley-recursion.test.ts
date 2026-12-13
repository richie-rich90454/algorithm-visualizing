/**
 * lindley-recursion.test.ts – Max-plus DP checked against an event simulation.
 *
 * Oracle: run the server clock forward, tracking arrival time and the time the
 * server becomes free. The wait is start minus arrival, which does not use the
 * recursion at all.
 */

import { describe, expect, it } from "vitest";
import mod from "./lindley-recursion";

function simulate(services: number[], arrivals: number[]): number[] {
    const waits: number[] = [];
    let nextArrival = 0;
    let serverFree = 0;
    const m = Math.min(services.length, arrivals.length);
    for (let n = 0; n < m; n += 1) {
        const start = Math.max(nextArrival, serverFree);
        waits.push(start - nextArrival);
        serverFree = start + (services[n] ?? 0);
        nextArrival += arrivals[n] ?? 0;
    }
    return waits;
}

function collect(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

function finalWaits(input: unknown = mod.defaultInput): number[] {
    const frames = collect(input);
    const last = frames[frames.length - 1];
    return (last?.meta.waits as number[]) ?? [];
}

describe("LindleyRecursion", () => {
    it("matches the event simulation on the default input", () => {
        const waits = finalWaits();
        expect(waits.slice(0, 5)).toEqual(simulate([3, 1, 4, 1, 5], [2, 4, 1, 3, 2]));
    });

    it("matches the event simulation on several sequences", () => {
        const cases: Array<{ services: number[]; arrivals: number[] }> = [
            { services: [2, 2], arrivals: [5, 1] },
            { services: [0, 0, 0], arrivals: [1, 1, 1] },
            { services: [5, 1, 2, 8], arrivals: [2, 2, 4, 1] },
            { services: [1, 1, 1, 1], arrivals: [1, 1, 1, 1] },
        ];
        for (const testCase of cases) {
            const frames = collect(testCase);
            const last = frames[frames.length - 1];
            const waits = (last?.meta.waits as number[]) ?? [];
            const m = Math.min(testCase.services.length, testCase.arrivals.length);
            expect(waits.slice(0, m)).toEqual(simulate(testCase.services, testCase.arrivals));
        }
    });

    it("emits bar entities carrying an index", () => {
        for (const frame of collect()) {
            expect(frame.layout).toBe("array");
            for (const entity of frame.entities) {
                expect(entity.type).toBe("bar");
                expect(typeof entity.metadata.index).toBe("number");
            }
        }
    });

    it("terminates after finitely many frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect().map((frame) => frame.codeLineNumber));
        const declared = new Set((mod.pseudocode ?? []).map((_, index) => index));
        expect(used).toEqual(declared);
    });
});
