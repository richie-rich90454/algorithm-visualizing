/**
 * rao-quadratic-entropy.test.ts – Independent path-distance oracle, closed
 * forms, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./rao-quadratic-entropy";

interface Task {
    parentMap: Record<string, string | null>;
    ids: string[];
    branchLengths: Record<string, number>;
    abundances: Record<string, number>;
}

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const entity of frame.entities) {
            expect(VALID.has(entity.state)).toBe(true);
        }
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(VALID.has(edge.state)).toBe(true);
        }
    });
}

/** Independent oracle: weighted BFS from every tip, then the double sum. */
function reference(task: Task): number {
    const adjacency = new Map<string, Array<[string, number]>>(task.ids.map((id) => [id, []]));
    for (const id of task.ids) {
        const parent = task.parentMap[id] ?? null;
        if (parent !== null) {
            const length = task.branchLengths[id] ?? 1;
            adjacency.get(id)?.push([parent, length]);
            adjacency.get(parent)?.push([id, length]);
        }
    }
    const childrenOf = (id: string): number =>
        task.ids.filter((other) => task.parentMap[other] === id).length;
    const tips = task.ids.filter((id) => childrenOf(id) === 0);
    const raw = tips.map((id) => Math.max(0, task.abundances[id] ?? 0));
    const total = raw.reduce((sum, value) => sum + value, 0);
    const p = new Map(tips.map((id, index) => [id, total === 0 ? 0 : (raw[index] as number) / total]));

    const distance = (source: string, target: string): number => {
        const dist = new Map<string, number>([[source, 0]]);
        const queue = [source];
        for (let i = 0; i < queue.length; i += 1) {
            const u = queue[i] as string;
            if (u === target) {
                break;
            }
            for (const [v, w] of adjacency.get(u) ?? []) {
                if (!dist.has(v)) {
                    dist.set(v, (dist.get(u) ?? 0) + w);
                    queue.push(v);
                }
            }
        }
        return dist.get(target) ?? 0;
    };

    let q = 0;
    for (const i of tips) {
        for (const j of tips) {
            q += (p.get(i) ?? 0) * (p.get(j) ?? 0) * distance(i, j);
        }
    }
    return q;
}

describe("Rao's Quadratic Entropy", () => {
    it("matches the path-distance oracle on several trees", () => {
        const cases: Task[] = [
            mod.defaultInput as Task,
            {
                parentMap: { B: "A", C: "A", D: "B" },
                ids: ["A", "B", "C", "D"],
                branchLengths: { B: 2, C: 3, D: 4 },
                abundances: { C: 1, D: 3 },
            },
            {
                parentMap: { B: "A", C: "B", D: "C" },
                ids: ["A", "B", "C", "D"],
                branchLengths: { B: 1, C: 1, D: 1 },
                abundances: { D: 5 },
            },
        ];
        for (const task of cases) {
            const frames = [...mod.run(task)];
            checkFrames(frames);
            expect(frames.at(-1)?.meta.rao).toBeCloseTo(reference(task), 10);
        }
    });

    it("matches closed forms for two taxa and a single taxon", () => {
        const two: Task = {
            parentMap: { B: "A", C: "A" },
            ids: ["A", "B", "C"],
            branchLengths: { B: 2, C: 2 },
            abundances: { B: 1, C: 1 },
        };
        expect([...mod.run(two)].at(-1)?.meta.rao).toBeCloseTo(2, 10);
        const one: Task = {
            parentMap: {},
            ids: ["A"],
            branchLengths: {},
            abundances: { A: 7 },
        };
        expect([...mod.run(one)].at(-1)?.meta.rao).toBe(0);
    });

    it("references every pseudocode line", () => {
        const referenced = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("handles an empty tree, terminates, and is deterministic", () => {
        checkFrames([...mod.run({ parentMap: {}, ids: [] })]);
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(200);
    });
});
