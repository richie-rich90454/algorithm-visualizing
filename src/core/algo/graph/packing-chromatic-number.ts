/**
 * packing-chromatic-number.ts – Packing Chromatic Number
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A packing coloring uses colors 1, 2, ... where two vertices that share color
 * c must be at distance greater than c. Color 1 is therefore a proper coloring,
 * color 2 may repeat only at distance 3 or more, and so on. The packing
 * chromatic number is the smallest number of colors admitting such a coloring.
 * It models frequency assignment where a channel reused nearby needs a larger
 * separation.
 *
 * The module searches exactly: colors are tried in a fixed vertex order, a new
 * color may be opened only after every existing color was tried (symmetry
 * breaking), and the smallest feasible k is returned together with a witness.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k^n * n^2) worst case for the backtracking search
 *   Space: O(n^2) for the distance matrix plus the frame snapshots
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Colored vertices are tinted by color (state cycles through the palette)
 *     and labeled with the color index.
 *   - The vertex being assigned is YELLOW (comparing); a rejected color flashes
 *     RED (error).
 *   - The winning coloring ends GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface Task {
    graph?: Record<string, string[]>;
}

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "F"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "F"],
    F: ["E", "A"],
};

const COLOR_STATES: EntityState[] = ["visited", "comparing", "highlight", "pivot", "path"];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const raw = task.graph ?? DEFAULT_GRAPH;

    const vertices: string[] = [];
    const seen = new Set<string>();
    for (const [source, neighbors] of Object.entries(raw)) {
        if (!seen.has(source)) {
            seen.add(source);
            vertices.push(source);
        }
        for (const target of Array.isArray(neighbors) ? neighbors : []) {
            if (typeof target === "string" && !seen.has(target)) {
                seen.add(target);
                vertices.push(target);
            }
        }
    }
    const present = new Set(vertices);
    const adjacency: Record<string, string[]> = {};
    for (const vertex of vertices) {
        adjacency[vertex] = [...new Set((raw[vertex] ?? []).filter((target) => present.has(target)))];
    }
    const position = new Map(vertices.map((vertex, index) => [vertex, index]));
    const n = vertices.length;

    const distance: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(Infinity));
    for (let i = 0; i < n; i += 1) {
        (distance[i] as number[])[i] = 0;
    }
    for (let i = 0; i < n; i += 1) {
        for (const neighbor of adjacency[vertices[i] as string] ?? []) {
            const j = position.get(neighbor);
            if (j !== undefined) {
                (distance[i] as number[])[j] = 1;
            }
        }
    }
    for (let via = 0; via < n; via += 1) {
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                const candidate = (distance[i]?.[via] ?? Infinity) + (distance[via]?.[j] ?? Infinity);
                if (candidate < (distance[i]?.[j] ?? Infinity)) {
                    (distance[i] as number[])[j] = candidate;
                }
            }
        }
    }

    const nodes = makeGraphNodes(vertices);
    const edges = makeGraphEdges(adjacency);
    const coloring = new Map<string, number>();
    let witness: Map<string, number> | null = null;
    let answer = 0;
    let focus = "";
    let rejected = "";
    let step = 0;

    const snap = (description: string, line: number, meta: Record<string, MetaValue> = {}): VisualFrame => {
        const entities = nodes.map((node) => {
            const color = coloring.get(node.label);
            let state: EntityState = "unvisited";
            if (color !== undefined) {
                state = COLOR_STATES[color % COLOR_STATES.length] ?? "visited";
            }
            if (node.label === focus) {
                state = "comparing";
            }
            if (node.label === rejected) {
                state = "error";
            }
            return {
                ...node,
                label: color === undefined ? node.label : `${node.label}:${color}`,
                state,
                metadata: { ...node.metadata, color: color ?? 0 },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                k: answer,
                colored: coloring.size,
                coloring: Object.fromEntries(coloring),
                ...meta,
            },
        };
    };

    function* search(index: number, k: number, used: number): Generator<VisualFrame, boolean, unknown> {
        if (index === n) {
            witness = new Map(coloring);
            answer = k;
            yield snap(`All vertices are colored with ${used} color(s); k = ${k} works.`, 5, {
                k,
                colorsUsed: used,
            });
            return true;
        }

        const vertex = vertices[index] as string;
        const limit = Math.min(k, used + 1);
        for (let color = 1; color <= limit; color += 1) {
            let legal = true;
            let blocker = "";
            for (let earlier = 0; earlier < index; earlier += 1) {
                const other = vertices[earlier] as string;
                if (coloring.get(other) !== color) {
                    continue;
                }
                if ((distance[earlier]?.[index] ?? Infinity) <= color) {
                    legal = false;
                    blocker = other;
                    break;
                }
            }

            focus = vertex;
            if (!legal) {
                rejected = vertex;
                yield snap(
                    `Color ${color} on ${vertex} clashes with ${blocker} within distance ${color}.`,
                    3,
                    { k, vertex, color, blocker },
                );
                rejected = "";
                continue;
            }

            coloring.set(vertex, color);
            yield snap(
                color === used + 1
                    ? `Open color ${color} and assign it to ${vertex}.`
                    : `Assign color ${color} to ${vertex}.`,
                4,
                { k, vertex, color, colorsUsed: Math.max(used, color) },
            );
            if (color === used + 1) {
                yield snap(`Color ${color} is new: no existing color was skipped.`, 2, {
                    k,
                    vertex,
                    color,
                });
            }
            focus = "";
            if (yield* search(index + 1, k, Math.max(used, color))) {
                return true;
            }
            coloring.delete(vertex);
            yield snap(`Undo color ${color} on ${vertex} and try the next one.`, 6, {
                k,
                vertex,
                color,
            });
        }
        focus = "";
        return false;
    }

    yield snap(`Read ${n} vertices and compute all-pairs distances.`, 0, { vertices: n });

    for (let k = 1; k <= Math.max(1, n); k += 1) {
        coloring.clear();
        yield snap(`Try to build a packing coloring with k = ${k}.`, 1, { k });
        if (yield* search(0, k, 0)) {
            break;
        }
    }

    const finalWitness: Map<string, number> = witness ?? new Map();
    coloring.clear();
    for (const [vertex, color] of finalWitness) {
        coloring.set(vertex, color);
    }
    focus = "";
    rejected = "";
    yield snap(
        witness
            ? `Packing chromatic number is ${answer}: ${vertices
                  .map((vertex) => `${vertex}:${finalWitness.get(vertex)}`)
                  .join(", ")}.`
            : "No packing coloring was found.",
        7,
        { k: answer, coloring: Object.fromEntries(finalWitness) },
    );
}

const module: AlgorithmModule = {
    id: "packing-chromatic-number",
    name: "Packing Chromatic Number",
    category: "graph",
    complexity: { time: "O(k^n * n^2) worst case", space: "O(n^2)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "read G and compute all-pairs shortest-path distances",
        "color vertices in a fixed order, trying colors 1, 2, ...",
        "open a new color only after every existing color was tried (symmetry breaking)",
        "when giving vertex v color c, require every earlier vertex of color c to be farther than c",
        "if the color is legal, move on to the next vertex",
        "when all vertices are colored, record the number of colors and keep the minimum",
        "backtrack: undo the color and try the next one",
        "done: the smallest k is the packing chromatic number",
    ],
    education: {
        intuition:
            "Packing coloring generalizes proper coloring: color 1 behaves like an ordinary coloring, color 2 needs vertices at distance at least 3, color 3 at distance 4, and so on. Fewer colors force larger gaps, so the parameter measures how economically a graph can be colored when nearby reuse is expensive. Exact search in a fixed vertex order with canonical color names finds the minimum for small graphs.",
        invariants: [
            "Two vertices of color c are always farther than c apart.",
            "Colors are opened in order, so the set of used colors is always 1..used.",
            "A partial coloring is extended only with a legal color, and undone exactly on backtracking.",
        ],
        correctness:
            "The legality check enforces the defining condition against every earlier vertex of the same color, and distances are symmetric, so a completed assignment is a valid packing coloring. Symmetry breaking explores each equivalence class of colorings up to renaming at least once, so if any k-coloring exists it is found. Trying k in increasing order means the first success is the minimum. With n colors every vertex can take its own color, so the loop always terminates.",
        complexityRationale:
            "All-pairs distances cost O(n^3) with the Floyd-Warshall triple loop (O(nm) would suffice for unweighted graphs). The backtracking tree has at most k^n leaves and each assignment checks O(n) earlier vertices, giving the quoted worst case; symmetry breaking prunes many branches. The distance matrix is O(n^2) and each frame copies O(n + m) entities.",
        uses: [
            "Channel assignment with distance-dependent reuse constraints",
            "Scheduling with separation requirements",
            "A benchmark graph parameter for exact-search techniques",
        ],
        references: [
            "Goddard, Hedetniemi, Hedetniemi, Harris, and Rall, Broadcast chromatic numbers of graphs, Ars Combinatoria, 2008",
            "Gastineau and Togni, On the packing chromatic number of subdivisions of cubic graphs, 2012",
            "Brešar, Klavžar, and Rall, Packing chromatic number of base-3 Sierpiński graphs, 2016",
        ],
        workedExample:
            "On a 6-cycle, one color fails immediately. With two colors the color-2 vertices must be at distance 3, so they form antipodal pairs, and the remaining vertices include two neighbors that both need color 1. Three colors still force a clash, while four colors succeed with 4, 1, 3, 1, 2, 1 around the cycle: color 1 repeats only at distance 2, color 2 and color 3 appear once, and color 4 appears once.",
    },
};

export default module;
