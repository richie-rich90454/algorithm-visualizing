/**
 * minimum-total-distance-robots-factories.test.ts - Minimum Total Distance.
 *
 * The oracle assigns robots to factories by exhaustive search while honoring
 * each factory's capacity, so it shares no recurrence with the module.
 */

import { describe, expect, it } from "vitest";
import mod from "./minimum-total-distance-robots-factories";

function oracle(robots: number[], factories: [number, number][]): number {
    const sortedRobots = [...robots].sort((a, b) => a - b);
    const sortedFactories = [...factories].sort((a, b) => a[0] - b[0]);
    let best = Number.POSITIVE_INFINITY;
    const recurse = (index: number, caps: number[], cost: number): void => {
        if (cost >= best) {
            return;
        }
        if (index === sortedRobots.length) {
            best = cost;
            return;
        }
        for (let j = 0; j < sortedFactories.length; j += 1) {
            if ((caps[j] ?? 0) > 0) {
                caps[j] = (caps[j] ?? 0) - 1;
                recurse(
                    index + 1,
                    caps,
                    cost + Math.abs((sortedRobots[index] ?? 0) - (sortedFactories[j]?.[0] ?? 0)),
                );
                caps[j] = (caps[j] ?? 0) + 1;
            }
        }
    };
    recurse(0, sortedFactories.map((item) => item[1]), 0);
    return best;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

describe("MinimumTotalDistanceRobotsFactories", () => {
    it("matches the exhaustive oracle", () => {
        for (const input of [
            mod.defaultInput,
            { robots: [1, 7], factories: [[4, 1], [9, 1]] },
            { robots: [5, -3, 2], factories: [[0, 2], [10, 1]] },
        ]) {
            const frames = collect(input);
            const last = frames[frames.length - 1];
            const task = input as { robots: number[]; factories: [number, number][] };
            expect(last?.meta.answer).toBe(oracle(task.robots, task.factories));
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(typeof frame.codeLineNumber).toBe("number");
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? lines.length).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber ?? -1);
        });
        for (let line = 0; line < lines.length; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(second).toEqual(first);
    });
});
