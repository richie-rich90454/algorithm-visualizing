/**
 * two-opt-local-search.ts - 2-Opt Local Search for the Traveling Salesman
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A tour visits every point once and returns to the start. The 2-opt move
 * removes two edges (a, b) and (c, d) and reconnects them as (a, c) and (b, d),
 * which is exactly reversing the segment between them. When the removed edges
 * cross, the new tour is shorter. The search scans every pair of non-adjacent
 * edges, applies the first improving reversal, and restarts until a full pass
 * finds no improvement. The result is 2-opt optimal: no single reversal helps.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n³) worst case - O(n²) pairs per improving pass, O(n) passes
 *   Space: O(n) for the tour, points, and edge list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes are the points, placed by their coordinates (graph layout).
 *   - Tour edges are drawn between consecutive points.
 *   - The two candidate edges are YELLOW (comparing); the reconnected edges
 *     after a move are RED (swapped); the final tour is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Works on any symmetric distance, not only Euclidean points.
 *   - Guaranteed to terminate: every accepted move strictly lowers the length.
 *   - 2-opt optimal is only a local optimum; it can miss the global best tour.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT = {
    points: [
        [0, 0],
        [6, 1],
        [5, 5],
        [2, 6],
        [1, 3],
        [4, 3],
    ] as [number, number][],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: [number, number][] } | null) ?? {};
    const points: [number, number][] = Array.isArray(task.points)
        ? task.points
              .filter(
                  (point): point is [number, number] => Array.isArray(point) && point.length >= 2,
              )
              .map((point) => [Number(point[0]) || 0, Number(point[1]) || 0])
        : DEFAULT_INPUT.points;
    const n = points.length;

    const xs = points.map((point) => point[0]);
    const ys = points.map((point) => point[1]);
    const minX = xs.length ? Math.min(...xs) : 0;
    const minY = ys.length ? Math.min(...ys) : 0;
    const scale = 60;
    const nodeX = (index: number): number => 40 + ((points[index]?.[0] ?? 0) - minX) * scale;
    const nodeY = (index: number): number => 40 + ((points[index]?.[1] ?? 0) - minY) * scale;

    const distance = (u: number, v: number): number => {
        const du = (points[u]?.[0] ?? 0) - (points[v]?.[0] ?? 0);
        const dv = (points[u]?.[1] ?? 0) - (points[v]?.[1] ?? 0);
        return Math.hypot(du, dv);
    };

    const tour = Array.from({ length: n }, (_, index) => index);
    let length = 0;
    for (let i = 0; i < n; i += 1)
        length += distance(tour[i] as number, tour[(i + 1) % n] as number);

    let step = 0;
    let moves = 0;

    const makeNodes = (states: Map<number, EntityState>): VisualEntity[] =>
        points.map((_, index) => ({
            id: `node-${index}`,
            type: "node" as const,
            label: String(index),
            value: index,
            state: states.get(index) ?? "idle",
            x: nodeX(index),
            y: nodeY(index),
            width: 26,
            height: 26,
            metadata: { index },
        }));

    const makeEdges = (states: Map<string, EntityState>): VisualEdge[] => {
        const edges: VisualEdge[] = [];
        for (let i = 0; i < n; i += 1) {
            const u = tour[i] as number;
            const v = tour[(i + 1) % n] as number;
            const lo = Math.min(u, v);
            const hi = Math.max(u, v);
            edges.push({
                id: `edge-${lo}-${hi}`,
                sourceId: `node-${u}`,
                targetId: `node-${v}`,
                label: distance(u, v).toFixed(2),
                state: states.get(`${lo}-${hi}`) ?? "idle",
                directed: false,
            });
        }
        return edges;
    };

    const frame = (
        description: string,
        line: number,
        edgeStates: Map<string, EntityState> = new Map(),
        nodeStates: Map<number, EntityState> = new Map(),
        extra: Record<string, number | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeNodes(nodeStates),
        edges: makeEdges(edgeStates),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            length: Number(length.toFixed(6)),
            moves,
            tour: [...tour],
            ...extra,
        },
    });

    yield frame("Initial tour in the order the points were given.", 0);
    step += 1;

    yield frame(`Tour length is ${length.toFixed(3)}; look for crossing edges to remove.`, 1);
    step += 1;

    let improved = true;
    while (improved) {
        improved = false;
        scan: for (let i = 0; i < n; i += 1) {
            for (let j = i + 2; j < n; j += 1) {
                if (i === 0 && j === n - 1) continue;
                const a = tour[i] as number;
                const b = tour[(i + 1) % n] as number;
                const c = tour[j] as number;
                const d = tour[(j + 1) % n] as number;
                const pairKey = new Map<string, EntityState>([
                    [`${Math.min(a, b)}-${Math.max(a, b)}`, "comparing"],
                    [`${Math.min(c, d)}-${Math.max(c, d)}`, "comparing"],
                ]);
                const pairNodes = new Map<number, EntityState>([
                    [a, "comparing"],
                    [b, "comparing"],
                    [c, "comparing"],
                    [d, "comparing"],
                ]);
                yield frame(
                    `Consider edges (${a}, ${b}) and (${c}, ${d}) for a 2-opt exchange.`,
                    2,
                    pairKey,
                    pairNodes,
                    { i, j },
                );
                step += 1;

                const delta = distance(a, c) + distance(b, d) - distance(a, b) - distance(c, d);
                yield frame(
                    `Delta = d(${a},${c}) + d(${b},${d}) - d(${a},${b}) - d(${c},${d}) = ${delta.toFixed(3)}.`,
                    3,
                    pairKey,
                    pairNodes,
                    { delta: Number(delta.toFixed(6)) },
                );
                step += 1;

                if (delta < -1e-9) {
                    let lo = i + 1;
                    let hi = j;
                    while (lo < hi) {
                        const tmp = tour[lo] as number;
                        tour[lo] = tour[hi] as number;
                        tour[hi] = tmp;
                        lo += 1;
                        hi -= 1;
                    }
                    length += delta;
                    moves += 1;
                    const movedEdges = new Map<string, EntityState>([
                        [`${Math.min(a, c)}-${Math.max(a, c)}`, "swapped"],
                        [`${Math.min(b, d)}-${Math.max(b, d)}`, "swapped"],
                    ]);
                    yield frame(
                        `Improving move: reverse positions ${i + 1}..${j} and reconnect (${a}, ${c}) and (${b}, ${d}).`,
                        4,
                        movedEdges,
                        new Map<number, EntityState>([
                            [a, "swapped"],
                            [b, "swapped"],
                            [c, "swapped"],
                            [d, "swapped"],
                        ]),
                    );
                    step += 1;
                    yield frame(`Tour length is now ${length.toFixed(3)}; restart the scan.`, 5);
                    step += 1;
                    improved = true;
                    break scan;
                }
            }
        }
        if (!improved) {
            yield frame(
                `No pair improves the tour - it is 2-opt optimal at length ${length.toFixed(3)}.`,
                6,
            );
            step += 1;
        }
    }

    const finalStates = new Map<string, EntityState>();
    for (let i = 0; i < n; i += 1) {
        const u = tour[i] as number;
        const v = tour[(i + 1) % n] as number;
        finalStates.set(`${Math.min(u, v)}-${Math.max(u, v)}`, "sorted");
    }
    yield frame(
        `Done: the final tour [${tour.join(" -> ")}] has length ${length.toFixed(3)} after ${moves} move(s).`,
        7,
        finalStates,
        new Map(points.map((_, index) => [index, "sorted" as EntityState])),
    );
}

/** The 2-Opt Local Search module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A tour is a closed loop. Removing two edges leaves two paths; the only way to close them into one loop again is to reconnect crosswise, which reverses the middle segment. If the new edges are shorter than the old ones, the tour improves. Repeat until no pair helps.",
        invariants: [
            "The tour always visits every point exactly once.",
            "Every accepted move strictly decreases the tour length.",
            "When the scan ends, no single 2-opt reversal improves the tour.",
        ],
        correctness:
            "Reversing the segment between edges (a, b) and (c, d) produces the tour that uses (a, c) and (b, d) instead; the change in length is exactly delta. Accepting only delta < 0 keeps the tour valid and strictly shorter. Lengths are bounded below by 0, so the process terminates. At termination a complete pass found no negative delta, which is the definition of 2-opt optimality. This proves local optimality, not global optimality, since the search may stop in a local minimum.",
        complexityRationale:
            "One full scan examines O(n²) edge pairs, each with constant work. Each accepted move lowers the length and there can be O(n) non-improving passes in practice, giving O(n³) worst-case time. The tour, points, and edge list each hold O(n) items.",
        uses: [
            "Post-processing a TSP or routing heuristic",
            "Improving vehicle and delivery tours",
            "Teaching local search and exchange arguments",
        ],
        references: [
            "Croes, A Method for Solving Traveling-Salesman Problems, Operations Research, 1958",
            "Applegate, Bixby, Chvatal, and Cook, The Traveling Salesman Problem: A Computational Study",
        ],
        workedExample:
            "On the default six points the initial tour crosses itself. Removing a pair of crossing edges and reversing the middle segment shortens the tour; the search repeats until a full pass finds no improving pair.",
    },
    id: "two-opt-local-search",
    name: "2-Opt Local Search",
    category: "searching",
    complexity: { time: "O(n³)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "graph",
    run,
    pseudocode: [
        "start: read the points and build the tour in order",
        "compute the current tour length L",
        "for each pair of non-adjacent edges (a,b) and (c,d):",
        "delta ← d(a,c) + d(b,d) - d(a,b) - d(c,d)",
        "if delta < 0: reverse the segment b..c (2-opt move)",
        "recompute L ← L + delta and restart the scan",
        "if no pair improves L: the tour is 2-opt optimal",
        "done: return the final tour and its length",
    ],
};

export default module;
