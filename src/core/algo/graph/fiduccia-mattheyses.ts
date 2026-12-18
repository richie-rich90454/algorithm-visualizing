/**
 * fiduccia-mattheyses.ts – Fiduccia-Mattheyses Hypergraph Bisection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Fiduccia-Mattheyses (FM) improves a balanced two-way partition of a
 * hypergraph. A hyperedge ("net") is cut when it has at least one pin on each
 * side. The gain of moving a vertex is the change in the number of cut nets:
 *
 *   +1  when the vertex is the only pin of a net on its side and the net has
 *       pins on the other side (the net becomes uncut),
 *   −1  when the net has no pin on the other side (moving creates a cut),
 *    0  otherwise.
 *
 * One pass visits every vertex exactly once. It repeatedly moves the unlocked
 * vertex with the largest gain, locks it, and updates the gains of its
 * neighbors. Because early moves may lose gain before later ones recover it,
 * the pass remembers the prefix with the best cumulative gain. That prefix is
 * kept when it improves the cut, and the next pass starts from it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(passes · V · (V + P)) with P pins and full gain recomputation
 *   Space: O(V + P) for the hypergraph, sides, and gain table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices on side 0 are BLUE (visited); side 1 is ORANGE (active).
 *   - The vertex being moved is YELLOW (comparing); locked vertices are
 *     PURPLE (highlight).
 *   - Net nodes are RED (error) when cut and GREEN (sorted) otherwise.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The cut never increases: only a pass prefix with positive gain is kept.
 *   - Every pass moves each vertex at most once.
 *   - Ties are broken by vertex order, so the run is deterministic.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/** Input shape: vertices, hyperedges, and an optional starting partition. */
interface FmInput {
    vertices?: string[];
    nets?: string[][];
    partition?: Record<string, number>;
}

type FmExtra = Record<string, number | string | boolean | number[] | string[]>;

/**
 * The Fiduccia-Mattheyses generator.
 *
 * @param input `{ vertices, nets, partition }` – partition maps a vertex to 0
 *        or 1; when omitted the vertices are split in half.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as FmInput | null) ?? {};
    const nets = (
        task.nets ?? [
            ["A", "B", "C"],
            ["B", "D"],
            ["C", "D", "E"],
            ["D", "E", "F"],
            ["A", "F"],
        ]
    ).map((net) => [...net]);
    const vertices = [
        ...new Set([...(task.vertices ?? ["A", "B", "C", "D", "E", "F"]), ...nets.flat()]),
    ];
    const n = vertices.length;
    const index = new Map(vertices.map((label, i) => [label, i]));
    const side: number[] = vertices.map((label, i) =>
        task.partition?.[label] !== undefined
            ? task.partition[label] === 1
                ? 1
                : 0
            : i < Math.ceil(n / 2)
              ? 0
              : 1,
    );
    const netPins: number[][] = nets.map((net) =>
        [...new Set(net.map((label) => index.get(label) ?? -1))].filter((v) => v >= 0),
    );
    const incidence: number[][] = Array.from({ length: n }, () => []);
    netPins.forEach((pins, h) => {
        for (const v of pins) {
            incidence[v]?.push(h);
        }
    });

    const sideSize = (s: number): number => side.filter((value) => value === s).length;
    const counts = (): Array<[number, number]> =>
        netPins.map((pins) => {
            let a = 0;
            let b = 0;
            for (const v of pins) {
                if (side[v] === 0) {
                    a += 1;
                } else {
                    b += 1;
                }
            }
            return [a, b];
        });
    const cutCount = (table: Array<[number, number]>): number =>
        table.filter(([a, b]) => a > 0 && b > 0).length;
    const gainOf = (v: number, table: Array<[number, number]>): number => {
        let gain = 0;
        for (const h of incidence[v] ?? []) {
            const [a, b] = table[h] ?? [0, 0];
            if (side[v] === 0) {
                if (b === 0) {
                    if (a > 1) gain -= 1;
                } else if (a === 1) {
                    gain += 1;
                }
            } else if (a === 0) {
                if (b > 1) gain -= 1;
            } else if (b === 1) {
                gain += 1;
            }
        }
        return gain;
    };

    let table = counts();
    let step = 0;
    let current = -1;
    const locked = new Set<number>();

    const snap = (description: string, line: number, extra: FmExtra = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        vertices.forEach((label, v) => {
            entities.push({
                id: `node-${label}`,
                type: "node",
                label,
                value: label,
                state:
                    v === current
                        ? "comparing"
                        : locked.has(v)
                          ? "highlight"
                          : side[v] === 0
                            ? "visited"
                            : "active",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { side: side[v] ?? 0 },
            });
        });
        const edges: VisualEdge[] = [];
        netPins.forEach((pins, h) => {
            const [a, b] = table[h] ?? [0, 0];
            const cut = a > 0 && b > 0;
            entities.push({
                id: `node-net-${h}`,
                type: "node",
                label: `N${h}`,
                value: h,
                state: cut ? "error" : "sorted",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { net: h },
            });
            for (const v of pins) {
                edges.push({
                    id: `edge-net-${h}-${v}`,
                    sourceId: `node-net-${h}`,
                    targetId: `node-${vertices[v]}`,
                    label: "",
                    state: cut ? "path" : "idle",
                    directed: false,
                });
            }
        });
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                cut: cutCount(table),
                sizes: [sideSize(0), sideSize(1)],
                partition: vertices.map((label, v) => `${label}:${side[v]}`),
                ...extra,
            },
        };
    };

    yield snap(
        `Initial partition: ${vertices.map((label, v) => `${label}=${side[v]}`).join(", ")}.`,
        0,
    );

    const tolerance = Math.max(1, Math.round(n * 0.1));
    const withinBalance = (): boolean =>
        Math.abs(sideSize(0) - n / 2) <= tolerance && Math.abs(sideSize(1) - n / 2) <= tolerance;

    let pass = 0;
    let improved = true;
    while (improved && pass < 10) {
        pass += 1;
        locked.clear();

        // ---- Line 1: the gain of every vertex. ----
        let gains = vertices.map((_, v) => gainOf(v, table));
        yield snap(
            `Pass ${pass}: gains ${vertices.map((label, v) => `${label}:${gains[v]}`).join(", ")}.`,
            1,
            { pass, gains: [...gains] },
        );

        // ---- Line 2: bucket the unlocked vertices by gain. ----
        const bucket = new Map<number, string[]>();
        vertices.forEach((label, v) => {
            const g = gains[v] ?? 0;
            const list = bucket.get(g) ?? [];
            list.push(label);
            bucket.set(g, list);
        });
        yield snap(
            `Buckets: ${[...bucket.entries()]
                .sort((a, b) => b[0] - a[0])
                .map(([g, list]) => `${g}→[${list.join(",")}]`)
                .join(" ")}.`,
            2,
            { pass, buckets: [...bucket.keys()].sort((a, b) => b - a) },
        );

        const moves: Array<{ v: number; from: number; gain: number; cumulative: number }> = [];
        let cumulative = 0;
        let bestCumulative = 0;
        let bestPrefix = 0;

        for (let k = 0; k < n; k += 1) {
            // ---- Line 4: the best legal unlocked vertex. ----
            let pick = -1;
            let pickGain = Number.NEGATIVE_INFINITY;
            for (let v = 0; v < n; v += 1) {
                if (locked.has(v)) {
                    continue;
                }
                const g = gains[v] ?? 0;
                if (g > pickGain) {
                    pick = v;
                    pickGain = g;
                }
            }
            if (pick < 0) {
                break;
            }
            // Enforce the balance window when the move would leave it.
            const from = side[pick] ?? 0;
            side[pick] = 1 - from;
            if (!withinBalance()) {
                side[pick] = from;
                locked.add(pick);
                continue;
            }
            side[pick] = from;

            current = pick;
            yield snap(`Pick ${vertices[pick]} with gain ${pickGain} (side ${from}).`, 4, {
                pass,
                gain: pickGain,
            });

            side[pick] = 1 - from;
            locked.add(pick);
            cumulative += pickGain;
            moves.push({ v: pick, from, gain: pickGain, cumulative });
            table = counts();

            yield snap(
                `Move ${vertices[pick]} from side ${from} to ${1 - from} (gain ${pickGain}, cumulative ${cumulative}, cut ${cutCount(table)}).`,
                5,
                { pass, gain: pickGain, cumulative, cut: cutCount(table) },
            );

            // ---- Line 6: recompute gains after the move. ----
            gains = vertices.map((_, v) => gainOf(v, table));
            yield snap(`Recomputed gains after locking ${vertices[pick]}.`, 6, {
                pass,
                gains: [...gains],
            });

            // ---- Line 7: remember the best prefix. ----
            if (cumulative > bestCumulative) {
                bestCumulative = cumulative;
                bestPrefix = moves.length;
            }
            yield snap(
                `Best prefix so far: ${bestPrefix} move(s), cumulative gain ${bestCumulative}.`,
                7,
                { pass, bestCumulative, bestPrefix },
            );
        }

        // ---- Line 8: keep the best prefix or stop. ----
        if (bestCumulative > 0) {
            for (let i = moves.length - 1; i >= bestPrefix; i -= 1) {
                const move = moves[i];
                if (move) {
                    side[move.v] = move.from;
                }
            }
            table = counts();
            current = -1;
            yield snap(
                `Keep the best prefix of pass ${pass}: cumulative gain ${bestCumulative}.`,
                8,
                { pass, bestCumulative, bestPrefix },
            );
        } else {
            for (let i = moves.length - 1; i >= 0; i -= 1) {
                const move = moves[i];
                if (move) {
                    side[move.v] = move.from;
                }
            }
            table = counts();
            current = -1;
            improved = false;
            yield snap(`No positive prefix in pass ${pass} – revert every move and stop.`, 8, {
                pass,
                bestCumulative: 0,
            });
        }
        yield snap(`Pass ${pass} finished: cut ${cutCount(table)}.`, 3, {
            pass,
            cut: cutCount(table),
        });
    }

    // ---- Line 9: the answer. ----
    current = -1;
    locked.clear();
    yield snap(
        `Done – best cut ${cutCount(table)} for partition ${vertices
            .map((label, v) => `${label}=${side[v]}`)
            .join(", ")}.`,
        9,
        { partition: vertices.map((label, v) => `${label}:${side[v]}`) },
    );
}

/** The FM bisection module, registered with the engine. */
const module: AlgorithmModule = {
    id: "fiduccia-mattheyses",
    name: "Fiduccia-Mattheyses Bisection",
    category: "graph",
    complexity: { time: "O(passes · V · (V + P))", space: "O(V + P)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E", "F"],
        nets: [
            ["A", "B", "C"],
            ["B", "D"],
            ["C", "D", "E"],
            ["D", "E", "F"],
            ["A", "F"],
        ],
        partition: { A: 0, B: 0, C: 0, D: 1, E: 1, F: 1 },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the hypergraph and an initial balanced partition",
        "gain(v) ← change in the cut if v moves to the other side",
        "bucket every unlocked vertex by its gain",
        "for each pass, repeat",
        "  pick the unlocked vertex with the largest gain",
        "  move it, lock it, and add its gain to the running total",
        "  recompute the gains of the unlocked vertices",
        "  remember the prefix with the best running total",
        "  if the best prefix improves the cut, keep it; otherwise stop",
        "done: report the best partition and its cut size",
    ],
    education: {
        intuition:
            "A net is cut when it has pins on both sides, so a vertex is valuable to move exactly when it is the last pin of its side on a cut net. That is its gain: +1 for every net it would un-cut, −1 for every net it would cut. FM greedily takes the best move, locks the vertex so it cannot move twice in a pass, and keeps a running total. Since a bad move can unlock good ones later, the pass reviews its whole history and keeps only the best prefix.",
        invariants: [
            "Every vertex moves at most once per pass, because moved vertices are locked.",
            "The running total equals the cut after the current prefix minus the cut at the start of the pass.",
            "The partition stays inside the balance window after every kept move.",
            "The cut never increases at the end of a pass, since only positive prefixes are kept.",
        ],
        correctness:
            "The gain formula is exactly the change in the cut for moving one vertex: only nets containing it can change status, and the three cases cover becoming uncut, becoming cut, and staying cut. Greedily choosing the largest gain is a heuristic, not an optimality guarantee, but the prefix bookkeeping guarantees that the pass never returns a partition worse than the one it started from. Repeating passes gives a locally optimal partition with respect to single-vertex moves: when a pass has no positive prefix, no single move improves the cut.",
        complexityRationale:
            "A pass performs V moves. Recomputing every gain after a move costs O(V + P) because each vertex scans its incident pins, so a pass is O(V(V + P)). The number of passes is bounded by the (finite) number of improving prefixes, and in practice a handful suffice. The hypergraph, side array, and gain table use O(V + P) space.",
        uses: [
            "VLSI cell placement and circuit partitioning",
            "Load balancing across machines in distributed computing",
            "Clustering and community detection on hypergraphs",
            "Sparse matrix ordering by nested dissection",
        ],
        references: [
            "C. M. Fiduccia and R. M. Mattheyses, A linear-time heuristic for improving network partitions, DAC 1982",
            "B. W. Kernighan and S. Lin, An efficient heuristic procedure for partitioning graphs, Bell System Technical Journal, 1970",
            "G. Karypis and V. Kumar, A fast and high quality multilevel scheme for partitioning irregular graphs, SIAM J. Scientific Computing, 1998",
        ],
        workedExample:
            "With A, B, C on side 0 and D, E, F on side 1, the cut nets are {B,D}, {C,D,E}, and {A,F}. Moving D to side 0 would un-cut {B,D} and {C,D,E} but cut {D,E,F}: gain +1. Moving A to side 1 would un-cut {A,F} but cut {A,B,C}: gain 0. FM takes D first, then the pass may recover by moving another vertex, and the best prefix is kept.",
    },
};

export default module;
