import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./vamana-ann-search";

interface Task {
    points: number[][];
    query: number[];
    R: number;
    L: number;
    alpha: number;
    k: number;
}

function distance(a: number[], b: number[]): number {
    let sum = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
        const delta = (a[i] as number) - (b[i] as number);
        sum += delta * delta;
    }
    return Math.sqrt(sum);
}

function collect(task: unknown): VisualFrame[] {
    return [...mod.run(task)];
}

/** Independent oracle: brute-force k nearest distances. */
function exactKnn(points: number[][], query: number[], k: number): number[] {
    return points
        .map((point) => distance(point, query))
        .sort((a, b) => a - b)
        .slice(0, k);
}

describe("Vamana Graph ANN Search", () => {
    it("returns exactly k valid distinct neighbors on the default task", () => {
        const task = mod.defaultInput as Task;
        const last = collect(mod.defaultInput).at(-1) as VisualFrame;
        const answer = String(last.meta["answer"])
            .split(",")
            .filter((entry) => entry.length > 0)
            .map(Number);
        expect(answer.length).toBe(task.k);
        expect(new Set(answer).size).toBe(task.k);
        for (const node of answer) {
            expect(node).toBeGreaterThanOrEqual(0);
            expect(node).toBeLessThan(task.points.length);
        }
    });

    it("matches the exact k-NN oracle when the beam is wide enough", () => {
        const task = mod.defaultInput as Task;
        const wide: Task = { ...task, L: task.points.length };
        const queries = [
            task.query,
            [0.2, 0.3],
            [5.7, 5.4],
            [2.5, 2.5],
            [9, 9],
        ];
        for (const query of queries) {
            const last = collect({ ...wide, query }).at(-1) as VisualFrame;
            const answer = String(last.meta["answer"])
                .split(",")
                .filter((entry) => entry.length > 0)
                .map(Number);
            const got = answer.map((node) => distance(task.points[node] as number[], query)).sort((a, b) => a - b);
            const expected = exactKnn(task.points, query, task.k);
            expect(got.length).toBe(expected.length);
            got.forEach((value, index) => {
                expect(value).toBeCloseTo(expected[index] as number, 6);
            });
        }
    });

    it("keeps every node's out-degree at most R", () => {
        const task = mod.defaultInput as Task;
        const last = collect(mod.defaultInput).at(-1) as VisualFrame;
        const outDegree = new Map<number, number>();
        for (const edge of last.edges) {
            const from = Number(edge.sourceId.replace("node-s", ""));
            outDegree.set(from, (outDegree.get(from) ?? 0) + 1);
        }
        for (const degree of outDegree.values()) {
            expect(degree).toBeLessThanOrEqual(task.R);
        }
    });

    it("emits well-formed graph frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(6);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBe(8);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.layout).toBe("graph");
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
                expect(entity.id).toMatch(/^node-s\d+$/);
            }
            for (const edge of frame.edges) {
                expect(edge.sourceId).toMatch(/^node-s\d+$/);
                expect(edge.targetId).toMatch(/^node-s\d+$/);
                expect(edge.directed).toBe(true);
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

    it("terminates with a bounded number of frames", () => {
        expect(collect(mod.defaultInput).length).toBeLessThan(500);
    });
});
