/**
 * marriage-before-conquest-search.test.ts – Behavioral tests for
 * Marriage-Before-Conquest predecessor search.
 */
import { describe, expect, it } from "vitest";
import mod from "./marriage-before-conquest-search";

interface Task {
    keys: number[];
    queries: number[];
}

const collect = (input: unknown) => [...mod.run(input)];

const tasks: Task[] = [
    { keys: [2, 5, 8, 12, 16, 23, 38, 56, 72, 91], queries: [4, 12, 17, 55, 92] },
    { keys: [1, 3, 5], queries: [0, 1, 2, 3, 4, 5, 6] },
    { keys: [], queries: [1, 2] },
    { keys: [2, 2, 4], queries: [2, 3] },
    { keys: [7], queries: [] },
];

/** Independent oracle: scan each key once per query. */
function oracle({ keys, queries }: Task): number[] {
    const sortedKeys = [...keys].sort((a, b) => a - b);
    return [...queries]
        .sort((a, b) => a - b)
        .map((query) => {
            let best = -1;
            sortedKeys.forEach((key, index) => {
                if (key <= query) best = index;
            });
            return best;
        });
}

describe("Marriage-Before-Conquest Search", () => {
    it("matches an independent predecessor oracle", () => {
        for (const task of tasks) {
            const frames = collect(task);
            const last = frames[frames.length - 1];
            expect(last).toBeDefined();
            expect(last?.meta.predecessors).toEqual(oracle(task));
        }
    });

    it("emits well-shaped frames with in-range pseudocode indices", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frameData, index) => {
            expect(frameData.stepNumber).toBe(index);
            expect(Array.isArray(frameData.entities)).toBe(true);
            expect(Array.isArray(frameData.edges)).toBe(true);
            expect(frameData.layout).toBe("array");
            expect(typeof frameData.description).toBe("string");
            expect(frameData.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frameData.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            for (const entity of frameData.entities) {
                expect(entity.type).toBe("bar");
                expect(typeof entity.id).toBe("string");
                expect(typeof entity.state).toBe("string");
            }
        });
    });

    it("terminates after a finite number of frames", () => {
        for (const task of tasks) {
            const frames = collect(task);
            expect(frames.length).toBeGreaterThan(0);
            expect(frames.length).toBeLessThan(1000);
        }
    });

    it("is deterministic across runs", () => {
        for (const task of tasks) {
            expect(JSON.stringify(collect(task))).toBe(JSON.stringify(collect(task)));
        }
    });

    it("references every pseudocode line at least once on the default input", () => {
        const used = new Set(
            collect(mod.defaultInput).map((frameData) => frameData.codeLineNumber),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });
});
