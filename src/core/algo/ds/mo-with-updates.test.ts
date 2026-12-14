/**
 * mo-with-updates.test.ts - Independent replay oracle, frame contract,
 * pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./mo-with-updates";

type Update = [number, number];
type Query = [number, number, number];

function oracle(array: number[], updates: Update[], queries: Query[]): number[] {
    return queries.map(([l, r, t]) => {
        const replay = [...array];
        for (let k = 0; k < t; k += 1) {
            const [position, value] = updates[k]!;
            replay[position] = value;
        }
        return new Set(replay.slice(l, r + 1)).size;
    });
}

function finalFrame(input: unknown) {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]!;
}

describe("Mo's Algorithm with Updates", () => {
    const input = mod.defaultInput as {
        array: number[];
        updates: Update[];
        queries: Query[];
    };

    it("answers every query like a direct replay", () => {
        const last = finalFrame(input);
        expect(last.meta["answers"]).toEqual(oracle(input.array, input.updates, input.queries));
    });

    it("handles a different array with overlapping updates", () => {
        const alternate = {
            array: [4, 4, 1, 2, 3],
            updates: [
                [1, 1],
                [3, 4],
                [0, 2],
            ] as Update[],
            queries: [
                [0, 4, 0],
                [1, 3, 2],
                [0, 0, 3],
                [2, 4, 1],
            ] as Query[],
        };
        const last = finalFrame(alternate);
        expect(last.meta["answers"]).toEqual(
            oracle(alternate.array, alternate.updates, alternate.queries),
        );
    });

    it("emits well-formed frames and uses every pseudocode line", () => {
        const frames = [...mod.run(input)];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(typeof frame.meta).toBe("object");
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

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
