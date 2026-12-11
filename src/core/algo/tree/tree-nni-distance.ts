/**
 * tree-nni-distance.ts - Nearest-Neighbor Interchange distance.
 *
 * An NNI move picks an internal edge of a binary tree and swaps one subtree
 * from each side. The distance between two trees is the fewest moves that turn
 * one into the other. The search is a breadth-first walk of the tree space,
 * canonicalizing each topology so equivalent representations collapse to one
 * visited key.
 *
 *   Time:  O(b^d * n) for branching b and distance d
 *   Space: O(b^d)
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

type TreeInput = { parentMap?: Record<string, string | null>; ids?: string[] };
type Task = { treeA?: TreeInput; treeB?: TreeInput };

type Adjacency = Map<string, Set<string>>;

const DEFAULT_A: TreeInput = {
    parentMap: { r: null, a: "r", i1: "r", b: "i1", i2: "i1", c: "i2", i3: "i2", d: "i3", e: "i3" },
    ids: ["r", "i1", "i2", "i3", "a", "b", "c", "d", "e"],
};

const DEFAULT_B: TreeInput = {
    parentMap: { r: null, i1: "r", i2: "r", a: "i1", b: "i1", d: "i2", i3: "i2", c: "i3", e: "i3" },
    ids: ["r", "i1", "i2", "i3", "a", "b", "c", "d", "e"],
};

function buildAdjacency(spec: TreeInput): { adjacency: Adjacency; leaves: Set<string> } {
    const ids = spec.ids ?? Object.keys(spec.parentMap ?? {});
    const idset = new Set(ids);
    const raw = spec.parentMap ?? {};
    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = raw[id] ?? null;
        if (parent !== null && idset.has(parent)) children.get(parent)?.push(id);
    }
    const leaves = new Set(ids.filter((id) => (children.get(id) ?? []).length === 0));
    const adjacency: Adjacency = new Map();
    for (const id of ids) adjacency.set(id, new Set<string>());
    for (const id of ids) {
        const parent = raw[id] ?? null;
        if (parent !== null && idset.has(parent)) {
            adjacency.get(id)?.add(parent);
            adjacency.get(parent)?.add(id);
        }
    }
    normalize(adjacency, leaves);
    return { adjacency, leaves };
}

function normalize(adjacency: Adjacency, leaves: Set<string>): void {
    let changed = true;
    while (changed) {
        changed = false;
        for (const [node, neighbors] of adjacency) {
            if (leaves.has(node)) continue;
            if (neighbors.size <= 1) {
                for (const neighbor of neighbors) adjacency.get(neighbor)?.delete(node);
                adjacency.delete(node);
                changed = true;
                break;
            }
            if (neighbors.size === 2) {
                const pair = [...neighbors];
                const [left, right] = pair as [string, string];
                adjacency.get(left)?.delete(node);
                adjacency.get(right)?.delete(node);
                adjacency.get(left)?.add(right);
                adjacency.get(right)?.add(left);
                adjacency.delete(node);
                changed = true;
                break;
            }
        }
    }
}

function centers(adjacency: Adjacency): string[] {
    if (adjacency.size <= 2) return [...adjacency.keys()];
    const degree = new Map<string, number>();
    for (const [node, neighbors] of adjacency) degree.set(node, neighbors.size);
    let remaining = adjacency.size;
    let layer = [...degree].filter(([, value]) => value <= 1).map(([node]) => node);
    while (remaining > 2) {
        remaining -= layer.length;
        const next: string[] = [];
        for (const leaf of layer) {
            const neighbor = [...(adjacency.get(leaf) ?? [])][0];
            if (neighbor === undefined) continue;
            const value = (degree.get(neighbor) ?? 0) - 1;
            degree.set(neighbor, value);
            if (value === 1) next.push(neighbor);
        }
        layer = next;
    }
    return layer;
}

function encode(adjacency: Adjacency, node: string, parent: string | null): string {
    const children = [...(adjacency.get(node) ?? [])].filter((child) => child !== parent);
    if (children.length === 0) return node;
    const parts = children.map((child) => encode(adjacency, child, node)).sort();
    return `(${parts.join(",")})`;
}

function canonical(adjacency: Adjacency): string {
    const middle = centers(adjacency);
    if (middle.length === 1) {
        const only = middle[0] as string;
        return encode(adjacency, only, null);
    }
    const [first, second] = middle as [string, string];
    const left = encode(adjacency, first, second);
    const right = encode(adjacency, second, first);
    return `(${[left, right].sort().join(",")})`;
}

function clone(adjacency: Adjacency): Adjacency {
    const copy: Adjacency = new Map();
    for (const [node, neighbors] of adjacency) copy.set(node, new Set(neighbors));
    return copy;
}

function neighbors(adjacency: Adjacency): Adjacency[] {
    const result: Adjacency[] = [];
    const edges = new Set<string>();
    for (const [node, adjacent] of adjacency) {
        for (const other of adjacent) {
            const key = node < other ? `${node}|${other}` : `${other}|${node}`;
            edges.add(key);
        }
    }
    for (const edge of edges) {
        const [u, v] = edge.split("|") as [string, string];
        const otherU = [...(adjacency.get(u) ?? [])].filter((node) => node !== v);
        const otherV = [...(adjacency.get(v) ?? [])].filter((node) => node !== u);
        if (otherU.length < 2 || otherV.length < 2) continue;
        const a = otherU[0] as string;
        const c = otherV[0] as string;
        const d = otherV[1] as string;
        for (const swap of [c, d]) {
            const next = clone(adjacency);
            next.get(u)?.delete(a);
            next.get(swap)?.delete(v);
            next.get(a)?.delete(u);
            next.get(v)?.delete(swap);
            next.get(u)?.add(swap);
            next.get(swap)?.add(u);
            next.get(v)?.add(a);
            next.get(a)?.add(v);
            result.push(next);
        }
    }
    return result;
}

function displayTree(adjacency: Adjacency, states: Map<string, EntityState>): { entities: VisualFrame["entities"]; edges: VisualFrame["edges"] } {
    const root = [...adjacency.keys()].sort()[0] ?? "";
    const parentMap = new Map<string, string | null>();
    const seen = new Set<string>();
    const queue: string[] = [];
    if (root !== "") {
        parentMap.set(root, null);
        seen.add(root);
        queue.push(root);
    }
    while (queue.length > 0) {
        const current = queue.shift() as string;
        for (const neighbor of adjacency.get(current) ?? []) {
            if (seen.has(neighbor)) continue;
            seen.add(neighbor);
            parentMap.set(neighbor, current);
            queue.push(neighbor);
        }
    }
    const ids = [...parentMap.keys()];
    const entities = makeTreeNodes(parentMap, ids).map((entity) => {
        const id = entity.id.replace("node-", "");
        const isLeaf = (adjacency.get(id)?.size ?? 0) <= 1;
        return {
            ...entity,
            label: isLeaf ? id : "•",
            state: states.get(id) ?? "unvisited",
        };
    });
    const edges = makeTreeEdges(parentMap, ids);
    return { entities, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const { adjacency: treeA, leaves: leavesA } = buildAdjacency(task.treeA ?? DEFAULT_A);
    const { adjacency: treeB, leaves: leavesB } = buildAdjacency(task.treeB ?? DEFAULT_B);

    const leafKey = (leaves: Set<string>): string => [...leaves].sort().join(",");
    const sameLeaves = leafKey(leavesA) === leafKey(leavesB);

    let step = 0;
    const snapshot = (
        adjacency: Adjacency,
        hot: string | null,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => {
        const states = new Map<string, EntityState>();
        for (const node of adjacency.keys()) states.set(node, hot === node ? "comparing" : "visited");
        const view = displayTree(adjacency, states);
        const frame: VisualFrame = {
            stepNumber: step,
            entities: view.entities,
            edges: view.edges,
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: { leaves: [...leavesA].sort().join(","), ...extra },
        };
        step += 1;
        return frame;
    };

    const startKey = canonical(treeA);
    const targetKey = canonical(treeB);

    yield snapshot(treeA, null, `Canonicalize both trees on ${leavesA.size} leaves.`, 0, {
        startKey,
        targetKey,
        sameLeaves,
    });

    if (startKey === targetKey) {
        yield snapshot(treeA, null, "The canonical forms match, so the NNI distance is 0.", 1, { distance: 0 });
        yield snapshot(treeA, null, "Done: report the minimum NNI distance 0.", 7, { distance: 0 });
        return;
    }

    yield snapshot(treeA, null, "The trees differ; begin a breadth-first search from the first tree.", 1, {
        distance: -1,
    });
    yield snapshot(treeA, null, "Queue the first tree at distance 0.", 2, { frontier: 1, distance: 0 });

    const seen = new Set<string>([startKey]);
    const queue: Array<{ adjacency: Adjacency; distance: number }> = [{ adjacency: treeA, distance: 0 }];
    let found = -1;
    let visited = 0;

    while (queue.length > 0) {
        const current = queue.shift() as { adjacency: Adjacency; distance: number };
        visited += 1;
        yield snapshot(current.adjacency, null, `Pop a tree at distance ${current.distance}; expand it next.`, 3, {
            distance: current.distance,
            frontier: queue.length,
            visited,
        });

        const generated = neighbors(current.adjacency);
        yield snapshot(current.adjacency, null, `Generate ${generated.length} NNI neighbor(s) across all internal edges.`, 4, {
            distance: current.distance,
            generated: generated.length,
            visited,
        });

        for (const neighbor of generated) {
            const key = canonical(neighbor);
            const known = seen.has(key);
            yield snapshot(neighbor, null, known ? "Canonicalize: this topology was seen before, so skip it." : "Canonicalize the neighbor into a fresh topology key.", 5, {
                distance: current.distance + 1,
                visited,
                known,
            });
            if (known) continue;
            seen.add(key);
            if (key === targetKey) {
                found = current.distance + 1;
                yield snapshot(neighbor, null, `This neighbor is the target; the NNI distance is ${found}.`, 6, {
                    distance: found,
                    visited,
                });
                break;
            }
            queue.push({ adjacency: neighbor, distance: current.distance + 1 });
            yield snapshot(neighbor, null, `Enqueue the new topology at distance ${current.distance + 1}.`, 6, {
                distance: current.distance + 1,
                frontier: queue.length,
                visited,
            });
        }
        if (found >= 0) break;
    }

    yield snapshot(treeB, null, `Done: report the minimum NNI distance ${found < 0 ? "unreachable" : found}.`, 7, {
        distance: found,
        visited,
    });
}

const module: AlgorithmModule = {
    id: "tree-nni-distance",
    name: "Tree NNI Distance",
    category: "tree",
    complexity: { time: "O(b^d * n)", space: "O(b^d)" },
    defaultInput: { treeA: DEFAULT_A, treeB: DEFAULT_B },
    visualType: "tree",
    run,
    pseudocode: [
        "canonicalize both trees",
        "if the forms match, the distance is 0",
        "put the first tree in a queue at distance 0",
        "pop the closest tree and expand it",
        "for every internal edge, swap one pair of subtrees to get an NNI neighbor",
        "canonicalize the neighbor and skip it if seen before",
        "if it is the target, stop; otherwise enqueue it",
        "done: report the minimum NNI distance",
    ],
    education: {
        intuition:
            "NNI is the smallest local edit of a binary tree: pick an internal edge and exchange one subtree on each side. The distance between two trees is the shortest chain of such edits, which is exactly a shortest-path problem in the graph whose vertices are tree topologies.",
        invariants: [
            "Every queued tree is stored with its true NNI distance from the start.",
            "The visited set contains one canonical key per topology, so equivalent drawings are never expanded twice.",
            "The first time the target key is generated, its distance is minimal because the queue is processed in nondecreasing distance.",
        ],
        correctness:
            "Breadth-first search explores the NNI graph in order of distance. Canonicalization maps every representation of a topology to the same key, so the visited set does not merge distinct trees or keep duplicates. When the target key is first produced, no shorter path can remain in the queue, so the recorded distance is the NNI distance.",
        complexityRationale:
            "The number of binary trees on n leaves grows as (2n-5)!!, so the search may visit exponentially many topologies; with branching b and distance d the bound is written O(b^d) states, each costing O(n) to canonicalize and expand. Storing the visited keys and the frontier uses O(b^d) space.",
        uses: [
            "Comparing phylogenetic trees under a local rearrangement metric",
            "Measuring how far a heuristic search moved from a starting tree",
            "Teaching canonical forms and breadth-first search over combinatorial objects",
        ],
        references: [
            "Robinson, Comparison of labeled trees with valency three, Journal of Combinatorial Theory, 1971",
            "DasGupta, He, Jiang, Li, and Tromp, On distances between phylogenetic trees, SODA, 1997",
            "Semple and Steel, Phylogenetics, Oxford University Press, 2003",
        ],
        workedExample:
            "On five leaves, ((a,b),(c,(d,e))) and (((a,b),d),(c,e)) differ by exchanging c and d across one internal edge, so their NNI distance is 1. Identical trees have distance 0.",
    },
};

export default module;
