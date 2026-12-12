/**
 * sipp-safe-interval-path-planning.test.ts – Time-expanded BFS oracle.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import sipp from "./sipp-safe-interval-path-planning";

interface Obstacle {
    r: number;
    c: number;
    from: number;
    to: number;
}

interface SippInput {
    rows: number;
    cols: number;
    start: [number, number];
    goal: [number, number];
    obstacles: Obstacle[];
}

const isFree = (input: SippInput, r: number, c: number, t: number): boolean =>
    !input.obstacles.some((o) => o.r === r && o.c === c && t >= o.from && t <= o.to);

/** Independent oracle: BFS over (cell, time) allowing waits. */
function earliestArrival(input: SippInput, horizon = 30): number {
    const { rows, cols, start, goal } = input;
    if (!isFree(input, start[0], start[1], 0)) {
        return Infinity;
    }
    const seen = new Set<string>([`${start[0]},${start[1]},0`]);
    const queue: Array<[number, number, number]> = [[start[0], start[1], 0]];
    const moves: Array<[number, number]> = [
        [0, 0],
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
    ];
    while (queue.length > 0) {
        const [r, c, t] = queue.shift() as [number, number, number];
        if (r === goal[0] && c === goal[1]) {
            return t;
        }
        if (t >= horizon) {
            continue;
        }
        for (const [dr, dc] of moves) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) {
                continue;
            }
            const nt = t + 1;
            const key = `${nr},${nc},${nt}`;
            if (!seen.has(key) && isFree(input, nr, nc, nt)) {
                seen.add(key);
                queue.push([nr, nc, nt]);
            }
        }
    }
    return Infinity;
}

function collectFrames(input: SippInput): VisualFrame[] {
    return [...sipp.run(input)];
}

function parseTimeline(timeline: string): Array<{ r: number; c: number; t: number }> {
    return timeline.split(" → ").map((entry) => {
        const [cell, time] = entry.split("@");
        const [r, c] = (cell as string).split(",").map(Number);
        return { r: r as number, c: c as number, t: Number(time) };
    });
}

describe("SippSafeIntervalPathPlanning", () => {
    const inputs: SippInput[] = [
        sipp.defaultInput as SippInput,
        {
            rows: 5,
            cols: 5,
            start: [0, 0],
            goal: [4, 4],
            obstacles: [
                { r: 1, c: 1, from: 0, to: 2 },
                { r: 2, c: 1, from: 1, to: 4 },
                { r: 2, c: 2, from: 0, to: 1 },
                { r: 3, c: 3, from: 2, to: 6 },
                { r: 1, c: 3, from: 3, to: 5 },
            ],
        },
    ];

    it("finds the earliest arrival of the time-expanded oracle", () => {
        for (const input of inputs) {
            const frames = collectFrames(input);
            const last = frames[frames.length - 1];
            expect(last?.meta.arrival).toBe(earliestArrival(input));
        }
    });

    it("reports a collision-free, time-consistent path", () => {
        for (const input of inputs) {
            const frames = collectFrames(input);
            const goalFrame = frames.find((frame) => frame.meta.arrival !== undefined && frame.meta.timeline !== undefined);
            const timeline = parseTimeline(goalFrame?.meta.timeline as string);
            expect(timeline[0]).toEqual({ r: input.start[0], c: input.start[1], t: 0 });
            const last = timeline[timeline.length - 1];
            expect(last?.r).toBe(input.goal[0]);
            expect(last?.c).toBe(input.goal[1]);
            for (const entry of timeline) {
                expect(isFree(input, entry.r, entry.c, entry.t)).toBe(true);
            }
            for (let i = 1; i < timeline.length; i += 1) {
                const before = timeline[i - 1] as { r: number; c: number; t: number };
                const after = timeline[i] as { r: number; c: number; t: number };
                expect(after.t).toBeGreaterThan(before.t);
                expect(Math.abs(after.r - before.r) + Math.abs(after.c - before.c)).toBeLessThanOrEqual(1);
                for (let t = before.t; t < after.t; t += 1) {
                    expect(isFree(input, before.r, before.c, t)).toBe(true);
                }
            }
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collectFrames(inputs[0] as SippInput);
        const pseudocodeLength = sipp.pseudocode?.length ?? 0;
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(sipp.visualType);
            expect(frame.codeLineNumber as number).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(pseudocodeLength);
            referenced.add(frame.codeLineNumber as number);
            const ids = new Set<string>();
            for (const entity of frame.entities) {
                expect(ids.has(entity.id)).toBe(false);
                ids.add(entity.id);
                expect(entity.metadata).toBeTypeOf("object");
            }
        });
        expect([...referenced].sort((a, b) => a - b)).toEqual(
            Array.from({ length: pseudocodeLength }, (_, index) => index),
        );
    });

    it("terminates and is deterministic", () => {
        const first = collectFrames(inputs[0] as SippInput);
        const second = collectFrames(inputs[0] as SippInput);
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
