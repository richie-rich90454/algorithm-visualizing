/**
 * graph-automorphism-count.test.ts - Permutation oracle and orbit checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./graph-automorphism-count";
import type { VisualFrame } from "@/types";

type Graph = Record<string, string[]>;

function labelsOf(graph: Graph): string[] {
    return [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
}

function adjacency(graph: Graph): Map<string, Set<string>> {
    const labels = labelsOf(graph);
    const adj = new Map<string, Set<string>>(labels.map((l) => [l, new Set<string>()]));
    for (const [u, targets] of Object.entries(graph)) {
        for (const v of targets) {
            if (!adj.has(u) || !adj.has(v) || u === v) continue;
            adj.get(u)?.add(v);
            adj.get(v)?.add(u);
        }
    }
    return adj;
}

/** Independent oracle: test every permutation for edge preservation. */
function bruteCount(graph: Graph): number {
    const labels = labelsOf(graph);
    const adj = adjacency(graph);
    const used = new Array<boolean>(labels.length).fill(false);
    const image = new Map<string, string>();
    let count = 0;
    const walk = (): void => {
        if (image.size === labels.length) {
            for (const [u, set] of adj) {
                for (const v of set) {
                    if (!adj.get(image.get(u) as string)?.has(image.get(v) as string)) return;
                }
            }
            count += 1;
            return;
        }
        const v = labels[image.size] as string;
        for (let i = 0; i < labels.length; i += 1) {
            if (used[i]) continue;
            used[i] = true;
            image.set(v, labels[i] as string);
            walk();
            image.delete(v);
            used[i] = false;
        }
    };
    walk();
    return count;
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(list: VisualFrame[], requireAllLines = true): void {
    expect(list.length).toBeGreaterThan(0);
    list.forEach((frame, index) => {
        const ids = new Set(frame.entities.map((e) => e.id));
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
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

describe("Graph Automorphism Count", () => {
    it("matches the permutation oracle on the default cube", () => {
        const input = mod.defaultInput as { graph: Graph };
        const list = frames(input);
        checkFrames(list);
        expect(list[list.length - 1]?.meta["automorphisms"]).toBe(48);
        expect(list[list.length - 1]?.meta["automorphisms"]).toBe(bruteCount(input.graph));
    });

    it("matches the oracle on generated small graphs", () => {
        let seed = 41;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let t = 0; t < 20; t += 1) {
            const n = 2 + (rand() % 5);
            const labels = Array.from({ length: n }, (_, i) => `v${i}`);
            const graph: Graph = Object.fromEntries(labels.map((l) => [l, [] as string[]]));
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    if (rand() % 2 === 0) {
                        graph[labels[i] as string]?.push(labels[j] as string);
                        graph[labels[j] as string]?.push(labels[i] as string);
                    }
                }
            }
            const list = frames({ graph });
            checkFrames(list, false);
            expect(list[list.length - 1]?.meta["automorphisms"]).toBe(bruteCount(graph));
        }
    });

    it("reports the expected orbits for paths, cycles, and empty graphs", () => {
        const path: Graph = {
            A: ["B"],
            B: ["A", "C"],
            C: ["B", "D"],
            D: ["C", "E"],
            E: ["D"],
        };
        const pathFrames = frames({ graph: path });
        expect(pathFrames.at(-1)?.meta["automorphisms"]).toBe(2);
        expect(pathFrames.at(-1)?.meta["orbits"]).toEqual(["A,E", "B,D", "C"]);

        const cycle: Graph = {
            A: ["B", "E"],
            B: ["A", "C"],
            C: ["B", "D"],
            D: ["C", "E"],
            E: ["D", "A"],
        };
        const cycleFrames = frames({ graph: cycle });
        expect(cycleFrames.at(-1)?.meta["automorphisms"]).toBe(10);
        expect(cycleFrames.at(-1)?.meta["orbits"]).toEqual(["A,B,C,D,E"]);

        const empty: Graph = { A: [], B: [], C: [], D: [] };
        const emptyFrames = frames({ graph: empty });
        expect(emptyFrames.at(-1)?.meta["automorphisms"]).toBe(24);
        expect((emptyFrames.at(-1)?.meta["orbits"] as string[]).length).toBe(1);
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
