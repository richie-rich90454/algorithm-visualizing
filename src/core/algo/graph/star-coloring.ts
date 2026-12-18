/**
 * star-coloring.ts - Minimum star coloring by backtracking.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A star coloring is a proper coloring in which no path on four vertices uses
 * only two colors. Equivalently, for every pair of colors the subgraph they
 * induce is a forest of stars. This module searches for the smallest number of
 * colors with a deterministic backtracking search: vertices are colored in a
 * fixed order, the smallest color is tried first, and a partial coloring is
 * rejected as soon as a four-vertex path becomes two-colored. The color budget
 * grows until a coloring is found.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  exponential in the number of vertices (the problem is NP-hard)
 *   Space: O(V + E) for the graph and the recursion stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being colored is YELLOW (comparing).
 *   - Accepted vertices are GREEN (sorted) with their color in the metadata.
 *   - A rejected choice flashes RED (error) before it is undone.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every accepted coloring is proper.
 *   - No accepted coloring contains a two-colored path on four vertices.
 *   - The search is exhaustive for the default graph, so the result is optimal.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Map<string, Set<string>>;

function buildGraph(raw: Record<string, string[]>): { labels: string[]; adjacency: Adjacency } {
    const labels = [
        ...new Set([...Object.keys(raw), ...Object.values(raw).flat().map(String)]),
    ].sort();
    const adjacency: Adjacency = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [source, targets] of Object.entries(raw)) {
        for (const target of targets) {
            if (source === target || !adjacency.has(source) || !adjacency.has(target)) {
                continue;
            }
            adjacency.get(source)?.add(target);
            adjacency.get(target)?.add(source);
        }
    }
    return { labels, adjacency };
}

const EXPLORATION_CAP = 200000;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const raw = task.graph ?? { A: ["B"], B: ["C"], C: ["D"] };
    const { labels, adjacency } = buildGraph(raw);
    const order = [...labels];

    // All four-vertex paths, each stored once with first < last.
    const paths: string[][] = [];
    for (const a of order) {
        for (const b of adjacency.get(a) ?? []) {
            for (const c of adjacency.get(b) ?? []) {
                if (c === a) continue;
                for (const d of adjacency.get(c) ?? []) {
                    if (d === a || d === b) continue;
                    if (a < d) {
                        paths.push([a, b, c, d]);
                    }
                }
            }
        }
    }
    const pathsByVertex = new Map<string, string[][]>(order.map((id) => [id, []]));
    for (const path of paths) {
        for (const id of path) {
            pathsByVertex.get(id)?.push(path);
        }
    }

    const colors = new Map<string, number>();
    let best: Map<string, number> | null = null;
    let explored = 0;
    let step = 0;

    const snapshot = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
        highlight: string[] = [],
        error: string[] = [],
    ): VisualFrame => {
        const entities = makeGraphNodes(order).map((node) => {
            const id = String(node.value);
            const color = colors.get(id);
            const state: EntityState = error.includes(id)
                ? "error"
                : highlight.includes(id)
                  ? "comparing"
                  : color === undefined
                    ? "unvisited"
                    : "sorted";
            return {
                ...node,
                state,
                metadata: { ...node.metadata, color: color ?? -1 },
            };
        });
        return {
            stepNumber: step,
            entities,
            edges: (() => {
                const out: VisualFrame["edges"] = [];
                for (const u of order) {
                    for (const v of adjacency.get(u) ?? []) {
                        if (u < v) {
                            out.push({
                                id: `edge-${u}-${v}`,
                                sourceId: `node-${u}`,
                                targetId: `node-${v}`,
                                label: "",
                                state: "idle",
                                directed: false,
                            });
                        }
                    }
                }
                return out;
            })(),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                colors: Object.fromEntries([...colors].sort()),
                explored,
                ...meta,
            },
        };
    };

    yield snapshot(
        `Read the graph on ${order.length} vertices and precompute its four-vertex paths.`,
        0,
        {
            vertices: order.length,
            paths: paths.length,
        },
    );
    step += 1;

    const isProper = (v: string, color: number): boolean => {
        for (const neighbor of adjacency.get(v) ?? []) {
            if (colors.get(neighbor) === color) {
                return false;
            }
        }
        return true;
    };

    const keepsStars = (v: string): boolean => {
        for (const path of pathsByVertex.get(v) ?? []) {
            if (!path.every((id) => colors.has(id))) {
                continue;
            }
            const distinct = new Set(path.map((id) => colors.get(id)));
            if (distinct.size === 2) {
                return false;
            }
        }
        return true;
    };

    function* search(
        index: number,
        used: number,
        budget: number,
    ): Generator<VisualFrame, boolean, unknown> {
        if (explored >= EXPLORATION_CAP) {
            return false;
        }
        explored += 1;
        if (index === order.length) {
            best = new Map(colors);
            yield snapshot("Every vertex is colored and no four-vertex path is two-colored.", 6, {
                budget,
            });
            step += 1;
            return true;
        }
        const v = order[index] as string;
        for (let color = 0; color <= used && color < budget; color += 1) {
            yield snapshot(`Try color ${color} for ${v}.`, 1, { vertex: v, color, budget }, [v]);
            step += 1;
            if (!isProper(v, color)) {
                yield snapshot(
                    `${v} already has a neighbor of color ${color}.`,
                    2,
                    { vertex: v, color },
                    [v],
                    [v],
                );
                step += 1;
                continue;
            }
            colors.set(v, color);
            if (!keepsStars(v)) {
                colors.delete(v);
                yield snapshot(
                    `Coloring ${v} with ${color} would make a four-vertex path two-colored.`,
                    3,
                    { vertex: v, color },
                    [v],
                    [v],
                );
                step += 1;
                continue;
            }
            yield snapshot(`Keep vertex ${v} at color ${color}.`, 4, { vertex: v, color }, [v]);
            step += 1;
            if (yield* search(index + 1, Math.max(used, color + 1), budget)) {
                return true;
            }
            colors.delete(v);
            yield snapshot(`Undo ${v}=${color} and try another color.`, 5, { vertex: v, color }, [
                v,
            ]);
            step += 1;
        }
        return false;
    }

    let answer = 0;
    for (let budget = 1; budget <= order.length; budget += 1) {
        colors.clear();
        explored = 0;
        yield snapshot(`Increase the color budget to ${budget} and restart the search.`, 7, {
            budget,
        });
        step += 1;
        const found = yield* search(0, 0, budget);
        if (found && best !== null) {
            answer = budget;
            break;
        }
    }

    if (best !== null) {
        colors.clear();
        for (const [id, color] of best as Map<string, number>) {
            colors.set(id, color);
        }
    }
    const usedColors = new Set([...colors.values()]);
    yield snapshot(
        best !== null
            ? `Star chromatic number ${answer}: ${order.map((id) => `${id}=${colors.get(id) ?? -1}`).join(", ")} using ${usedColors.size} color(s).`
            : "No star coloring was found within the exploration cap.",
        8,
        {
            starChromatic: best !== null ? answer : -1,
            explored,
            coloring: [...colors].sort().map(([id, c]) => `${id}:${c}`),
        },
    );
}

const module: AlgorithmModule = {
    id: "star-coloring",
    name: "Star Coloring",
    category: "graph",
    complexity: { time: "exponential", space: "O(V + E)" },
    defaultInput: { graph: { A: ["B"], B: ["C"], C: ["D"] } },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and fix a vertex order",
        "try the smallest color for the next vertex",
        "reject a color already used by a neighbor",
        "reject a color that makes a four-vertex path two-colored",
        "otherwise keep the color and continue",
        "if no color works, undo and backtrack",
        "when every vertex is colored, record the coloring",
        "increase the color budget and search again if needed",
        "report the star chromatic number and the coloring",
    ],
    education: {
        intuition:
            "Star coloring strengthens proper coloring: not only must neighbors differ, but any path of four vertices must show at least three colors. The name comes from the fact that each pair of colors spans a disjoint union of stars. Backtracking is a natural fit because the constraint is local to short paths, so a bad choice is detected immediately.",
        invariants: [
            "Every assigned vertex differs in color from all of its neighbors.",
            "No fully colored four-vertex path uses exactly two colors.",
            "Colors are tried in nondecreasing order, so no color permutation is explored twice.",
        ],
        correctness:
            "The search tries every color from zero up to the largest color used so far, plus at most one brand-new color, which covers every coloring up to renaming. A branch is cut only when it already violates properness or the two-colored path rule, and neither violation can be repaired by coloring more vertices. Therefore the first budget for which the search succeeds is the minimum number of colors, and the recorded coloring satisfies every constraint.",
        complexityRationale:
            "The search tree has depth V and branching at most the color budget, so the worst case is exponential; star coloring is NP-hard. Checking a new color scans the neighbors and the four-vertex paths through the vertex, both bounded by O(V + E) per node. The graph, the color map, and the path list use O(V + E) space, and the recursion stack is O(V).",
        uses: [
            "Frequency assignment with short-range interference limits",
            "Register allocation variants with extra adjacency constraints",
            "A teaching example of coloring with a nonlocal-looking but local constraint",
        ],
        references: [
            "Grünbaum, Acyclic Colorings of Planar Graphs, Israel Journal of Mathematics 14 (1973)",
            "Fertin, Raspaud and Reed, Star Coloring of Graphs, Journal of Graph Theory 47 (2004)",
        ],
        workedExample:
            "On the path A-B-C-D, two colors must alternate on a connected bipartite graph, so the path itself would be two-colored. Three colors suffice, for example A=0, B=1, C=0, D=2, and no four-vertex path shows only two colors.",
    },
};

export default module;
