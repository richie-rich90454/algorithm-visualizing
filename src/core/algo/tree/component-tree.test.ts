/**
 * component-tree.test.ts - Correctness, frame shape, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./component-tree";
import type { VisualFrame } from "@/types";

interface FinalMeta {
    levels: number[];
    sizes: number[];
    parent: number[];
    components: number[][];
}

/** Brute force: all upper-level-set components, their inclusion tree, unary nodes spliced. */
function bruteEdges(values: number[]): string[] {
    const n = values.length;
    if (n === 0) {
        return [];
    }
    const distinct = [...new Set(values)].sort((a, b) => b - a);
    const seen = new Map<string, { set: number[]; level: number }>();
    for (const threshold of distinct) {
        let i = 0;
        while (i < n) {
            if (values[i] < threshold) {
                i += 1;
                continue;
            }
            let j = i;
            while (j + 1 < n && values[j + 1] >= threshold) {
                j += 1;
            }
            const set: number[] = [];
            for (let k = i; k <= j; k += 1) {
                set.push(k);
            }
            const key = set.join(",");
            if (!seen.has(key)) {
                seen.set(key, { set, level: Math.min(...set.map((k) => values[k])) });
            }
            i = j + 1;
        }
    }

    const list = [...seen.values()].sort(
        (a, b) => a.set.length - b.set.length || a.set[0] - b.set[0],
    );
    const parent: Array<number | null> = list.map(() => null);
    for (let i = 0; i < list.length; i += 1) {
        for (let j = 0; j < list.length; j += 1) {
            if (i === j || list[j].set.length <= list[i].set.length) {
                continue;
            }
            const big = new Set(list[j].set);
            if (!list[i].set.every((x) => big.has(x))) {
                continue;
            }
            if (parent[i] === null || list[j].set.length < list[parent[i] as number].set.length) {
                parent[i] = j;
            }
        }
    }
    let root = 0;
    for (let i = 0; i < list.length; i += 1) {
        if (parent[i] === null && list[i].set.length > list[root].set.length) {
            root = i;
        }
    }
    const children: number[][] = list.map(() => []);
    for (let i = 0; i < list.length; i += 1) {
        if (parent[i] !== null) {
            children[parent[i] as number].push(i);
        }
    }
    const removed = list.map(() => false);
    let changed = true;
    while (changed) {
        changed = false;
        for (let i = 0; i < list.length; i += 1) {
            if (removed[i] || i === root) {
                continue;
            }
            const live = children[i].filter((c) => !removed[c]);
            if (live.length !== 1) {
                continue;
            }
            const child = live[0] as number;
            const p = parent[i];
            parent[child] = p;
            if (p !== null) {
                children[p] = children[p].map((x) => (x === i ? child : x));
            } else {
                root = child;
            }
            removed[i] = true;
            changed = true;
            break;
        }
    }

    const keyOf = (i: number): string => `${list[i].level}|${list[i].set.join(",")}`;
    const edges: string[] = [];
    for (let i = 0; i < list.length; i += 1) {
        if (removed[i]) {
            continue;
        }
        edges.push(`${keyOf(i)}<-${parent[i] === null ? "root" : keyOf(parent[i] as number)}`);
    }
    return edges.sort();
}

function moduleEdges(meta: FinalMeta): string[] {
    const keys = meta.components.map(
        (set, index) => `${meta.levels[index]}|${[...set].sort((a, b) => a - b).join(",")}`,
    );
    return meta.parent
        .map((p, index) => `${keys[index]}<-${p === -1 ? "root" : keys[p]}`)
        .sort();
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Component Tree (Max-Tree)", () => {
    it("matches the brute-force inclusion tree on the default signal", () => {
        const input = mod.defaultInput as { values: number[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]?.meta as unknown as FinalMeta;
        expect(moduleEdges(meta)).toEqual(bruteEdges(input.values));
        expect(meta.sizes.length).toBe(meta.components.length);
        meta.components.forEach((set, index) => {
            expect(meta.sizes[index]).toBe(set.length);
        });
    });

    it("matches brute force on random signals with repeated values", () => {
        let seed = 7;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let t = 0; t < 60; t += 1) {
            const n = 1 + (rand() % 9);
            const values = Array.from({ length: n }, () => rand() % 5);
            const frames = [...mod.run({ values })];
            checkFrames(frames);
            const meta = frames[frames.length - 1]?.meta as unknown as FinalMeta;
            expect(moduleEdges(meta)).toEqual(bruteEdges(values));
        }
    });

    it("handles an empty signal and terminates cleanly", () => {
        const empty = [...mod.run({ values: [] })];
        checkFrames(empty);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
