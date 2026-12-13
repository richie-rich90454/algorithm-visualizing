/**
 * spr-distance.test.ts – Exact checks for the SPR distance search.
 *
 * The oracle is independent of the module: two trees are one SPR move apart
 * exactly when some edge cut in each tree produces the same pair of reduced
 * components. Components are reduced by suppressing degree-2 internal nodes and
 * compared through a brute-force canonical form (best of all rootings).
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import spr from "./spr-distance";

interface TreeSpec {
    parentMap: Record<string, string | null>;
    ids: string[];
}

interface Tree {
    nodes: string[];
    edges: Array<[string, string]>;
}

const input = spr.defaultInput as { treeA: TreeSpec; treeB: TreeSpec };

function toTree(spec: TreeSpec): Tree {
    const edges: Array<[string, string]> = [];
    for (const id of spec.ids) {
        const parent = spec.parentMap[id];
        if (parent) {
            edges.push([parent, id]);
        }
    }
    return { nodes: [...spec.ids], edges };
}

function adjacency(tree: Tree): Map<string, string[]> {
    const adj = new Map<string, string[]>();
    for (const node of tree.nodes) {
        adj.set(node, []);
    }
    for (const [u, v] of tree.edges) {
        adj.get(u)?.push(v);
        adj.get(v)?.push(u);
    }
    return adj;
}

function canonicalComponent(nodes: string[], edges: Array<[string, string]>): string {
    const adj = new Map<string, string[]>();
    for (const node of nodes) {
        adj.set(node, []);
    }
    for (const [u, v] of edges) {
        adj.get(u)?.push(v);
        adj.get(v)?.push(u);
    }
    const encode = (v: string, parent: string | null): string => {
        const children = (adj.get(v) ?? []).filter((w) => w !== parent);
        if (children.length === 0) {
            return `L(${v})`;
        }
        return `(${children.map((w) => encode(w, v)).sort().join("")})`;
    };
    let best: string | null = null;
    for (const root of nodes) {
        const code = encode(root, null);
        if (best === null || code < best) {
            best = code;
        }
    }
    return best ?? "";
}

/** The two components of a tree after removing one edge, reduced and sorted. */
function forest(tree: Tree, cutIndex: number): string[] {
    const adj = adjacency(tree);
    const [cu, cv] = tree.edges[cutIndex] ?? ["", ""];
    adj.get(cu)?.splice(adj.get(cu)?.indexOf(cv) ?? -1, 1);
    adj.get(cv)?.splice(adj.get(cv)?.indexOf(cu) ?? -1, 1);

    const seen = new Set<string>();
    const parts: string[] = [];
    for (const start of tree.nodes) {
        if (seen.has(start)) {
            continue;
        }
        const stack = [start];
        const nodes: string[] = [];
        while (stack.length > 0) {
            const v = stack.pop();
            if (v === undefined || seen.has(v)) {
                continue;
            }
            seen.add(v);
            nodes.push(v);
            for (const w of adj.get(v) ?? []) {
                if (!seen.has(w)) {
                    stack.push(w);
                }
            }
        }
        const edges: Array<[string, string]> = [];
        for (const [u, v] of tree.edges) {
            if (nodes.includes(u) && nodes.includes(v)) {
                edges.push([u, v]);
            }
        }
        // Suppress degree-2 internal vertices.
        let changed = true;
        while (changed) {
            changed = false;
            const degree = new Map<string, number>();
            for (const node of nodes) {
                degree.set(node, 0);
            }
            for (const [u, v] of edges) {
                degree.set(u, (degree.get(u) ?? 0) + 1);
                degree.set(v, (degree.get(v) ?? 0) + 1);
            }
            for (const node of nodes) {
                if (node.startsWith("L") || degree.get(node) !== 2) {
                    continue;
                }
                const incident = edges.filter(([u, v]) => u === node || v === node);
                const other = incident.map(([u, v]) => (u === node ? v : u));
                const x = other[0] ?? "";
                const y = other[1] ?? "";
                for (let i = edges.length - 1; i >= 0; i -= 1) {
                    const [u, v] = edges[i] ?? ["", ""];
                    if (u === node || v === node) {
                        edges.splice(i, 1);
                    }
                }
                nodes.splice(nodes.indexOf(node), 1);
                if (x !== y) {
                    edges.push([x, y]);
                }
                changed = true;
                break;
            }
        }
        parts.push(canonicalComponent(nodes, edges));
    }
    return parts.sort();
}

function oneMoveApart(a: Tree, b: Tree): boolean {
    for (let i = 0; i < a.edges.length; i += 1) {
        for (let j = 0; j < b.edges.length; j += 1) {
            if (JSON.stringify(forest(a, i)) === JSON.stringify(forest(b, j))) {
                return true;
            }
        }
    }
    return false;
}

function collect(custom: unknown = input): VisualFrame[] {
    return [...spr.run(custom)];
}

describe("SPR Distance", () => {
    it("finds the known one-move distance and agrees with the oracle", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        expect(last?.meta.distance).toBe(1);
        expect(oneMoveApart(toTree(input.treeA), toTree(input.treeB))).toBe(true);
    });

    it("returns zero for identical trees", () => {
        const frames = collect({ treeA: input.treeA, treeB: input.treeA });
        const last = frames[frames.length - 1];
        expect(last?.meta.distance).toBe(0);
    });

    it("is symmetric", () => {
        const frames = collect({ treeA: input.treeB, treeB: input.treeA });
        const last = frames[frames.length - 1];
        expect(last?.meta.distance).toBe(1);
    });

    it("preserves the leaf labels in every frame", () => {
        const expected = input.treeA.ids
            .filter((id) => id.startsWith("L"))
            .sort();
        for (const frame of collect()) {
            const leaves = frame.entities
                .map((entity) => entity.label)
                .filter((label) => label.startsWith("L"))
                .sort();
            expect(leaves).toEqual(expected);
        }
    });

    it("emits well-formed frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(spr.pseudocode?.length ?? 0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect(new Set(frames.map((frame) => frame.codeLineNumber))).toEqual(
            new Set((spr.pseudocode ?? []).map((_, i) => i)),
        );
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        expect(first.length).toBeLessThan(5000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect()));
    });
});
