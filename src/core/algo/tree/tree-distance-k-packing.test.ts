/**
 * tree-distance-k-packing.test.ts - Independent exhaustive subset oracle,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./tree-distance-k-packing";
import type { VisualFrame } from "@/types";

interface TreeInput {
    parentMap: Record<string, string | null>;
    ids: string[];
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function distances(tree: TreeInput): Map<string, Map<string, number>> {
    const adjacency = new Map<string, string[]>(tree.ids.map((id) => [id, []]));
    for (const id of tree.ids) {
        const parent = tree.parentMap[id];
        if (parent) {
            adjacency.get(id)?.push(parent);
            adjacency.get(parent)?.push(id);
        }
    }
    const result = new Map<string, Map<string, number>>();
    for (const start of tree.ids) {
        const dist = new Map<string, number>([[start, 0]]);
        const queue = [start];
        while (queue.length > 0) {
            const v = queue.shift() as string;
            for (const w of adjacency.get(v) ?? []) {
                if (!dist.has(w)) {
                    dist.set(w, (dist.get(v) as number) + 1);
                    queue.push(w);
                }
            }
        }
        result.set(start, dist);
    }
    return result;
}

function oracle(tree: TreeInput, k: number): number {
    const ids = tree.ids;
    const dist = distances(tree);
    let best = 0;
    for (let mask = 0; mask < 1 << ids.length; mask += 1) {
        const chosen = ids.filter((_, i) => (mask >> i) & 1);
        let valid = true;
        for (let i = 0; i < chosen.length && valid; i += 1) {
            for (let j = i + 1; j < chosen.length; j += 1) {
                const d = (dist.get(chosen[i]) as Map<string, number>).get(chosen[j]) as number;
                if (d <= k) {
                    valid = false;
                    break;
                }
            }
        }
        if (valid) best = Math.max(best, chosen.length);
    }
    return best;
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

function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function randomTree(size: number, seed: number): TreeInput {
    const rand = lcg(seed);
    const ids = Array.from({ length: size }, (_, i) => String.fromCharCode(65 + i));
    const parentMap: Record<string, string | null> = { A: null };
    for (let i = 1; i < size; i += 1) {
        parentMap[ids[i]] = ids[Math.floor(rand() * i)];
    }
    return { ids, parentMap };
}

describe("Tree Distance-k Packing", () => {
    it("matches an exhaustive subset oracle", () => {
        const cases: Array<{ tree: TreeInput; k: number }> = [
            mod.defaultInput as { tree: TreeInput; k: number },
            { tree: { ids: ["A"], parentMap: { A: null } }, k: 0 },
            { tree: { ids: ["A", "B", "C", "D"], parentMap: { B: "A", C: "B", D: "C" } }, k: 1 },
            { tree: { ids: ["A", "B", "C", "D", "E"], parentMap: { B: "A", C: "A", D: "A", E: "A" } }, k: 2 },
            { tree: randomTree(8, 5), k: 2 },
            { tree: randomTree(9, 17), k: 3 },
            { tree: randomTree(10, 31), k: 1 },
            { tree: randomTree(7, 43), k: 0 },
            { tree: randomTree(6, 59), k: 9 },
        ];
        for (const task of cases) {
            const frames = collect(task);
            checkFrames(frames);
            const last = frames.at(-1) as VisualFrame;
            expect(Number(last.meta["best"])).toBe(oracle(task.tree, task.k));
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect(mod.defaultInput).map((frame) => frame.description);
        const second = collect(mod.defaultInput).map((frame) => frame.description);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const _frame of generator) frames += 1;
        expect(frames).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
