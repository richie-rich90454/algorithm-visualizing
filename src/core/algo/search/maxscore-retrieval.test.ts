import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./maxscore-retrieval";

interface Task {
    documents: number;
    postings: number[][][];
    k: number;
}

function collect(task: unknown): VisualFrame[] {
    return [...mod.run(task)];
}

/** Independent oracle: sum every posting per document, then rank matching docs. */
function oracle(task: Task): string[] {
    const totals = new Array<number>(task.documents).fill(0);
    const seen = new Set<number>();
    for (const list of task.postings) {
        for (const [doc, score] of list) {
            totals[doc] = (totals[doc] ?? 0) + (score ?? 0);
            seen.add(doc);
        }
    }
    return totals
        .map((score, doc) => ({ doc, score }))
        .filter((entry) => seen.has(entry.doc))
        .sort((a, b) => b.score - a.score || a.doc - b.doc)
        .slice(0, task.k)
        .map((entry) => `${entry.doc}:${entry.score}`);
}

function taskOf(input: unknown): Task {
    return input as Task;
}

describe("MaxScore Top-k Retrieval", () => {
    it("matches the exhaustive oracle on the default task", () => {
        const task = taskOf(mod.defaultInput);
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1] as VisualFrame;
        expect(last.meta["topK"]).toEqual(oracle(task));
    });

    it("matches the oracle on seeded random posting lists", () => {
        let seed = 987654;
        const next = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 120; trial += 1) {
            const documents = 3 + (next() % 8);
            const terms = 1 + (next() % 5);
            const k = 1 + (next() % 3);
            const postings: number[][][] = [];
            for (let t = 0; t < terms; t += 1) {
                const list: number[][] = [];
                for (let doc = 0; doc < documents; doc += 1) {
                    if (next() % 3 === 0) {
                        list.push([doc, 1 + (next() % 9)]);
                    }
                }
                postings.push(list);
            }
            const task: Task = { documents, postings, k };
            const frames = collect(task);
            const last = frames[frames.length - 1] as VisualFrame;
            expect(last.meta["topK"], `trial ${trial}: ${JSON.stringify(task)}`).toEqual(
                oracle(task),
            );
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(5);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBe(8);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.layout).toBe("array");
            expect(Array.isArray(frame.meta["topK"])).toBe(true);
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

    it("actually prunes at least one candidate", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.some((frame) => frame.codeLineNumber === 5)).toBe(true);
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });

    it("terminates with a bounded number of frames", () => {
        expect(collect(mod.defaultInput).length).toBeLessThan(1000);
    });
});
