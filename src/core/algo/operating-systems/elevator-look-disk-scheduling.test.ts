/**
 * elevator-look-disk-scheduling.test.ts - Independent cylinder-by-cylinder
 * simulation, service-order properties, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./elevator-look-disk-scheduling";
import type { VisualFrame } from "@/types";

interface Case {
    requests: number[];
    head: number;
    direction: "up" | "down";
    diskSize: number;
}

/** Move the head one cylinder at a time, reversing when nothing lies ahead. */
function reference(testCase: Case): { order: number[]; seek: number } {
    const pending = [...testCase.requests];
    const order: number[] = [];
    let position = testCase.head;
    let direction = testCase.direction === "down" ? -1 : 1;
    let seek = 0;
    let guard = 0;
    while (pending.length > 0 && guard < 100000) {
        guard += 1;
        const at = pending.indexOf(position);
        if (at >= 0) {
            pending.splice(at, 1);
            order.push(position);
            continue;
        }
        const ahead = pending.some((cylinder) => (cylinder - position) * direction > 0);
        if (!ahead) {
            direction = -direction;
            continue;
        }
        position += direction;
        seek += 1;
    }
    return { order, seek };
}

function checkFrames(frames: VisualFrame[], requestCount: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(requestCount + 1);
        expect(frame.entities.filter((entity) => entity.type === "cell").length).toBe(requestCount + 1);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(5);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(2);
        expect(frame.meta["cols"]).toBe(requestCount);
    });
}

function multiset(values: number[]): number[] {
    return [...values].sort((a, b) => a - b);
}

describe("Elevator (LOOK) Disk Scheduling", () => {
    const cases: Case[] = [
        { requests: [98, 183, 37, 122, 14, 124, 65, 67], head: 53, direction: "up", diskSize: 200 },
        { requests: [98, 183, 37, 122, 14, 124, 65, 67], head: 53, direction: "down", diskSize: 200 },
        { requests: [10, 10, 4, 40], head: 20, direction: "up", diskSize: 50 },
    ];

    it("matches an independent cylinder-by-cylinder simulation", () => {
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames, testCase.requests.length);
            const final = frames[frames.length - 1]?.meta;
            const expected = reference(testCase);
            expect(final?.["order"]).toEqual(expected.order);
            expect(Number(final?.["seek"])).toBe(expected.seek);
        }
    });

    it("services every request exactly once and sums the gaps", () => {
        const testCase = cases[0]!;
        const frames = [...mod.run(testCase)];
        const final = frames[frames.length - 1]?.meta;
        const order = final?.["order"] as number[];
        const distances = final?.["distances"] as number[];
        expect(multiset(order)).toEqual(multiset(testCase.requests));
        expect(distances.reduce((sum, value) => sum + value, 0)).toBe(Number(final?.["seek"]));
    });

    it("references every pseudocode line at least once", () => {
        const frames = [...mod.run(cases[0])];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(cases[1])];
        const second = [...mod.run(cases[1])];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
