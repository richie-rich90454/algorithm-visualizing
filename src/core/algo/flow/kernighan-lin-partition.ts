/**
 * kernighan-lin-partition.ts – Kernighan–Lin Graph Bisection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Splits a weighted undirected graph into two equal halves while trying to
 * minimize the total weight of edges between them. The heuristic is a
 * sequence of passes. In each pass every vertex is unlocked, and the algorithm
 * repeatedly swaps the best unlocked pair, one from each side, locking both.
 * The gain of a swap is
 *
 *   D(a) + D(b) − 2·w(a, b),   D(x) = external(x) − internal(x),
 *
 * where internal and external are measured against x's current side. After
 * n/2 swaps the pass keeps the prefix with the best cumulative gain and rolls
 * the rest back. Passes repeat until no prefix improves.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(P · V³) – pair gains recomputed each swap over P passes
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Side A vertices are GREEN (sorted), side B GREY (unvisited).
 *   - The swapped pair is PURPLE (pivot).
 *   - Cut edges are RED (error); internal edges are BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Accepts only improvements, so the cut weight never increases.
 *   - Ends at a swap-local optimum, not necessarily a global one.
 *   - Rolling back to the best prefix is what escapes a bad first swap.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

type WeightedEdge = [string, string, number];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { vertices?: string[]; edges?: WeightedEdge[] } | null) ?? {};
    const vertices = task.vertices ?? ["A", "D", "E", "B", "C", "F"];
    const edgeList: WeightedEdge[] = task.edges ?? [
        ["A", "B", 5],
        ["A", "C", 5],
        ["B", "C", 5],
        ["D", "E", 5],
        ["D", "F", 5],
        ["E", "F", 5],
        ["A", "D", 1],
    ];
    const index = new Map(vertices.map((v, i) => [v, i] as const));
    const n = vertices.length;
    const half = Math.floor(n / 2);

    const weight = new Map<string, number>();
    for (const [u, v, w] of edgeList) {
        const k = [u, v].sort().join("|");
        weight.set(k, (weight.get(k) ?? 0) + w);
    }
    const w = (a: string, b: string): number => weight.get([a, b].sort().join("|")) ?? 0;

    const inA = new Array<boolean>(n).fill(true);
    for (let i = half; i < n; i += 1) inA[i] = false;

    const nodes = makeGraphNodes(vertices.length > 0 ? vertices : ["A"]);
    const edges = edgeList.map(([u, v], e) => ({
        id: `edge-${e}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(edgeList[e]?.[2] ?? 0),
        state: "idle" as EntityState,
        directed: false,
    }));

    const cut = (): number => {
        let total = 0;
        for (const [u, v, c] of edgeList) {
            const iu = index.get(u) ?? 0;
            const iv = index.get(v) ?? 0;
            if (inA[iu] !== inA[iv]) total += c;
        }
        return total;
    };
    const external = (i: number): number => {
        let total = 0;
        for (const [u, v, c] of edgeList) {
            const iu = index.get(u) ?? 0;
            const iv = index.get(v) ?? 0;
            if (iu !== i && iv !== i) continue;
            const other = iu === i ? iv : iu;
            if (inA[other] !== inA[i]) total += c;
        }
        return total;
    };
    const internal = (i: number): number => {
        let total = 0;
        for (const [u, v, c] of edgeList) {
            const iu = index.get(u) ?? 0;
            const iv = index.get(v) ?? 0;
            if (iu !== i && iv !== i) continue;
            const other = iu === i ? iv : iu;
            if (inA[other] === inA[i]) total += c;
        }
        return total;
    };
    const partString = (): string => {
        const a: string[] = [];
        const b: string[] = [];
        vertices.forEach((v, i) => (inA[i] ? a : b).push(v));
        return `${a.sort().join(",")}|${b.sort().join(",")}`;
    };

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        let cutValue = 0;
        edges.forEach((edge, e) => {
            const [u, v] = edgeList[e] as WeightedEdge;
            const crossing = inA[index.get(u) ?? 0] !== inA[index.get(v) ?? 0];
            edge.state = crossing ? "error" : "active";
            if (crossing) cutValue += edgeList[e]?.[2] ?? 0;
        });
        nodes.forEach((node, i) => {
            node.state = inA[i] ? "sorted" : "unvisited";
        });
        return {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "graph" as const,
            meta: { cut: cutValue, partition: partString(), ...meta },
        };
    };

    yield snap(
        `Kernighan–Lin on ${n} vertices: starting cut is ${cut()}.`,
        0,
        { pass: 0, gain: 0 },
    );
    step += 1;

    let pass = 0;
    for (;;) {
        pass += 1;
        yield snap(`Pass ${pass}: unlock every vertex.`, 1, { pass, gain: 0 });
        step += 1;
        const locked = new Set<number>();
        const records: Array<{ a: number; b: number; gain: number; cumulative: number }> = [];
        let cumulative = 0;

        yield snap(`Initial cut for this pass is ${cut()}.`, 2, { pass, gain: 0 });
        step += 1;

        const pairs = Math.min(half, Math.floor((n - half)));
        for (let k = 0; k < pairs; k += 1) {
            let bestGain = -Infinity;
            let bestA = -1;
            let bestB = -1;
            for (let i = 0; i < n; i += 1) {
                if (locked.has(i) || !inA[i]) continue;
                const di = external(i) - internal(i);
                for (let j = 0; j < n; j += 1) {
                    if (locked.has(j) || inA[j]) continue;
                    const dj = external(j) - internal(j);
                    const gain = di + dj - 2 * w(vertices[i] as string, vertices[j] as string);
                    if (gain > bestGain) {
                        bestGain = gain;
                        bestA = i;
                        bestB = j;
                    }
                }
            }
            if (bestA < 0 || bestB < 0) break;

            if (k === 0) {
                yield snap(
                    `D values computed; best pair ${vertices[bestA]}–${vertices[bestB]} has gain ${bestGain}.`,
                    3,
                    { pass, gain: bestGain },
                );
                step += 1;
                yield snap(`Applying gain D(a) + D(b) − 2·w(a, b) = ${bestGain}.`, 4, {
                    pass,
                    gain: bestGain,
                });
                step += 1;
            }

            inA[bestA] = false;
            inA[bestB] = true;
            locked.add(bestA);
            locked.add(bestB);
            cumulative += bestGain;
            records.push({ a: bestA, b: bestB, gain: bestGain, cumulative });

            const frame = snap(
                `Swap ${vertices[bestA]} and ${vertices[bestB]}: gain ${bestGain}, cumulative ${cumulative}.`,
                5,
                { pass, gain: bestGain },
            );
            for (const id of [`node-${vertices[bestA]}`, `node-${vertices[bestB]}`]) {
                const node = frame.entities.find((entity) => entity.id === id);
                if (node) node.state = "pivot";
            }
            yield frame;
            step += 1;
        }

        let bestPrefix = 0;
        let bestCumulative = 0;
        records.forEach((record, i) => {
            if (record.cumulative > bestCumulative) {
                bestCumulative = record.cumulative;
                bestPrefix = i + 1;
            }
        });

        yield snap(
            `Best prefix keeps ${bestPrefix} swap(s) for a cumulative gain of ${bestCumulative}.`,
            6,
            { pass, gain: bestCumulative },
        );
        step += 1;

        for (let i = records.length - 1; i >= bestPrefix; i -= 1) {
            const record = records[i] as { a: number; b: number };
            inA[record.a] = true;
            inA[record.b] = false;
        }
        yield snap(
            bestCumulative > 0
                ? `Rolled back to the best prefix: cut is now ${cut()}.`
                : `No prefix improves the cut; keeping the original partition with cut ${cut()}.`,
            7,
            { pass, gain: bestCumulative },
        );
        step += 1;

        if (bestCumulative <= 0) break;
    }

    yield snap(
        `Done: cut ${cut()} with partition ${partString()} after ${pass} pass(es).`,
        8,
        { pass, gain: 0, finalCut: cut() },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Swap vertices between the two halves to shrink the cut. Each swap's gain depends on how many edges a vertex has across the cut versus inside its own side. Because a good swap can enable a better later one, the pass records every prefix and keeps the best, then repeats.",
        invariants: [
            "The two halves always contain the same number of vertices.",
            "Each pass locks a vertex after it has been swapped once.",
            "The accepted cut never exceeds the previous one.",
        ],
        correctness:
            "The gain formula is exactly the change in cut weight for a swap, since edges to the other side stop crossing and edges to the same side start crossing, with the swapped pair counted twice and corrected by −2w. Keeping only the best prefix guarantees monotone improvement. The process stops at a partition where no single swap helps, a local optimum.",
        complexityRationale:
            "A pass performs V/2 swaps, each evaluating O(V²) pairs with O(V) degree sums, so a pass costs O(V³). With P passes the total is O(P · V³), and the graph uses O(V + E) space.",
        uses: [
            "VLSI circuit placement and wire-length minimization",
            "Graph clustering and community detection seeds",
            "Load balancing across two servers",
        ],
        references: [
            "Kernighan and Lin, An Efficient Heuristic Procedure for Partitioning Graphs (1970)",
            "Fiduccia and Mattheyses, A Linear-Time Heuristic for Improving Network Partitions (1982)",
        ],
        workedExample:
            "The default graph has two 5-weighted triangles joined by a single edge A–D of weight 1. Starting from A,D,E | B,C,F the cut is 20. Swaps peel the triangles apart and roll back to the best prefix, ending near the optimal cut of 1.",
    },
    id: "kernighan-lin-partition",
    name: "Kernighan–Lin Partitioning",
    category: "flow",
    complexity: { time: "O(P·V³)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "D", "E", "B", "C", "F"],
        edges: [
            ["A", "B", 5],
            ["A", "C", 5],
            ["B", "C", 5],
            ["D", "E", 5],
            ["D", "F", 5],
            ["E", "F", 5],
            ["A", "D", 1],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "split vertices into equal parts A and B",
        "repeat a pass while the best prefix improves the cut",
        "unlock every vertex and set cumulative gain ← 0",
        "for each pair a in A, b in B compute D(a), D(b)",
        "gain(a, b) ← D(a) + D(b) − 2·w(a, b)",
        "pick the best pair, swap it, lock both, record the gain",
        "after all pairs, find the prefix with maximum cumulative gain",
        "roll back to that prefix if it improves the cut",
        "done: report the final cut and partition",
    ],
};

export default module;
