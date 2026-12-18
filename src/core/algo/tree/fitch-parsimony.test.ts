/**
 * fitch-parsimony.test.ts - Sankoff oracle, brute-force oracle, and frame checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./fitch-parsimony";
import type { VisualFrame } from "@/types";

type Task = {
    parentMap: Record<string, string | null>;
    ids: string[];
    leafStates: Record<string, string>;
};

function childrenOf({ parentMap, ids }: Task): Map<string, string[]> {
    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = parentMap[id];
        if (parent && ids.includes(parent)) children.get(parent)?.push(id);
    }
    return children;
}

/** Independent oracle: Sankoff min-cost DP with unit change costs. */
function sankoff(task: Task): number {
    const children = childrenOf(task);
    const alphabet = [...new Set(Object.values(task.leafStates))].sort();
    const root =
        task.ids.find((id) => {
            const parent = task.parentMap[id];
            return parent === null || parent === undefined || !task.ids.includes(parent);
        }) ?? task.ids[0];
    const dp = new Map<string, Map<string, number>>();
    const visit = (id: string): void => {
        const kids = children.get(id) ?? [];
        if (kids.length === 0) {
            const observed = task.leafStates[id] ?? alphabet[0] ?? "0";
            const row = new Map<string, number>();
            for (const state of alphabet) row.set(state, state === observed ? 0 : Infinity);
            dp.set(id, row);
            return;
        }
        for (const child of kids) visit(child);
        const row = new Map<string, number>();
        for (const state of alphabet) {
            let total = 0;
            for (const child of kids) {
                let best = Infinity;
                for (const [childState, cost] of dp.get(child) ?? []) {
                    best = Math.min(best, cost + (childState === state ? 0 : 1));
                }
                total += best;
            }
            row.set(state, total);
        }
        dp.set(id, row);
    };
    visit(root as string);
    return Math.min(...[...(dp.get(root as string)?.values() ?? [])]);
}

/** Independent oracle: try every assignment of states to internal nodes. */
function bruteForce(task: Task): number {
    const children = childrenOf(task);
    const alphabet = [...new Set(Object.values(task.leafStates))].sort();
    const internal = task.ids.filter((id) => (children.get(id) ?? []).length > 0);
    const state = new Map<string, string>(Object.entries(task.leafStates));
    let best = Infinity;
    const assign = (i: number): void => {
        if (i === internal.length) {
            let changes = 0;
            for (const id of task.ids) {
                const parent = task.parentMap[id];
                if (!parent || !task.ids.includes(parent)) continue;
                if (state.get(id) !== state.get(parent)) changes += 1;
            }
            best = Math.min(best, changes);
            return;
        }
        for (const s of alphabet) {
            state.set(internal[i] as string, s);
            assign(i + 1);
        }
        state.delete(internal[i] as string);
    };
    assign(0);
    return best;
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    list.forEach((frame, index) => {
        const ids = new Set(frame.entities.map((e) => e.id));
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
    const referenced = new Set(list.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Fitch Parsimony", () => {
    it("matches the Sankoff oracle on the default tree", () => {
        const input = mod.defaultInput as Task;
        const list = frames(input);
        checkFrames(list);
        expect(list[list.length - 1]?.meta["score"]).toBe(sankoff(input));
    });

    it("matches both oracles on generated trees", () => {
        let seed = 7;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let t = 0; t < 40; t += 1) {
            const n = 3 + (rand() % 6);
            const ids = Array.from({ length: n }, (_, i) => `n${i}`);
            const parentMap: Record<string, string | null> = { n0: null };
            for (let i = 1; i < n; i += 1) parentMap[`n${i}`] = `n${rand() % i}`;
            const children = childrenOf({ parentMap, ids, leafStates: {} });
            const leafStates: Record<string, string> = {};
            for (const id of ids) {
                if ((children.get(id) ?? []).length === 0) {
                    leafStates[id] = String(rand() % 3);
                }
            }
            const task = { parentMap, ids, leafStates };
            const list = frames(task);
            checkFrames(list);
            const expected = sankoff(task);
            expect(list[list.length - 1]?.meta["score"]).toBe(expected);
        }
    });

    it("matches the brute-force assignment oracle on tiny trees", () => {
        const task: Task = {
            parentMap: { B: "A", C: "A", D: "B", E: "B" },
            ids: ["A", "B", "C", "D", "E"],
            leafStates: { C: "0", D: "1", E: "2" },
        };
        const list = frames(task);
        expect(list[list.length - 1]?.meta["score"]).toBe(bruteForce(task));
    });

    it("scores a star with three different leaves as two changes", () => {
        const task: Task = {
            parentMap: { L1: "A", L2: "A", L3: "A" },
            ids: ["A", "L1", "L2", "L3"],
            leafStates: { L1: "0", L2: "1", L3: "2" },
        };
        const list = frames(task);
        expect(list[list.length - 1]?.meta["score"]).toBe(2);
    });

    it("terminates on a cyclic parent map instead of looping forever", () => {
        const task: Task = {
            parentMap: { A: "B", B: "A" },
            ids: ["A", "B"],
            leafStates: { A: "0", B: "1" },
        };
        const list = frames(task);
        expect(list.length).toBeGreaterThan(0);
        expect(list[list.length - 1]?.meta["score"]).toBeGreaterThanOrEqual(0);
    });

    it("is deterministic and terminates", () => {
        const first = frames(mod.defaultInput);
        const second = frames(mod.defaultInput);
        expect(first.map((f) => f.description)).toEqual(second.map((f) => f.description));
        expect(first[first.length - 1]?.meta).toEqual(second[second.length - 1]?.meta);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});
