/**
 * minimum-platforms.test.ts – Companion test for Minimum Platforms.
 *
 * The oracle is an O(n^2) overlap count: for every arrival time, count the
 * intervals that contain it. The module's O(n log n) sweep must agree.
 */

import { describe, expect, it } from "vitest";
import mod from "./minimum-platforms";

interface Schedule {
    arrivals: number[];
    departures: number[];
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

function bruteForce(schedule: Schedule): number {
    let best = 0;
    for (const time of schedule.arrivals) {
        let present = 0;
        for (let i = 0; i < schedule.arrivals.length; i += 1) {
            const arrival = schedule.arrivals[i] as number;
            const departure = schedule.departures[i] as number;
            if (arrival <= time && time < departure) present += 1;
        }
        best = Math.max(best, present);
    }
    return best;
}

const CASES: Schedule[] = [
    {
        arrivals: [900, 940, 950, 1100, 1500, 1800],
        departures: [910, 1200, 1120, 1130, 1900, 2000],
    },
    { arrivals: [], departures: [] },
    { arrivals: [5], departures: [10] },
    { arrivals: [1, 2, 3, 4], departures: [10, 9, 8, 7] },
    { arrivals: [1, 4, 7], departures: [3, 6, 9] },
    { arrivals: [8, 8, 8], departures: [9, 10, 11] },
    { arrivals: [1, 2, 3], departures: [2, 3, 4] },
    { arrivals: [0, 0, 0], departures: [0, 0, 0] },
];

describe("Minimum Platforms", () => {
    it("agrees with the brute-force overlap oracle", () => {
        for (const schedule of CASES) {
            const frames = collect(schedule);
            const last = frames[frames.length - 1];
            expect(last?.meta.answer, JSON.stringify(schedule)).toBe(bruteForce(schedule));
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);

        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.edges).toHaveLength(0);
            expect(typeof frame.description).toBe("string");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.id).toMatch(/^event-\d+$/);
                expect(entity.type).toBe("bar");
                expect(typeof entity.value).toBe("number");
            }
        });

        expect([...used].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("terminates on empty and reversed schedules", () => {
        const inputs: unknown[] = [[], { arrivals: [3, 2, 1], departures: [6, 5, 4] }];
        for (const input of inputs) {
            const generator = mod.run(input);
            let frames = 0;
            for (const frame of generator) {
                expect(Array.isArray(frame.entities)).toBe(true);
                frames += 1;
                if (frames > 5000) throw new Error("generator did not terminate");
            }
            expect(frames).toBeGreaterThan(0);
        }
    });

    it("is deterministic", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
