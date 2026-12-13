/**
 * unifrac-distance.test.ts – Independent descendant-label oracle, symmetry,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./unifrac-distance";

interface Task {
    parentMap: Record<string, string | null>;
    ids: string[];
    branchLengths: Record<string, number>;
    sampleA: string[];
    sampleB: string[];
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

/** Independent oracle: collect descendant tips by DFS for every branch. */
function reference(task: Task): number {
    const children = new Map<string, string[]>(task.ids.map((id) => [id, []]));
    for (const id of task.ids) {
        const parent = task.parentMap[id] ?? null;
        if (parent !== null && children.has(parent)) {
            children.get(parent)?.push(id);
        }
    }
    const tips = new Map<string, { a: boolean; b: boolean }>();
    for (const id of task.ids) {
        if ((children.get(id) ?? []).length > 0) {
            continue;
        }
        tips.set(id, { a: task.sampleA.includes(id), b: task.sampleB.includes(id) });
    }
    const below = new Map<string, { a: boolean; b: boolean }>();
    const walk = (id: string): { a: boolean; b: boolean } => {
        const own = tips.get(id) ?? { a: false, b: false };
        const result = { a: own.a, b: own.b };
        for (const kid of children.get(id) ?? []) {
            const sub = walk(kid);
            result.a = result.a || sub.a;
            result.b = result.b || sub.b;
        }
        below.set(id, result);
        return result;
    };
    const root = task.ids.find((id) => !task.parentMap[id]) ?? task.ids[0];
    if (root) {
        walk(root);
    }
    let unique = 0;
    let union = 0;
    for (const id of task.ids) {
        if (!task.parentMap[id]) {
            continue;
        }
        const label = below.get(id) ?? { a: false, b: false };
        const length = task.branchLengths[id] ?? 1;
        if (label.a || label.b) {
            union += length;
        }
        if (label.a !== label.b) {
            unique += length;
        }
    }
    return union === 0 ? 0 : unique / union;
}

describe("UniFrac Distance", () => {
    it("matches the descendant-label oracle on several trees", () => {
        const cases: Task[] = [
            mod.defaultInput as Task,
            {
                parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "C" },
                ids: ["A", "B", "C", "D", "E", "F", "G"],
                branchLengths: { B: 1, C: 2, D: 1, E: 1, F: 1, G: 1 },
                sampleA: ["D", "E", "F"],
                sampleB: ["G"],
            },
            {
                parentMap: { B: "A", C: "B", D: "C" },
                ids: ["A", "B", "C", "D"],
                branchLengths: { B: 3, C: 2, D: 4 },
                sampleA: ["D"],
                sampleB: ["D"],
            },
            {
                parentMap: { B: "A", C: "A" },
                ids: ["A", "B", "C"],
                branchLengths: { B: 1, C: 1 },
                sampleA: ["B", "C"],
                sampleB: [],
            },
        ];
        for (const task of cases) {
            const frames = [...mod.run(task)];
            checkFrames(frames);
            expect(frames.at(-1)?.meta.unifrac).toBeCloseTo(reference(task), 10);
            expect(frames.at(-1)?.meta.unifrac as number).toBeGreaterThanOrEqual(0);
            expect(frames.at(-1)?.meta.unifrac as number).toBeLessThanOrEqual(1);
        }
    });

    it("is symmetric in the two samples", () => {
        const task = mod.defaultInput as Task;
        const swapped: Task = { ...task, sampleA: task.sampleB, sampleB: task.sampleA };
        expect([...mod.run(task)].at(-1)?.meta.unifrac).toBeCloseTo(
            [...mod.run(swapped)].at(-1)?.meta.unifrac as number,
            10,
        );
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
