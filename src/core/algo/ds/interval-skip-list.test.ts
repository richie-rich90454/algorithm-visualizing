/**
 * interval-skip-list.test.ts - Compares every stabbing query against a direct
 * interval scan, and checks frame shape and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./interval-skip-list";

interface Task {
    intervals: Array<[number, number]>;
    queries: number[];
}

function oracle(task: Task): number[][] {
    return task.queries.map((x) =>
        task.intervals
            .map((interval, index) => ({ interval, index }))
            .filter(({ interval }) => interval[0] <= x && x <= interval[1])
            .map(({ index }) => index)
            .sort((a, b) => a - b),
    );
}

describe("Interval Skip List", () => {
    const task = mod.defaultInput as Task;
    const frames = [...mod.run(task)];

    it("emits well-formed frames and references every pseudocode line", () => {
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("reports exactly the intervals that contain each query point", () => {
        const expected = oracle(task);
        const reported = frames
            .filter((frame) => frame.codeLineNumber === 7)
            .map((frame) => (frame.meta.hitList as number[]).slice().sort((a, b) => a - b));
        expect(reported).toEqual(expected);
    });

    it("handles the empty index", () => {
        const empty = [...mod.run({ intervals: [], queries: [3] })];
        const reported = empty.filter((frame) => frame.codeLineNumber === 7);
        expect(reported[reported.length - 1]?.meta.hitList).toEqual([]);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(task)]);
        const second = JSON.stringify([...mod.run(task)]);
        expect(first).toBe(second);
        const generator = mod.run(task);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
