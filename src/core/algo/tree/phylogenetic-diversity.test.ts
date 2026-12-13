/**
 * phylogenetic-diversity.test.ts – Root-path union oracle, monotonicity,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./phylogenetic-diversity";

interface Task {
    parentMap: Record<string, string | null>;
    ids: string[];
    branchLengths: Record<string, number>;
    taxa: string[];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

/** Independent oracle: union of root paths of the chosen tips. */
function reference(task: Task): number {
    const children = new Map<string, string[]>(task.ids.map((id) => [id, []]));
    for (const id of task.ids) {
        const parent = task.parentMap[id] ?? null;
        if (parent !== null) {
            children.get(parent)?.push(id);
        }
    }
    const tips = task.ids.filter((id) => (children.get(id) ?? []).length === 0);
    const used = new Set<string>();
    for (const tip of tips) {
        if (!task.taxa.includes(tip)) {
            continue;
        }
        let current = tip;
        while (task.parentMap[current]) {
            used.add(current);
            current = task.parentMap[current] as string;
        }
    }
    let total = 0;
    for (const id of used) {
        total += task.branchLengths[id] ?? 1;
    }
    return total;
}

describe("Phylogenetic Diversity", () => {
    it("matches the root-path union oracle on several trees", () => {
        const cases: Task[] = [
            mod.defaultInput as Task,
            {
                parentMap: { B: "A", C: "A", D: "B", E: "B" },
                ids: ["A", "B", "C", "D", "E"],
                branchLengths: { B: 2, C: 3, D: 4, E: 5 },
                taxa: ["D"],
            },
            {
                parentMap: { B: "A", C: "A", D: "B", E: "B" },
                ids: ["A", "B", "C", "D", "E"],
                branchLengths: { B: 2, C: 3, D: 4, E: 5 },
                taxa: [],
            },
            {
                parentMap: { B: "A", C: "A", D: "B", E: "B" },
                ids: ["A", "B", "C", "D", "E"],
                branchLengths: { B: 2, C: 3, D: 4, E: 5 },
                taxa: ["D", "E", "C"],
            },
        ];
        for (const task of cases) {
            const frames = [...mod.run(task)];
            checkFrames(frames);
            expect(frames.at(-1)?.meta.pd).toBe(reference(task));
        }
    });

    it("is monotone and equals total length for all tips", () => {
        const base: Task = {
            parentMap: { B: "A", C: "A", D: "B", E: "B" },
            ids: ["A", "B", "C", "D", "E"],
            branchLengths: { B: 2, C: 3, D: 4, E: 5 },
            taxa: [],
        };
        let previous = 0;
        const accumulated: string[] = [];
        for (const tip of ["D", "E", "C"]) {
            accumulated.push(tip);
            const next = [...mod.run({ ...base, taxa: accumulated })].at(-1)?.meta.pd as number;
            expect(next).toBeGreaterThanOrEqual(previous);
            previous = next;
        }
        const all = [...mod.run({ ...base, taxa: ["C", "D", "E"] })].at(-1)?.meta.pd as number;
        expect(all).toBe(14);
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
