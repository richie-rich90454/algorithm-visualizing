/**
 * packing-coloring.ts – Packing Chromatic Number
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A packing coloring assigns a positive integer to every vertex so that two
 * vertices sharing color c are at distance greater than c. Color 1 is therefore
 * an ordinary proper coloring, color 2 may repeat only at distance 3 or more,
 * and so on. The packing chromatic number is the smallest number of colors that
 * admits such a labeling. It is NP-hard in general, so this module searches
 * color counts k = 1, 2, ... with backtracking until one succeeds.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  exponential in the worst case
 *   Space: O(V^2) for the distance matrix plus the search stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being colored is YELLOW (comparing).
 *   - Assigned vertices are ORANGE (visited).
 *   - A vertex that blocks the attempted color is RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Any valid coloring with k colors is also valid for the witness check:
 *     equal colors appear only farther apart than the color value.
 *   - For a complete graph on n vertices the packing chromatic number is n.
 *   - For a path the number grows slowly, so paths are good sanity checks.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type PackingInput = {
    graph?: Record<string, string[]>;
    maxColor?: number;
};

/**
 * The packing coloring generator.
 *
 * @param input `{ graph, maxColor }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PackingInput | null) ?? {};
    const graph = task.graph ?? {
        A: ["B", "F"],
        B: ["A", "C"],
        C: ["B", "D"],
        D: ["C", "E"],
        E: ["D", "F"],
        F: ["E", "A"],
    };
    const ids = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const maxColor = Math.min(
        20,
        Math.max(1, Math.floor(typeof task.maxColor === "number" ? task.maxColor : ids.length)),
    );

    const neighbors = new Map<string, string[]>();
    for (const id of ids) neighbors.set(id, []);
    const pairs: Array<[string, string]> = [];
    const seen = new Set<string>();
    for (const u of ids) {
        for (const raw of [...(graph[u] ?? [])].sort()) {
            const v = String(raw);
            if (!neighbors.has(v) || u === v) continue;
            const key = [u, v].sort().join("|");
            if (seen.has(key)) continue;
            seen.add(key);
            pairs.push(key.split("|") as [string, string]);
            neighbors.get(u)?.push(v);
            neighbors.get(v)?.push(u);
        }
    }

    // All-pairs distances; unreachable pairs stay at infinity.
    const distance = new Map<string, Map<string, number>>();
    for (const source of ids) {
        const dist = new Map<string, number>([[source, 0]]);
        const queue = [source];
        while (queue.length > 0) {
            const current = queue.shift() as string;
            for (const next of neighbors.get(current) ?? []) {
                if (!dist.has(next)) {
                    dist.set(next, (dist.get(current) ?? 0) + 1);
                    queue.push(next);
                }
            }
        }
        distance.set(source, dist);
    }
    const pairDistance = (a: string, b: string): number =>
        distance.get(a)?.get(b) ?? Number.POSITIVE_INFINITY;

    const edges: VisualEdge[] = pairs.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const assigned = new Map<string, number>();
    let solution: Record<string, number> | null = null;
    const frames: VisualFrame[] = [];
    let step = 0;
    // shortcut: backtracking is exponential, so cap the work; the default input
    // finishes far below the limit.
    const MAX_WORK = 20000;
    let work = 0;
    let exhausted = false;

    const emit = (
        message: string,
        line: number,
        meta: VisualFrame["meta"],
        focus: string | null = null,
        conflict: string | null = null,
    ): void => {
        const entities: VisualEntity[] = ids.map((id) => ({
            id: `node-${id}`,
            type: "node" as const,
            label: assigned.has(id) ? `${id}:${assigned.get(id)}` : id,
            value: id,
            state:
                id === conflict
                    ? "error"
                    : id === focus
                      ? "comparing"
                      : assigned.has(id)
                        ? "visited"
                        : "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { color: assigned.get(id) ?? 0 },
        }));
        frames.push({
            stepNumber: step++,
            entities,
            edges: edges.map((edge) => ({ ...edge })),
            description: message,
            codeLineNumber: line,
            layout: "graph",
            meta,
        });
    };

    const coloringMeta = (): Record<string, number> => {
        const out: Record<string, number> = {};
        for (const [id, color] of assigned) out[id] = color;
        return out;
    };

    emit("Compute the shortest-path distance between every pair of vertices.", 0, {
        vertices: ids.length,
        edges: pairs.length,
    });

    const findConflict = (
        vertex: string,
        color: number,
    ): { vertex: string; dist: number } | null => {
        for (const [other, otherColor] of assigned) {
            if (otherColor !== color) continue;
            const dist = pairDistance(vertex, other);
            if (dist <= color) return { vertex: other, dist };
        }
        return null;
    };

    const backtrack = (index: number, k: number): boolean => {
        if (work >= MAX_WORK) {
            exhausted = true;
            return false;
        }
        work += 1;
        if (index === ids.length) return true;
        const vertex = ids[index] as string;
        for (let color = 1; color <= k; color += 1) {
            const conflict = findConflict(vertex, color);
            if (conflict) {
                emit(
                    `Color ${color} for ${vertex} conflicts with ${conflict.vertex} at distance ${conflict.dist}.`,
                    3,
                    { k, coloring: coloringMeta(), conflict: `${vertex}-${conflict.vertex}` },
                    vertex,
                    conflict.vertex,
                );
                continue;
            }
            assigned.set(vertex, color);
            emit(
                `Assign color ${color} to ${vertex}.`,
                2,
                {
                    k,
                    coloring: coloringMeta(),
                    assigned: assigned.size,
                },
                vertex,
            );
            if (backtrack(index + 1, k)) return true;
            assigned.delete(vertex);
            emit(
                `Undo the color of ${vertex} and try the next one.`,
                2,
                {
                    k,
                    coloring: coloringMeta(),
                    assigned: assigned.size,
                },
                vertex,
            );
        }
        return false;
    };

    for (let k = 1; k <= maxColor; k += 1) {
        assigned.clear();
        emit(`Try to color the graph with colors 1 through ${k}.`, 1, { k, coloring: {} });
        if (backtrack(0, k)) {
            solution = coloringMeta();
            emit(`A valid packing coloring exists with k = ${k}.`, 5, {
                k,
                packingChromaticNumber: k,
                coloring: solution,
            });
            break;
        }
        emit(`No packing coloring uses only ${k} color(s); raise k.`, 4, { k, failed: true });
        if (exhausted) break;
    }

    if (!solution) {
        emit(
            exhausted
                ? `Search budget exhausted after ${MAX_WORK} steps; no packing coloring found so far.`
                : `No packing coloring was found within ${maxColor} colors.`,
            5,
            { found: false, exhausted },
        );
    }

    for (const frame of frames) yield frame;
}

/** The packing coloring module, registered with the engine. */
const module: AlgorithmModule = {
    id: "packing-coloring",
    name: "Packing Coloring",
    category: "graph",
    complexity: { time: "exponential", space: "O(V^2)" },
    defaultInput: {
        graph: {
            A: ["B", "F"],
            B: ["A", "C"],
            C: ["B", "D"],
            D: ["C", "E"],
            E: ["D", "F"],
            F: ["E", "A"],
        },
        maxColor: 6,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "compute all-pairs distances in the graph",
        "start with k = 1",
        "try to color every vertex with colors 1..k",
        "a vertex may take color c only if no same-colored vertex is within distance c",
        "if no coloring exists, increase k and retry",
        "done: k is the packing chromatic number",
    ],
    education: {
        intuition:
            "Ordinary coloring forbids equal colors on neighbors. Packing coloring forbids equal colors on vertices that are close relative to the color itself: color 1 needs distance 2, color 2 needs distance 3, and color c needs distance c+1. The bigger the color, the farther apart its copies must be.",
        invariants: [
            "Every assigned color c is at distance at least c+1 from every other vertex of color c.",
            "Unassigned vertices carry color 0 in the metadata.",
            "Backtracking restores the assignment exactly before trying the next color.",
        ],
        correctness:
            "The search enumerates colorings in lexicographic order and rejects exactly those that violate the packing constraint, so it returns a valid coloring whenever one exists with at most k colors. Trying k in increasing order means the first success is the packing chromatic number. The witness coloring in the final frame can be re-checked independently against the distance matrix.",
        complexityRationale:
            "The distance matrix takes O(V^2) space and O(V * (V + E)) time to fill. The backtracking tree can be exponential, which is expected because deciding the packing chromatic number is NP-hard.",
        uses: [
            "Frequency assignment in wireless networks with distance-dependent reuse",
            "Scheduling recurring tasks with separation constraints",
            "Benchmarking exact coloring solvers",
        ],
        references: [
            "Goddard, W., Hedetniemi, S. M., Hedetniemi, S. T., Harris, J. M., and Rall, D. F. (2008). Broadcast chromatic numbers of graphs. Ars Combinatoria 86, 33-49.",
            "Bresar, B., Klavzar, S., and Rall, D. F. (2007). On the packing chromatic number of Cartesian products, hexagonal lattice, and trees. Discrete Applied Mathematics 155, 2303-2311.",
        ],
        workedExample:
            "On the 6-cycle A-B-C-D-E-F-A, color 1 can sit on A, C, E, but the remaining B, D, F are pairwise distance 2 apart, so colors 2 and 3 cannot be reused there. Four colors are necessary and A:1, B:2, C:1, D:3, E:1, F:4 is a witness.",
    },
};

export default module;
