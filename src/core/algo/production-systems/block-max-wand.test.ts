/**
 * block-max-wand.test.ts - Exhaustive-scoring oracle, top-k and threshold
 * invariants, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./block-max-wand";
import type { VisualFrame } from "@/types";

interface TermInput {
    name?: string;
    postings?: number[][];
}

interface WandInput {
    terms?: TermInput[];
    k?: number;
    blockSize?: number;
}

/** Independent exhaustive scoring of the same OR query. */
function oracle(input: WandInput): Array<{ doc: number; score: number }> {
    const terms = input.terms ?? [];
    const k = Math.max(1, Math.min(10, Math.floor(Number(input.k) || 3)));
    const scores = new Map<number, number>();
    for (const term of terms) {
        for (const [rawDoc, rawScore] of term.postings ?? []) {
            const doc = Math.max(0, Math.floor(Number(rawDoc) || 0));
            const score = Math.max(0, Number(rawScore) || 0);
            scores.set(doc, (scores.get(doc) ?? 0) + score);
        }
    }
    return [...scores.entries()]
        .map(([doc, score]) => ({ doc, score }))
        .sort((a, b) => b.score - a.score || a.doc - b.doc)
        .slice(0, k);
}

function topK(meta: VisualFrame["meta"]): Array<{ doc: number; score: number }> {
    const raw = meta["topK"];
    return Array.isArray(raw)
        ? raw.map((row) => ({
              doc: Number((row as number[])[0]),
              score: Number((row as number[])[1]),
          }))
        : [];
}

function checkFrames(frames: VisualFrame[], input: WandInput): void {
    expect(frames.length).toBeGreaterThan(2);
    const rows = (input.terms ?? []).length + 1;
    const cols = Number(frames[0]?.meta["cols"]);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(rows);
        expect(frame.entities.length).toBe(rows * cols);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const heap = topK(frame.meta);
        expect(heap.length).toBeLessThanOrEqual(Number(frame.meta["k"]));
        for (let i = 1; i < heap.length; i += 1) {
            const previous = heap[i - 1]!;
            const current = heap[i]!;
            expect(
                previous.score > current.score ||
                    (previous.score === current.score && previous.doc < current.doc),
            ).toBe(true);
        }
    });
}

describe("Block-Max WAND", () => {
    it("returns exactly the exhaustive top-k on the default query", () => {
        const input = mod.defaultInput as WandInput;
        const frames = [...mod.run(input)];
        checkFrames(frames, input);
        const expected = oracle(input);
        const final = topK(frames[frames.length - 1]!.meta);
        expect(final).toEqual(expected);
    });

    it("matches exhaustive scoring across varied queries", () => {
        const cases: WandInput[] = [
            {
                terms: [
                    {
                        name: "a",
                        postings: [
                            [0, 5],
                            [3, 2],
                        ],
                    },
                ],
                k: 2,
                blockSize: 1,
            },
            {
                terms: [
                    {
                        name: "a",
                        postings: [
                            [0, 1],
                            [1, 9],
                            [2, 1],
                            [5, 4],
                        ],
                    },
                    {
                        name: "b",
                        postings: [
                            [0, 8],
                            [2, 2],
                            [4, 7],
                            [5, 1],
                        ],
                    },
                    {
                        name: "c",
                        postings: [
                            [1, 3],
                            [2, 6],
                            [3, 5],
                            [5, 2],
                        ],
                    },
                ],
                k: 3,
                blockSize: 3,
            },
            {
                terms: [
                    {
                        name: "x",
                        postings: [
                            [10, 2],
                            [20, 2],
                            [30, 2],
                        ],
                    },
                    {
                        name: "y",
                        postings: [
                            [15, 1],
                            [20, 5],
                            [25, 1],
                        ],
                    },
                ],
                k: 5,
                blockSize: 2,
            },
            {
                terms: [
                    {
                        name: "dup",
                        postings: [
                            [1, 2],
                            [1, 3],
                            [2, 1],
                        ],
                    },
                    { name: "z", postings: [[2, 4]] },
                ],
                k: 1,
                blockSize: 2,
            },
        ];
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames, testCase);
            expect(topK(frames[frames.length - 1]!.meta)).toEqual(oracle(testCase));
        }
    });

    it("keeps every heap score exact and the threshold below the true k-th score", () => {
        const input = mod.defaultInput as WandInput;
        const frames = [...mod.run(input)];
        const all = oracle({ ...input, k: 10 });
        const byDoc = new Map(all.map((entry) => [entry.doc, entry.score]));
        const k = Number(frames[0]?.meta["k"]);
        const kth = oracle(input)[k - 1]?.score ?? 0;
        for (const frame of frames) {
            for (const entry of topK(frame.meta)) {
                expect(entry.score).toBe(byDoc.get(entry.doc));
            }
            expect(Number(frame.meta["threshold"])).toBeLessThanOrEqual(kth);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
