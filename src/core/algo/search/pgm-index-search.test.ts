import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./pgm-index-search";

interface Task {
    keys: number[];
    query: number;
    epsilon: number;
}

function collect(task: unknown): VisualFrame[] {
    return [...mod.run(task)];
}

function oracle(keys: number[], query: number): number {
    return keys.indexOf(query);
}

describe("PGM-Index Search", () => {
    it("finds the default query", () => {
        const task = mod.defaultInput as Task;
        const last = collect(mod.defaultInput).at(-1) as VisualFrame;
        expect(last.meta["result"]).toBe(oracle(task.keys, task.query));
    });

    it("never misses a stored key on seeded random arrays, and reports absent keys", () => {
        let seed = 13579;
        const next = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 150; trial += 1) {
            const n = 1 + (next() % 40);
            const keys = Array.from({ length: n }, () => next() % 50).sort((a, b) => a - b);
            const epsilon = next() % 6;
            const query = trial % 4 === 0 ? 100 + (next() % 10) : next() % 50;
            const last = collect({ keys, query, epsilon }).at(-1) as VisualFrame;
            const result = Number(last.meta["result"]);
            if (keys.includes(query)) {
                expect(
                    result,
                    `trial ${trial}: ${JSON.stringify({ keys, query, epsilon })}`,
                ).toBeGreaterThanOrEqual(0);
                expect(keys[result]).toBe(query);
            } else {
                expect(result, `trial ${trial}: ${JSON.stringify({ keys, query, epsilon })}`).toBe(
                    -1,
                );
            }
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(4);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBe(16);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.layout).toBe("array");
            for (const entity of frame.entities) {
                expect(entity.type).toBe("bar");
                expect(entity.id).toMatch(/^bar-\d+$/);
            }
            if (frame.codeLineNumber !== undefined) referenced.add(frame.codeLineNumber);
        });
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line), `pseudocode line ${line} is never referenced`).toBe(true);
        }
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });

    it("handles a single key", () => {
        const last = collect({ keys: [5], query: 5, epsilon: 2 }).at(-1) as VisualFrame;
        expect(last.meta["result"]).toBe(0);
    });

    it("terminates with a bounded number of frames", () => {
        expect(collect(mod.defaultInput).length).toBeLessThan(500);
    });
});
