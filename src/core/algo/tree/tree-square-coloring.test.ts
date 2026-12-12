/**
 * tree-square-coloring.test.ts - Brute-force chromatic oracle and validity checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./tree-square-coloring";
import type { VisualFrame } from "@/types";

type TreeInput = { parentMap: Record<string, string | null>; ids: string[] };

function adjacency({ parentMap, ids }: TreeInput): Map<string, Set<string>> {
    const adj = new Map<string, Set<string>>(ids.map((id) => [id, new Set<string>()]));
    for (const id of ids) {
        const parent = parentMap[id];
        if (parent && ids.includes(parent)) {
            adj.get(id)?.add(parent);
            adj.get(parent)?.add(id);
        }
    }
    return adj;
}

function distances(input: TreeInput): Map<string, Map<string, number>> {
    const adj = adjacency(input);
    const result = new Map<string, Map<string, number>>();
    for (const start of input.ids) {
        const dist = new Map<string, number>([[start, 0]]);
        const queue = [start];
        while (queue.length > 0) {
            const v = queue.shift() as string;
            for (const u of adj.get(v) ?? []) {
                if (!dist.has(u)) {
                    dist.set(u, (dist.get(v) as number) + 1);
                    queue.push(u);
                }
            }
        }
        result.set(start, dist);
    }
    return result;
}

/** Independent oracle: smallest k with a valid distance-2 coloring. */
function bruteColors(input: TreeInput): number {
    const n = input.ids.length;
    const dist = distances(input);
    for (let k = 1; k <= n; k += 1) {
        const color = new Array<number>(n).fill(0);
        let found = false;
        const valid = (): boolean => {
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    const d = dist.get(input.ids[i] as string)?.get(input.ids[j] as string);
                    if (d !== undefined && d <= 2 && color[i] === color[j]) return false;
                }
            }
            return true;
        };
        const assign = (i: number): void => {
            if (found) return;
            if (i === n) {
                if (valid()) found = true;
                return;
            }
            for (let c = 1; c <= k; c += 1) {
                color[i] = c;
                assign(i + 1);
                if (found) return;
            }
        };
        assign(0);
        if (found) return k;
    }
    return n;
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(list: VisualFrame[], requireAllLines = true): void {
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
    if (!requireAllLines) return;
    const referenced = new Set(list.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Tree Square Coloring (Distance-2)", () => {
    it("matches the brute-force chromatic oracle on the default tree", () => {
        const input = mod.defaultInput as TreeInput;
        const list = frames(input);
        checkFrames(list);
        expect(list[list.length - 1]?.meta["colors"]).toBe(bruteColors(input));
    });

    it("matches the oracle on generated trees", () => {
        let seed = 53;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let t = 0; t < 25; t += 1) {
            const n = 2 + (rand() % 6);
            const ids = Array.from({ length: n }, (_, i) => `v${i}`);
            const parentMap: Record<string, string | null> = { v0: null };
            for (let i = 1; i < n; i += 1) parentMap[`v${i}`] = `v${rand() % i}`;
            const list = frames({ parentMap, ids });
            checkFrames(list, false);
            expect(list[list.length - 1]?.meta["colors"]).toBe(bruteColors({ parentMap, ids }));
        }
    });

    it("handles paths, stars, and a single vertex", () => {
        const path3: TreeInput = { parentMap: { A: null, B: "A", C: "B" }, ids: ["A", "B", "C"] };
        expect(frames(path3).at(-1)?.meta["colors"]).toBe(3);

        const star: TreeInput = {
            parentMap: { A: null, L1: "A", L2: "A", L3: "A" },
            ids: ["A", "L1", "L2", "L3"],
        };
        expect(frames(star).at(-1)?.meta["colors"]).toBe(4);

        const path5: TreeInput = {
            parentMap: { A: null, B: "A", C: "B", D: "C", E: "D" },
            ids: ["A", "B", "C", "D", "E"],
        };
        expect(frames(path5).at(-1)?.meta["colors"]).toBe(3);

        const single: TreeInput = { parentMap: { only: null }, ids: ["only"] };
        expect(frames(single).at(-1)?.meta["colors"]).toBe(1);
    });

    it("reports a valid distance-2 coloring", () => {
        const input = mod.defaultInput as TreeInput;
        const final = frames(input).at(-1) as VisualFrame;
        const text = String(final.meta["coloring"]);
        const color = new Map<string, number>();
        for (const part of text.split(",").filter(Boolean)) {
            const [v, c] = part.split(":") as [string, string];
            color.set(v, Number(c));
        }
        const dist = distances(input);
        for (const u of input.ids) {
            for (const v of input.ids) {
                if (u >= v) continue;
                const d = dist.get(u)?.get(v);
                if (d !== undefined && d <= 2) expect(color.get(u)).not.toBe(color.get(v));
            }
        }
        expect(new Set(color.values()).size).toBe(final.meta["colors"]);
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
