/**
 * spr-distance.ts – Subtree Prune-and-Regraft Distance
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An SPR move cuts an edge of a tree, removes the dangling subtree, suppresses
 * the degree-2 vertex that the cut may leave behind, and regrafts the subtree
 * by subdividing any remaining edge. The SPR distance between two trees is the
 * minimum number of such moves needed to turn one into the other.
 *
 * This module runs a breadth-first search over the space of trees reachable
 * from the first tree. Trees are compared through a canonical form (center the
 * unrooted tree, then recursively sort the bracket encodings of the children),
 * so two trees that differ only in the names of internal vertices are treated
 * as identical. The first time the target appears, its BFS depth is optimal.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(b^d) worst case – b = SPR neighbors per tree, d = distance
 *   Space: O(b^d) for the visited set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The tree currently being dequeued is shown rooted at its smallest leaf
 *     for the tree layout, with that leaf highlighted.
 *   - Newly discovered neighbors are ORANGE (visited) until they are expanded.
 *   - The target tree turns GREEN (sorted) when the search reaches it.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - An SPR move never changes the set of leaf labels.
 *   - The distance is symmetric and satisfies the triangle inequality.
 *   - For small trees the search is exact; for large trees it is exponential,
 *     which matches the fact that SPR distance is NP-hard.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface TreeSpec {
    parentMap?: Record<string, string | null>;
    ids?: string[];
}

interface SprInput {
    treeA?: TreeSpec;
    treeB?: TreeSpec;
}

interface Tree {
    nodes: string[];
    edges: Array<[string, string]>;
}

const DEFAULT_A: Required<TreeSpec> = {
    parentMap: {
        L1: "i1",
        L2: "i1",
        i2: "i1",
        L3: "i2",
        i3: "i2",
        L4: "i3",
        i4: "i3",
        L5: "i4",
        L6: "i4",
    },
    ids: ["i1", "i2", "i3", "i4", "L1", "L2", "L3", "L4", "L5", "L6"],
};

// One SPR move away from DEFAULT_A: prune L3 from i2 and regraft it on i3-i4.
const DEFAULT_B: Required<TreeSpec> = {
    parentMap: {
        L1: "i1",
        L2: "i1",
        i3: "i1",
        L4: "i3",
        z: "i3",
        i4: "z",
        L3: "z",
        L5: "i4",
        L6: "i4",
    },
    ids: ["i1", "i3", "z", "i4", "L1", "L2", "L3", "L4", "L5", "L6"],
};

function toTree(spec: TreeSpec | undefined, fallback: Required<TreeSpec>): Tree {
    const parentMap = spec?.parentMap ?? fallback.parentMap;
    const ids = spec?.ids ?? fallback.ids;
    const nodes = [...ids];
    const edges: Array<[string, string]> = [];
    const seen = new Set<string>();
    for (const id of ids) {
        const parent = parentMap[id];
        if (parent === undefined || parent === null) {
            continue;
        }
        const key = id < parent ? `${id}|${parent}` : `${parent}|${id}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        edges.push([parent, id]);
        if (!nodes.includes(parent)) {
            nodes.push(parent);
        }
    }
    return { nodes, edges };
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

/** Vertices reachable from start without using the blocked vertex. */
function component(adj: Map<string, string[]>, start: string, blocked: string): Set<string> {
    const seen = new Set<string>();
    const stack = [start];
    while (stack.length > 0) {
        const v = stack.pop();
        if (v === undefined || seen.has(v) || v === blocked) {
            continue;
        }
        seen.add(v);
        for (const w of adj.get(v) ?? []) {
            if (w !== blocked && !seen.has(w)) {
                stack.push(w);
            }
        }
    }
    return seen;
}

/** Canonical form of an unrooted tree with labeled leaves and unlabeled internals. */
function canonical(tree: Tree): string {
    const adj = adjacency(tree);
    const degree = new Map<string, number>();
    const queue: string[] = [];
    for (const [node, neighbors] of adj) {
        degree.set(node, neighbors.length);
        if (neighbors.length <= 1) {
            queue.push(node);
        }
    }
    let remaining = adj.size;
    while (remaining > 2 && queue.length > 0) {
        const layer = queue.length;
        remaining -= layer;
        for (let i = 0; i < layer; i += 1) {
            const leaf = queue.shift();
            if (leaf === undefined) {
                continue;
            }
            for (const neighbor of adj.get(leaf) ?? []) {
                const next = (degree.get(neighbor) ?? 1) - 1;
                degree.set(neighbor, next);
                if (next === 1) {
                    queue.push(neighbor);
                }
            }
        }
    }
    const centers = [...queue];

    const encode = (v: string, parent: string | null): string => {
        const children = (adj.get(v) ?? []).filter((w) => w !== parent);
        if (children.length === 0) {
            return (adj.get(v)?.length ?? 0) <= 1 ? `L(${v})` : "()";
        }
        return `(${children
            .map((w) => encode(w, v))
            .sort()
            .join("")})`;
    };

    if (centers.length === 1) {
        return encode(centers[0] ?? "", null);
    }
    if (centers.length >= 2) {
        const a = centers[0] ?? "";
        const b = centers[1] ?? "";
        return `[${[encode(a, b), encode(b, a)].sort().join("|")}]`;
    }
    return "()";
}

/** Every distinct tree one SPR move away from the given tree. */
function sprNeighbors(tree: Tree): Tree[] {
    const adj = adjacency(tree);
    const found = new Map<string, Tree>();

    for (const [u, v] of tree.edges) {
        const sideV = component(adj, v, u);
        const sideU = component(adj, u, v);

        let rNodes = [...sideU];
        let rEdges = tree.edges.filter(([a, b]) => sideU.has(a) && sideU.has(b));
        const degreeInR = (x: string): number =>
            rEdges.reduce((total, [a, b]) => total + (a === x || b === x ? 1 : 0), 0);

        // Suppress u if the cut left it as a degree-2 internal vertex.
        if (degreeInR(u) === 2) {
            const incident = rEdges.filter(([a, b]) => a === u || b === u);
            const other = incident.map(([a, b]) => (a === u ? b : a));
            const x = other[0] ?? "";
            const y = other[1] ?? "";
            rEdges = rEdges.filter(([a, b]) => a !== u && b !== u);
            const exists = rEdges.some(([a, b]) => (a === x && b === y) || (a === y && b === x));
            if (!exists && x !== y) {
                rEdges.push([x, y]);
            }
            rNodes = rNodes.filter((node) => node !== u);
        }

        const sNodes = [...sideV];
        const sEdges = tree.edges.filter(([a, b]) => sideV.has(a) && sideV.has(b));

        for (const [x, y] of rEdges) {
            const z = `z(${x},${y})`;
            const edges: Array<[string, string]> = [
                ...rEdges.filter(([a, b]) => !((a === x && b === y) || (a === y && b === x))),
                [x, z],
                [z, y],
                [v, z],
                ...sEdges,
            ];
            const candidate: Tree = { nodes: [...rNodes, ...sNodes, z], edges };
            const key = canonical(candidate);
            if (!found.has(key)) {
                found.set(key, candidate);
            }
        }
    }

    return [...found.values()];
}

/** Root the unrooted tree at its smallest leaf so the tree layout can draw it. */
function display(tree: Tree): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const adj = adjacency(tree);
    const leaves = tree.nodes
        .filter((node) => (adj.get(node)?.length ?? 0) <= 1)
        .sort((a, b) => a.localeCompare(b));
    const root = leaves[0] ?? tree.nodes[0] ?? "root";
    const parentMap = new Map<string, string | null>([[root, null]]);
    const order = [root];
    const queue = [root];
    while (queue.length > 0) {
        const v = queue.shift();
        if (v === undefined) {
            continue;
        }
        for (const w of adj.get(v) ?? []) {
            if (!parentMap.has(w)) {
                parentMap.set(w, v);
                order.push(w);
                queue.push(w);
            }
        }
    }
    return { entities: makeTreeNodes(parentMap, order), edges: makeTreeEdges(parentMap, order) };
}

/**
 * The SPR distance generator.
 *
 * @param input `{ treeA, treeB }` – two trees given as parent maps plus ids.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SprInput | null) ?? {};
    const treeA = toTree(task.treeA, DEFAULT_A);
    const treeB = toTree(task.treeB, DEFAULT_B);

    const startKey = canonical(treeA);
    const targetKey = canonical(treeB);

    let step = 0;
    const snap = (
        tree: Tree,
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
        final = false,
    ): VisualFrame => {
        const { entities, edges } = display(tree);
        for (const entity of entities) {
            entity.state = final
                ? "sorted"
                : entity.id === entities[0]?.id
                  ? "active"
                  : "unvisited";
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: { treeA: treeA.nodes.length, treeB: treeB.nodes.length, ...extra },
        };
    };

    const leavesOf = (tree: Tree): number => {
        const degree = new Map<string, number>();
        for (const node of tree.nodes) {
            degree.set(node, 0);
        }
        for (const [a, b] of tree.edges) {
            degree.set(a, (degree.get(a) ?? 0) + 1);
            degree.set(b, (degree.get(b) ?? 0) + 1);
        }
        return [...degree.values()].filter((value) => value <= 1).length;
    };

    yield snap(treeA, "Read the two trees and keep their leaf labels.", 0, {
        leavesA: leavesOf(treeA),
        leavesB: leavesOf(treeB),
    });
    yield snap(treeA, "Center both trees and encode them canonically.", 1, {
        canonicalA: startKey,
        canonicalB: targetKey,
    });

    interface Entry {
        tree: Tree;
        distance: number;
    }
    const visited = new Map<string, Entry>([[startKey, { tree: treeA, distance: 0 }]]);
    const queue: string[] = [startKey];
    yield snap(treeA, "Queue holds only the start tree at distance 0.", 2, { frontier: 1 });

    let found: Entry | null = startKey === targetKey ? (visited.get(startKey) ?? null) : null;
    let level = -1;
    let dequeued = 0;
    let enqueued = 0;
    let expansions = 0;
    const DEQUEUE_FRAMES = 40;
    const ENQUEUE_FRAMES = 40;
    // shortcut: a fixed expansion cap keeps the exponential SPR search bounded, raise it for larger trees.
    const EXPANSION_LIMIT = 1000;

    while (queue.length > 0 && found === null) {
        const key = queue.shift();
        if (key === undefined) {
            continue;
        }
        const entry = visited.get(key);
        if (entry === undefined) {
            continue;
        }
        if (expansions >= EXPANSION_LIMIT) {
            break;
        }
        expansions += 1;

        if (entry.distance !== level) {
            level = entry.distance;
            yield snap(
                entry.tree,
                `Breadth-first layer ${level}: ${queue.length + 1} tree(s) queued.`,
                3,
                {
                    distance: level,
                    frontier: queue.length + 1,
                    visited: visited.size,
                },
            );
        }

        if (dequeued < DEQUEUE_FRAMES) {
            yield snap(entry.tree, `Dequeue a tree at distance ${entry.distance}.`, 4, {
                distance: entry.distance,
                visited: visited.size,
            });
            dequeued += 1;
        }

        if (key === targetKey) {
            found = entry;
            yield snap(entry.tree, `Target reached at distance ${entry.distance}.`, 5, {
                distance: entry.distance,
                visited: visited.size,
            });
            break;
        }

        const neighbors = sprNeighbors(entry.tree);
        yield snap(entry.tree, `Generate ${neighbors.length} SPR neighbor(s).`, 6, {
            distance: entry.distance,
            neighbors: neighbors.length,
            visited: visited.size,
        });

        for (const neighbor of neighbors) {
            const neighborKey = canonical(neighbor);
            if (visited.has(neighborKey)) {
                continue;
            }
            visited.set(neighborKey, { tree: neighbor, distance: entry.distance + 1 });
            queue.push(neighborKey);
            if (enqueued < ENQUEUE_FRAMES) {
                yield snap(neighbor, `New tree enqueued at distance ${entry.distance + 1}.`, 7, {
                    distance: entry.distance + 1,
                    visited: visited.size,
                    frontier: queue.length,
                });
                enqueued += 1;
            }
        }
    }

    const distance = found?.distance ?? -1;
    yield snap(
        found?.tree ?? treeB,
        distance >= 0
            ? `SPR distance is ${distance} move(s).`
            : "Search limit reached before the target was found.",
        8,
        { distance, visited: visited.size },
        true,
    );
}

/** The SPR distance module, registered with the engine. */
const module: AlgorithmModule = {
    id: "spr-distance",
    name: "SPR Distance",
    category: "tree",
    complexity: { time: "O(b^d) worst case", space: "O(b^d)" },
    defaultInput: { treeA: DEFAULT_A, treeB: DEFAULT_B },
    visualType: "tree",
    run,
    pseudocode: [
        "read the two unrooted trees A and B",
        "compute a canonical form for each tree",
        "queue ← {A}, distance(A) ← 0",
        "while the queue is not empty:",
        "  T ← dequeue the closest tree",
        "  if T matches B: return distance(T)",
        "  for each subtree prune-and-regraft neighbor T′ of T:",
        "    if T′ is new: enqueue it with distance(T) + 1",
        "return the distance (SPR moves connect every pair of trees)",
    ],
    education: {
        intuition:
            "Two phylogenetic trees can disagree because one subtree sits in the wrong place. An SPR move lifts such a subtree and glues it onto another edge, so the SPR distance counts how many such repairs separate the trees. Searching outward from one tree in layers finds the cheapest repair sequence first.",
        invariants: [
            "Every tree in the search has exactly the same leaf labels as the input trees.",
            "When a tree is dequeued at distance d, every shorter path to it has already been explored.",
            "Canonical forms identify trees that differ only by the naming of internal vertices.",
        ],
        correctness:
            "Breadth-first search visits states in nondecreasing distance. The neighbor operation enumerates exactly the trees reachable in one SPR move, and the visited set prevents revisiting a tree at a larger distance. Therefore the first dequeue of the target happens at its minimum distance, or the search reports that the distance bound was not reached.",
        complexityRationale:
            "Each expanded tree has O(n^2) SPR neighbors, and up to b neighbors are explored per layer for d layers, so the worst case is exponential in the distance. The visited set stores a canonical string and a tree per state, which dominates the space. On the small default trees the search stays tiny.",
        uses: [
            "Comparing inferred and reference phylogenetic trees",
            "Measuring recombination and horizontal transfer",
            "Benchmarking tree search heuristics",
            "Defining neighborhoods in phylogenetic local search",
        ],
        references: [
            'B. L. Allen and M. Steel, "Subtree transfer operations and their induced metrics on evolutionary trees", Annals of Combinatorics, 2001',
            'M. Bordewich and C. Semple, "On the computational complexity of the rooted subtree prune and regraft distance", Annals of Combinatorics, 2005',
            "C. Semple and M. Steel, Phylogenetics, Oxford University Press, 2003",
        ],
        workedExample:
            "Take a caterpillar with leaves L1..L6. Pruning L3 from its parent and regrafting it on the edge between the two rightmost internal nodes produces a second tree. One move suffices, so the SPR distance is 1; the BFS finds it after expanding the start tree once.",
    },
};

export default module;
