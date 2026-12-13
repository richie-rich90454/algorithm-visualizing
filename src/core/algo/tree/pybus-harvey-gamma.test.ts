/**
 * pybus-harvey-gamma.test.ts – Age-sorted oracle, star closed form, scale
 * invariance, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./pybus-harvey-gamma";

interface Task {
    parentMap: Record<string, string | null>;
    ids: string[];
    branchLengths: Record<string, number>;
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
        }
    });
}

/** Independent oracle: recursive ages, then the LTT interval formula. */
function reference(task: Task): number {
    const children = new Map<string, string[]>(task.ids.map((id) => [id, []]));
    for (const id of task.ids) {
        const parent = task.parentMap[id] ?? null;
        if (parent !== null && children.has(parent)) {
            children.get(parent)?.push(id);
        }
    }
    const root = task.ids.find((id) => !task.parentMap[id]) ?? task.ids[0];
    const age = new Map<string, number>();
    const walk = (id: string): number => {
        const kids = children.get(id) ?? [];
        const value =
            kids.length === 0
                ? 0
                : Math.max(...kids.map((kid) => walk(kid) + (task.branchLengths[kid] ?? 1)));
        age.set(id, value);
        return value;
    };
    if (!root) {
        return 0;
    }
    walk(root);
    const tips = task.ids.filter((id) => (children.get(id) ?? []).length === 0).length;
    const internal = task.ids
        .filter((id) => (children.get(id) ?? []).length > 0)
        .map((id) => ({ id, age: age.get(id) ?? 0 }))
        .sort((a, b) => b.age - a.age || a.id.localeCompare(b.id));
    const g = new Array<number>(tips + 1).fill(0);
    let lineages = children.get(root)?.length ?? 1;
    let current = age.get(root) ?? 0;
    for (let i = 1; i < internal.length; i += 1) {
        const event = internal[i] as { id: string; age: number };
        g[lineages] = (g[lineages] ?? 0) + (current - event.age);
        lineages += Math.max(0, (children.get(event.id) ?? []).length - 1);
        current = event.age;
    }
    g[lineages] = (g[lineages] ?? 0) + current;
    let T = 0;
    for (let j = 2; j <= tips; j += 1) {
        T += j * (g[j] ?? 0);
    }
    if (tips < 3 || T === 0) {
        return 0;
    }
    let sum = 0;
    let running = 0;
    for (let i = 2; i <= tips - 1; i += 1) {
        running += i * (g[i] ?? 0);
        sum += running;
    }
    return (sum / (tips - 2) - T / 2) / (T * Math.sqrt(1 / (12 * (tips - 2))));
}

const star = (n: number): Task => {
    const ids = ["A", ...Array.from({ length: n }, (_, i) => `t${i}`)];
    const parentMap: Record<string, string | null> = { A: null };
    const branchLengths: Record<string, number> = {};
    for (let i = 0; i < n; i += 1) {
        parentMap[`t${i}`] = "A";
        branchLengths[`t${i}`] = 1;
    }
    return { parentMap, ids, branchLengths };
};

describe("Pybus-Harvey Gamma", () => {
    it("matches the age-sorted oracle on several trees", () => {
        const cases: Task[] = [
            mod.defaultInput as Task,
            star(4),
            star(6),
            {
                parentMap: { B: "A", C: "B", D: "C", E: "C", F: "D" },
                ids: ["A", "B", "C", "D", "E", "F"],
                branchLengths: { B: 1, C: 1, D: 2, E: 2, F: 2 },
            },
        ];
        for (const task of cases) {
            const frames = [...mod.run(task)];
            checkFrames(frames);
            expect(frames.at(-1)?.meta.gamma as number).toBeCloseTo(reference(task), 10);
        }
    });

    it("matches the star closed form and is scale invariant", () => {
        for (const n of [3, 4, 5, 6]) {
            const task = star(n);
            const expected = -Math.sqrt(3 * (n - 2));
            expect([...mod.run(task)].at(-1)?.meta.gamma as number).toBeCloseTo(expected, 10);
            const scaled: Task = {
                ...task,
                branchLengths: Object.fromEntries(
                    Object.entries(task.branchLengths).map(([id, length]) => [id, length * 5]),
                ),
            };
            expect([...mod.run(scaled)].at(-1)?.meta.gamma as number).toBeCloseTo(expected, 10);
        }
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
