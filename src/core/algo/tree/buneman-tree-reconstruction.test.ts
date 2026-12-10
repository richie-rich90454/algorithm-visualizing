/**
 * buneman-tree-reconstruction.test.ts - Independent distance oracle, four-point
 * detection, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./buneman-tree-reconstruction";
import type { VisualFrame } from "@/types";

type Input = { labels: string[]; matrix: number[][] };

function checkFrames(frames: VisualFrame[], expectCoverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    if (!expectCoverage) return;
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

/** Recover leaf-to-leaf distances from the edges drawn in the final frame. */
function distancesFromFrames(frames: VisualFrame[], labels: string[]): number[][] {
    const last = frames[frames.length - 1];
    expect(last).toBeDefined();
    const adjacency = new Map<string, Array<[string, number]>>();
    for (const edge of last?.edges ?? []) {
        const length = Number(edge.label);
        const forward = adjacency.get(edge.sourceId) ?? [];
        forward.push([edge.targetId, length]);
        adjacency.set(edge.sourceId, forward);
        const backward = adjacency.get(edge.targetId) ?? [];
        backward.push([edge.sourceId, length]);
        adjacency.set(edge.targetId, backward);
    }
    const out: number[][] = [];
    for (const from of labels) {
        const dist = new Map<string, number>([[`node-${from}`, 0]]);
        const queue = [`node-${from}`];
        while (queue.length > 0) {
            const current = queue.shift();
            if (current === undefined) continue;
            for (const [next, weight] of adjacency.get(current) ?? []) {
                if (!dist.has(next)) {
                    dist.set(next, (dist.get(current) ?? 0) + weight);
                    queue.push(next);
                }
            }
        }
        out.push(labels.map((to) => dist.get(`node-${to}`) ?? Number.NaN));
    }
    return out;
}

function expectSameMatrix(actual: number[][], expected: number[][]): void {
    for (let a = 0; a < expected.length; a += 1) {
        for (let b = 0; b < (expected[a]?.length ?? 0); b += 1) {
            expect(actual[a]?.[b] ?? Number.NaN).toBeCloseTo(expected[a]?.[b] ?? Number.NaN, 6);
        }
    }
}

/** Build an additive matrix from a weighted tree, independent of the module. */
function matrixFromTree(
    labels: string[],
    parentMap: Record<string, string | null>,
    weight: Record<string, number>,
): number[][] {
    const adjacency = new Map<string, Array<[string, number]>>();
    for (const [child, parent] of Object.entries(parentMap)) {
        if (parent === null) continue;
        const w = weight[child] ?? 1;
        const forward = adjacency.get(child) ?? [];
        forward.push([parent, w]);
        adjacency.set(child, forward);
        const backward = adjacency.get(parent) ?? [];
        backward.push([child, w]);
        adjacency.set(parent, backward);
    }
    return labels.map((from) => {
        const dist = new Map<string, number>([[from, 0]]);
        const queue = [from];
        while (queue.length > 0) {
            const current = queue.shift();
            if (current === undefined) continue;
            for (const [next, w] of adjacency.get(current) ?? []) {
                if (!dist.has(next)) {
                    dist.set(next, (dist.get(current) ?? 0) + w);
                    queue.push(next);
                }
            }
        }
        return labels.map((to) => dist.get(to) ?? Number.NaN);
    });
}

const CASES: Input[] = [
    {
        labels: ["P", "Q", "R", "S"],
        matrix: matrixFromTree(
            ["P", "Q", "R", "S"],
            { P: "O", Q: "O", R: "O", S: "O" },
            { P: 1, Q: 2, R: 3, S: 4 },
        ),
    },
    {
        labels: ["A", "B", "C", "D", "E"],
        matrix: [
            [0, 2, 4, 5, 5],
            [2, 0, 4, 5, 5],
            [4, 4, 0, 3, 3],
            [5, 5, 3, 0, 2],
            [5, 5, 3, 2, 0],
        ],
    },
    {
        labels: ["u", "v", "w", "x", "y", "z"],
        matrix: matrixFromTree(
            ["u", "v", "w", "x", "y", "z"],
            { u: "U", v: "U", U: "M", w: "M", M: "N", x: "N", y: "N", z: "N" },
            { u: 1, v: 2, U: 3, w: 1, M: 2, x: 1, y: 4, z: 2 },
        ),
    },
];

describe("Buneman Tree Reconstruction", () => {
    it("rebuilds every additive matrix exactly", () => {
        for (const input of CASES) {
            const frames = [...mod.run(input)];
            checkFrames(frames);
            expect(frames[frames.length - 1]?.meta["additive"]).toBe(true);
            expectSameMatrix(distancesFromFrames(frames, input.labels), input.matrix);
        }
    });

    it("flags a matrix that violates the four-point condition", () => {
        const broken: Input = {
            labels: ["A", "B", "C", "D"],
            matrix: [
                [0, 1, 2, 3],
                [1, 0, 2, 2],
                [2, 2, 0, 3],
                [3, 2, 3, 0],
            ],
        };
        const frames = [...mod.run(broken)];
        checkFrames(frames);
        expect(frames[frames.length - 1]?.meta["additive"]).toBe(false);
        expect(Number(frames[frames.length - 1]?.meta["maxError"])).toBeGreaterThan(0);
    });

    it("handles empty and single-leaf input without throwing", () => {
        const empty = [...mod.run({ labels: [], matrix: [] })];
        checkFrames(empty, false);
        const single = [...mod.run({ labels: ["A"], matrix: [[0]] })];
        checkFrames(single, false);
        expect(single[single.length - 1]?.entities.length).toBe(1);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
