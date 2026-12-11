/**
 * connection-scan-algorithm.test.ts - Connection-state Dijkstra oracle, frame
 * shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./connection-scan-algorithm";
import type { VisualFrame } from "@/types";

type Connection = [string, string, number, number];

function framesFor(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/**
 * Independent oracle: Dijkstra over connection states. A connection is a node
 * labeled by its arrival time; from it every connection departing the same stop
 * after the transfer buffer is reachable.
 */
function oracle(
    connections: Connection[],
    source: string,
    target: string,
    departure: number,
    transfer: number,
): number {
    if (source === target) return departure;
    const dist = new Map<number, number>();
    const queue: Array<[number, number]> = [];
    connections.forEach(([from, , dep, arr], index) => {
        if (from === source && dep >= departure) {
            dist.set(index, arr);
            queue.push([arr, index]);
        }
    });
    let best = Infinity;
    while (queue.length > 0) {
        queue.sort((a, b) => a[0] - b[0]);
        const [time, index] = queue.shift() as [number, number];
        if (time !== dist.get(index)) continue;
        const arrivedAt = connections[index]?.[1] as string;
        if (arrivedAt === target) best = Math.min(best, time);
        connections.forEach(([from, , dep, arr], next) => {
            if (from !== arrivedAt || dep < time + transfer) return;
            if (arr < (dist.get(next) ?? Infinity)) {
                dist.set(next, arr);
                queue.push([arr, next]);
            }
        });
    }
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    const lines = mod.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.meta).toBeDefined();
    });
}

describe("Connection Scan Algorithm", () => {
    it("matches the connection-state Dijkstra oracle", () => {
        const cases = [
            {
                stops: (mod.defaultInput as Record<string, unknown>).stops as string[],
                connections: (mod.defaultInput as Record<string, unknown>).connections as Connection[],
                source: "A",
                target: "E",
                transferTime: 2,
            },
            {
                stops: ["A", "B", "C", "D"],
                connections: [
                    ["A", "B", 0, 3],
                    ["B", "C", 4, 7],
                    ["C", "D", 8, 10],
                    ["A", "D", 0, 30],
                ] as Connection[],
                source: "A",
                target: "D",
                transferTime: 1,
            },
            {
                stops: ["A", "B", "C"],
                connections: [
                    ["A", "B", 0, 5],
                    ["B", "C", 10, 12],
                    ["A", "C", 3, 20],
                ] as Connection[],
                source: "A",
                target: "C",
                transferTime: 2,
            },
            {
                stops: ["A", "B", "C"],
                connections: [["A", "B", 0, 1]] as Connection[],
                source: "A",
                target: "C",
                transferTime: 0,
            },
        ];
        for (const testCase of cases) {
            const frames = framesFor({ ...testCase, departure: 0 });
            checkFrames(frames);
            const last = frames[frames.length - 1] as VisualFrame;
            expect(last.meta["arrival"]).toBe(
                oracle(
                    testCase.connections,
                    testCase.source,
                    testCase.target,
                    0,
                    testCase.transferTime,
                ),
            );
        }
    });

    it("reports unreachable targets as infinity", () => {
        const last = framesFor({
            stops: ["A", "B", "C"],
            connections: [["A", "B", 0, 1]],
            source: "A",
            target: "C",
            departure: 0,
            transferTime: 0,
        }).pop() as VisualFrame;
        expect(last.meta["arrival"]).toBe(Infinity);
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(framesFor(mod.defaultInput).map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(used.has(index)).toBe(true));
    });

    it("is deterministic for the same input", () => {
        expect(framesFor(mod.defaultInput)).toEqual(framesFor(mod.defaultInput));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
