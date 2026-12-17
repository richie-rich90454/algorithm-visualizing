/**
 * threshold-algorithm.test.ts - Brute-force top-k oracle, threshold
 * soundness, monotonicity, frame shape, line coverage, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./threshold-algorithm";
import type { VisualFrame } from "@/types";

interface Entry {
    id: string;
    score: number;
}

interface Input {
    k: number;
    lists: Entry[][];
}

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Brute force: union all objects, sum every source, sort, take k. */
function brute(lists: Entry[][], k: number): Array<{ id: string; score: number }> {
    const ids = [...new Set(lists.flatMap((list) => list.map((entry) => entry.id)))];
    const totals = ids.map((id) => ({
        id,
        score: lists.reduce(
            (sum, list) => sum + (list.find((entry) => entry.id === id)?.score ?? 0),
            0,
        ),
    }));
    return totals.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, k);
}

function checkFrames(frames: VisualFrame[], lists: Entry[][]): void {
    const cells = lists.reduce((sum, list) => sum + list.length, 0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(cells);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(Number(frame.meta["threshold"])).toBeGreaterThanOrEqual(0);
    });
}

describe("Threshold algorithm", () => {
    const input = mod.defaultInput as Input;

    it("returns exactly the brute-force top-k", () => {
        const final = drain(input).at(-1)!;
        const expected = brute(input.lists, input.k).map((entry) => `${entry.id}:${entry.score}`);
        expect(final.meta["topk"]).toEqual(expected);
    });

    it("stops only when the threshold certifies the answer", () => {
        const frames = drain(input);
        const final = frames.at(-1)!;
        const threshold = Number(final.meta["threshold"]);
        const topk = (final.meta["topk"] as string[]).map((entry) => entry.split(":")[0]);

        const ids = [...new Set(input.lists.flatMap((list) => list.map((entry) => entry.id)))];
        const totals = ids.map((id) => ({
            id,
            score: input.lists.reduce(
                (sum, list) => sum + (list.find((entry) => entry.id === id)?.score ?? 0),
                0,
            ),
        }));
        const outside = totals.filter((entry) => !topk.includes(entry.id));
        for (const entry of outside) expect(entry.score).toBeLessThanOrEqual(threshold);
        const best = totals
            .filter((entry) => topk.includes(entry.id))
            .reduce((min, entry) => Math.min(min, entry.score), Number.POSITIVE_INFINITY);
        expect(best).toBeGreaterThanOrEqual(threshold);
    });

    it("never increases the threshold", () => {
        const values = drain(input).map((frame) => Number(frame.meta["threshold"]));
        for (let index = 1; index < values.length; index += 1) {
            expect(values[index]).toBeLessThanOrEqual(values[index - 1]!);
        }
    });

    it("handles ragged lists, missing objects, and k larger than the data", () => {
        const cases: Input[] = [
            {
                k: 1,
                lists: [
                    [{ id: "X", score: 5 }],
                    [
                        { id: "Y", score: 4 },
                        { id: "X", score: 2 },
                    ],
                ],
            },
            {
                k: 5,
                lists: [
                    [
                        { id: "P", score: 3 },
                        { id: "Q", score: 1 },
                    ],
                    [{ id: "Q", score: 4 }],
                ],
            },
            {
                k: 2,
                lists: [
                    [
                        { id: "M", score: 2 },
                        { id: "N", score: 2 },
                    ],
                    [
                        { id: "N", score: 1 },
                        { id: "M", score: 1 },
                    ],
                ],
            },
        ];
        for (const testCase of cases) {
            const final = drain(testCase).at(-1)!;
            expect(final.meta["topk"]).toEqual(
                brute(testCase.lists, testCase.k).map((entry) => `${entry.id}:${entry.score}`),
            );
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(input);
        checkFrames(frames, input.lists);
        const seen = new Set(frames.map((frame) => frame.codeLineNumber));
        expect([...seen].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(
            (mod.pseudocode ?? []).map((_, i) => i),
        );
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain(input))).toBe(JSON.stringify(drain(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
