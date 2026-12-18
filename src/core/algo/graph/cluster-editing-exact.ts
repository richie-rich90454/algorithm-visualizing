/**
 * cluster-editing-exact.ts - Cluster Editing by Conflict Branching
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A cluster graph is a disjoint union of cliques. Cluster editing turns an
 * arbitrary graph into one by deleting or adding the fewest edges. The exact
 * search uses the only obstruction to being a cluster graph: an induced path
 * u - v - w (edges uv and vw, no edge uw). Any cluster graph must destroy that
 * path, so one of three edits is forced: delete uv, delete vw, or add uw.
 * Branching on all three and keeping the cheapest completed graph is exact.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(3^k * (V + E)) for edit budget k, worst case O(3^(V choose 2))
 *   Space: O(V^2) for the adjacency matrix and the recursion stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The middle vertex of the conflict is PURPLE (pivot).
 *   - The two outer vertices are YELLOW (comparing).
 *   - A deleted original edge turns RED (error); an added edge is BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every branch removes at least one conflict, so the search terminates.
 *   - The empty graph is a cluster graph, so a solution always exists.
 *   - A graph is a cluster graph exactly when it has no induced path on
 *     three vertices.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Task = { vertices?: string[]; edges?: Array<[string, string]> };

const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "A"],
];

const MAX_VERTICES = 10;

const SEP = "\u0000";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const rawEdges = task.edges ?? DEFAULT_EDGES;
    const vertices = task.vertices ?? [...new Set(rawEdges.flat())].sort();
    const index = new Map(vertices.map((v, i) => [v, i] as const));
    const originalKeys = new Set<string>();
    for (const [u, v] of rawEdges) {
        if (!index.has(u) || !index.has(v) || u === v) continue;
        originalKeys.add([u, v].sort().join(SEP));
    }
    const edgeSet = new Set<string>(originalKeys);
    const pair = (key: string): [string, string] => {
        const parts = key.split(SEP);
        return [parts[0] as string, parts[1] as string];
    };
    const keyOf = (u: string, v: string): string => [u, v].sort().join(SEP);
    const has = (u: string, v: string): boolean => edgeSet.has(keyOf(u, v));

    const nodes = makeGraphNodes(vertices.length > 0 ? vertices : ["A"]);

    let step = 0;
    let conflict: [string, string, string] | null = null;
    let highlightFinal = false;

    const snap = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            const id = String(node.value);
            const state: EntityState =
                highlightFinal && meta["final"] === true
                    ? "sorted"
                    : conflict && id === conflict[1]
                      ? "pivot"
                      : conflict && (id === conflict[0] || id === conflict[2])
                        ? "comparing"
                        : "unvisited";
            node.state = state;
        }
        const edges: VisualEdge[] = [];
        const shown = new Set<string>();
        for (const key of [...originalKeys].sort()) {
            const [u, v] = pair(key);
            const present = edgeSet.has(key);
            edges.push({
                id: `edge-${u}-${v}`,
                sourceId: `node-${u}`,
                targetId: `node-${v}`,
                label: "",
                state: present ? "idle" : "error",
                directed: false,
            });
            shown.add(key);
        }
        for (const key of [...edgeSet].sort()) {
            if (shown.has(key)) continue;
            const [u, v] = pair(key);
            edges.push({
                id: `edge-${u}-${v}`,
                sourceId: `node-${u}`,
                targetId: `node-${v}`,
                label: "",
                state: "active",
                directed: false,
            });
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    const components = (edgeList: string[]): string[][] => {
        const adj = new Map<string, string[]>(vertices.map((v) => [v, []]));
        for (const key of edgeList) {
            const [u, v] = pair(key);
            adj.get(u)?.push(v);
            adj.get(v)?.push(u);
        }
        const seen = new Set<string>();
        const result: string[][] = [];
        for (const start of vertices) {
            if (seen.has(start)) continue;
            const queue = [start];
            seen.add(start);
            const group: string[] = [];
            while (queue.length > 0) {
                const v = queue.shift() as string;
                group.push(v);
                for (const u of adj.get(v) ?? []) {
                    if (!seen.has(u)) {
                        seen.add(u);
                        queue.push(u);
                    }
                }
            }
            result.push(group.sort());
        }
        return result;
    };

    yield snap(
        `Cluster editing on ${vertices.length} vertex(es) and ${originalKeys.size} edge(s); every component must become a clique.`,
        0,
        { edits: 0, best: -1, vertices: vertices.length },
    );

    if (vertices.length === 0) {
        yield snap("The empty graph is already a union of cliques.", 9, {
            edits: 0,
            clusters: [],
            finalEdges: [],
            final: true,
        });
        return;
    }

    if (vertices.length > MAX_VERTICES) {
        yield snap(
            `Input has ${vertices.length} vertices; the exact branch-and-bound search is capped at ${MAX_VERTICES}, so the minimum edit count is undecided.`,
            1,
            { edits: "undecided", capped: true, best: -1, vertices: vertices.length },
        );
        return;
    }

    let best = Infinity;
    let bestEdges: string[] = [];
    let pruneShown = false;
    let conflictShown = false;
    let improvementFrames = 0;

    const findConflict = (): [string, string, string] | null => {
        for (const center of vertices) {
            const neighbors = vertices.filter((v) => v !== center && has(center, v));
            for (let i = 0; i < neighbors.length; i += 1) {
                for (let j = i + 1; j < neighbors.length; j += 1) {
                    const a = neighbors[i] as string;
                    const b = neighbors[j] as string;
                    if (!has(a, b)) return [a, center, b];
                }
            }
        }
        return null;
    };

    function* search(edits: number, depth: number): Generator<VisualFrame, void, unknown> {
        if (edits >= best) {
            if (!pruneShown) {
                pruneShown = true;
                yield snap(
                    `This branch already has ${edits} edit(s), no better than the best ${best}; prune it.`,
                    1,
                    { edits, best, pruned: true },
                );
            }
            return;
        }

        const triple = findConflict();
        if (!triple) {
            if (improvementFrames < 12) {
                yield snap(
                    `No induced path remains: the graph is a union of cliques with ${edits} edit(s).`,
                    3,
                    { edits, best },
                );
            }
            if (edits < best) {
                best = edits;
                bestEdges = [...edgeSet].sort();
                if (improvementFrames < 12) {
                    improvementFrames += 1;
                    yield snap(`New best: ${best} edit(s).`, 4, {
                        edits,
                        best,
                        clusters: components(bestEdges).map((group) => group.join(",")),
                    });
                }
            }
            return;
        }

        conflict = triple;
        if (!conflictShown) {
            conflictShown = true;
            yield snap(
                `Conflict ${triple[0]} - ${triple[1]} - ${triple[2]}: uv and vw are edges but uw is not.`,
                2,
                { triple: triple.join("-"), edits, best },
            );
        }

        const [u, v, w] = triple;
        const showBranch = depth === 0;

        const uv = keyOf(u, v);
        if (edgeSet.has(uv)) {
            edgeSet.delete(uv);
            if (showBranch) {
                conflict = triple;
                yield snap(`Branch 1: delete edge ${u}-${v}.`, 5, {
                    triple: triple.join("-"),
                    edits: edits + 1,
                    best,
                });
            }
            yield* search(edits + 1, depth + 1);
            edgeSet.add(uv);
        }

        const vw = keyOf(v, w);
        if (edgeSet.has(vw)) {
            edgeSet.delete(vw);
            if (showBranch) {
                conflict = triple;
                yield snap(`Branch 2: delete edge ${v}-${w}.`, 6, {
                    triple: triple.join("-"),
                    edits: edits + 1,
                    best,
                });
            }
            yield* search(edits + 1, depth + 1);
            edgeSet.add(vw);
        }

        const uw = keyOf(u, w);
        if (!edgeSet.has(uw)) {
            edgeSet.add(uw);
            if (showBranch) {
                conflict = triple;
                yield snap(`Branch 3: add edge ${u}-${w}.`, 7, {
                    triple: triple.join("-"),
                    edits: edits + 1,
                    best,
                });
            }
            yield* search(edits + 1, depth + 1);
            edgeSet.delete(uw);
        }

        conflict = null;
        if (showBranch) {
            yield snap("All three edits are undone; keep the cheapest completed graph.", 8, {
                edits: 0,
                best,
                clusters: components(bestEdges).map((group) => group.join(",")),
            });
        }
    }

    yield* search(0, 0);

    highlightFinal = true;
    conflict = null;
    yield snap(
        `Done: ${best} edit(s) turn the graph into ${components(bestEdges).length} clique(s).`,
        9,
        {
            edits: best,
            clusters: components(bestEdges).map((group) => group.join(",")),
            finalEdges: bestEdges.map((key) => pair(key).join("-")),
            final: true,
        },
    );
}

const module: AlgorithmModule = {
    id: "cluster-editing-exact",
    name: "Cluster Editing (Exact)",
    category: "graph",
    complexity: { time: "O(3^k * (V + E))", space: "O(V^2)" },
    defaultInput: { vertices: ["A", "B", "C", "D"], edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "copy the graph and set the edit count to zero",
        "if the edit count so far cannot beat the best, prune this branch",
        "find a triple u, v, w where uv and vw are edges but uw is not",
        "if no such triple exists, every component is already a clique",
        "record the edit count when it beats the best",
        "otherwise delete edge uv and recurse",
        "or delete edge vw and recurse",
        "or add edge uw and recurse",
        "undo each edit and keep the cheapest result",
        "done: report the minimum edits and the resulting graph",
    ],
    education: {
        intuition:
            "A graph is a union of cliques exactly when it contains no path of two edges whose endpoints are not joined. Such a path is a local defect: to repair it you must break one of its two edges or close the triangle. Trying all three repairs and remembering the cheapest complete repair explores every way of removing all defects.",
        invariants: [
            "The edited graph differs from the input only by edges in the current branch.",
            "Every branch destroys the conflict it was created from.",
            "The best edge set recorded so far is always a cluster graph.",
        ],
        correctness:
            "A completed branch is recorded only when no induced path remains, which is exactly the definition of a cluster graph. Conversely, any cluster graph reachable from the input must, for the chosen conflict u-v-w, either omit uv, omit vw, or contain uw, so it lies in one of the three branches. By induction on the number of conflicts the search enumerates every cluster graph, and taking the minimum edit count is therefore optimal.",
        complexityRationale:
            "Each branch adds one edit and removes at least one conflict, so a branch with k edits has at most 3^k nodes. Each node scans O(V^2) pairs to find a conflict, giving O(3^k * V^2) time, and the adjacency matrix plus recursion uses O(V^2) space.",
        uses: [
            "Correlation clustering of signed similarity data",
            "Cleaning noisy cluster labels in biological and social networks",
            "Detecting near-clique communities in sparse graphs",
        ],
        references: [
            "Shamir, Sharan and Tsur, Cluster Graph Modification Problems, 2004",
            "Böcker, Baumbach, Briesemeister et al., Exact algorithms for cluster editing",
        ],
        workedExample:
            "On the 4-cycle A-B-C-D-A, the triple A-B-C has edges AB and BC but not AC. Deleting AB leaves the path D-A-B? The cheapest repair costs 2: either delete two opposite edges and keep two disjoint cliques, or add both diagonals and keep one clique. The search visits all three repairs at each conflict and reports 2.",
    },
};

export default module;
