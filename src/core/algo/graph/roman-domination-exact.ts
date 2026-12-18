/**
 * roman-domination-exact.ts - Roman Domination Number
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Roman dominating function labels every vertex 0, 1, or 2 so that every
 * vertex labeled 0 has a neighbor labeled 2. Its weight is the sum of the
 * labels, and the Roman domination number is the minimum possible weight.
 *
 * For a fixed set S of vertices labeled 2, every vertex outside S that has no
 * neighbor in S must be labeled 1, while every other vertex outside S can be
 * labeled 0. The best weight for that S is therefore
 *
 *   2 * |S| + |{ v not in S : no neighbor of v lies in S }|.
 *
 * Minimizing over all subsets S is exact and costs O(2^V) sets.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V * (V + E)) over all subsets
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices in the current legion S are active.
 *   - Vertices forced to label 1 are comparing.
 *   - The best legion found so far is highlighted.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every dominating set gives a Roman dominating function, so the Roman
 *     number is at most twice the domination number.
 *   - The Roman number is at least the domination number.
 *   - A single vertex labeled 2 can dominate itself and all its neighbors.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

const MAX_VERTICES = 12;

function popcount(mask: number): number {
    let count = 0;
    for (let bits = mask; bits > 0; bits &= bits - 1) {
        count += 1;
    }
    return count;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { adjacency?: Record<string, string[]> } | null) ?? {};
    const adjacency: Record<string, string[]> = task.adjacency ?? {
        A: ["B", "C"],
        B: ["A", "D"],
        C: ["A", "E"],
        D: ["B", "F"],
        E: ["C", "F"],
        F: ["D", "E"],
    };

    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const known = new Set(vertices);
    const nodes = makeGraphNodes(vertices);
    const neighborSets = new Map<string, Set<string>>(
        vertices.map((vertex) => [vertex, new Set<string>()]),
    );
    for (const [u, targets] of Object.entries(adjacency)) {
        for (const rawTarget of targets) {
            const v = String(rawTarget);
            if (u === v || !known.has(u) || !known.has(v)) continue;
            neighborSets.get(u)?.add(v);
            neighborSets.get(v)?.add(u);
        }
    }

    const seen = new Set<string>();
    const pairs: Array<[string, string]> = [];
    for (const a of vertices) {
        for (const b of neighborSets.get(a) ?? []) {
            if (a >= b) {
                continue;
            }
            const key = `${a}|${b}`;
            if (seen.has(key)) {
                continue;
            }
            seen.add(key);
            pairs.push([a, b]);
        }
    }
    const visualEdges: VisualEdge[] = pairs.map(([a, b]) => ({
        id: `edge-${a}-${b}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const n = vertices.length;
    const bitOf = new Map(vertices.map((vertex, index) => [vertex, 1 << index] as const));
    const total = 1 << n;
    let best = Number.POSITIVE_INFINITY;
    let bestMask = 0;
    let step = 0;

    const snapshot = (
        line: number,
        description: string,
        mask: number,
        forced: string[],
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const forcedSet = new Set(forced);
        for (const node of nodes) {
            const label = String(node.value);
            if ((mask & (bitOf.get(label) ?? 0)) !== 0) {
                node.state = "active";
            } else if (forcedSet.has(label)) {
                node.state = "comparing";
            } else if ((bestMask & (bitOf.get(label) ?? 0)) !== 0) {
                node.state = "highlight";
            } else {
                node.state = "unvisited";
            }
        }
        for (const edge of visualEdges) {
            const a = edge.sourceId.replace("node-", "");
            const b = edge.targetId.replace("node-", "");
            const inA = (mask & (bitOf.get(a) ?? 0)) !== 0;
            const inB = (mask & (bitOf.get(b) ?? 0)) !== 0;
            edge.state = inA && inB ? "active" : inA || inB ? "comparing" : "idle";
        }
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({ ...node })),
            edges: visualEdges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                subset: vertices.filter((_v, index) => (mask & (1 << index)) !== 0),
                weight: Number.isFinite(best) ? best : null,
                romanNumber: Number.isFinite(best) ? best : null,
                ...meta,
            },
        };
    };

    yield snapshot(0, "Start: no legion chosen yet.", 0, []);

    if (n > MAX_VERTICES) {
        yield snapshot(
            7,
            `Input has ${n} vertices; the exact subset search is capped at ${MAX_VERTICES}, so the Roman domination number is undecided.`,
            0,
            [],
            { romanNumber: "undecided", capped: true },
        );
        return;
    }

    for (let mask = 0; mask < total; mask += 1) {
        const subset = vertices.filter((_v, index) => (mask & (1 << index)) !== 0);
        yield snapshot(1, `Consider legion S = {${subset.join(", ")}}.`, mask, []);

        let weight = 2 * popcount(mask);
        yield snapshot(2, `Legion weight starts at 2 * |S| = ${weight}.`, mask, [], {
            currentWeight: weight,
        });

        const forced: string[] = [];
        for (const vertex of vertices) {
            if ((mask & (bitOf.get(vertex) ?? 0)) !== 0) {
                continue;
            }
            yield snapshot(3, `Check whether ${vertex} has a neighbor in S.`, mask, forced);

            const dominated = [...(neighborSets.get(vertex) ?? [])].some(
                (neighbor) => (mask & (bitOf.get(neighbor) ?? 0)) !== 0,
            );
            if (!dominated) {
                forced.push(vertex);
                weight += 1;
                yield snapshot(
                    4,
                    `${vertex} is undominated, so it must be labeled 1 (weight ${weight}).`,
                    mask,
                    forced,
                    { currentWeight: weight },
                );
            }
        }

        if (weight < best) {
            best = weight;
            bestMask = mask;
            yield snapshot(5, `New best Roman weight ${best} for S.`, mask, forced, {
                currentWeight: weight,
            });
        }
    }

    const bestSubset = vertices.filter((_v, index) => (bestMask & (1 << index)) !== 0);
    const romanFunction: Record<string, number> = {};
    for (const vertex of vertices) {
        if ((bestMask & (bitOf.get(vertex) ?? 0)) !== 0) {
            romanFunction[vertex] = 2;
        } else {
            const dominated = [...(neighborSets.get(vertex) ?? [])].some(
                (neighbor) => (bestMask & (bitOf.get(neighbor) ?? 0)) !== 0,
            );
            romanFunction[vertex] = dominated ? 0 : 1;
        }
    }
    yield snapshot(
        6,
        `Best legion {${bestSubset.join(", ")}} gives labels ${Object.entries(romanFunction)
            .map(([v, label]) => `${v}=${label}`)
            .join(", ")}.`,
        bestMask,
        [],
        { function: romanFunction },
    );

    yield snapshot(7, `Roman domination number is ${best}.`, bestMask, [], {
        function: romanFunction,
    });
}

const module: AlgorithmModule = {
    id: "roman-domination-exact",
    name: "Roman Domination",
    category: "graph",
    complexity: { time: "O(2^V * (V + E))", space: "O(V + E)" },
    defaultInput: {
        adjacency: {
            A: ["B", "C"],
            B: ["A", "D"],
            C: ["A", "E"],
            D: ["B", "F"],
            E: ["C", "F"],
            F: ["D", "E"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "set best <- infinity and best legion <- empty",
        "for every subset S of the vertices",
        "  weight <- 2 * |S|",
        "  for every vertex v not in S",
        "    if v has no neighbor in S: weight <- weight + 1",
        "  if weight < best: best <- weight and best legion <- S",
        "build f: 2 on the best legion, 1 on undominated vertices, 0 elsewhere",
        "report best as the Roman domination number",
    ],
    education: {
        intuition:
            "A vertex labeled 2 defends itself and all of its neighbors, like a legion stationed there. Vertices labeled 1 defend only themselves. Once the legion S is fixed, the cheapest completion is forced: any vertex outside S with no legion neighbor must pay 1, and every other vertex can be 0. So the whole problem reduces to choosing S.",
        invariants: [
            "Every vertex outside S either has a neighbor in S or is counted in the weight as a 1.",
            "The weight of a subset is never below its legion cost 2|S|.",
            "The best weight only decreases as subsets are scanned.",
        ],
        correctness:
            "For any Roman dominating function let S be its vertices labeled 2. Every vertex outside S without a neighbor in S cannot be 0, so it contributes at least 1, and the function weighs at least the formula's value for S. Conversely the labels described by the formula are valid, so the minimum over S equals the Roman domination number.",
        complexityRationale:
            "There are 2^V subsets, and each scans V vertices against their neighbor sets, costing O(2^V (V + E)). The graph, the current subset, and the best subset are the only stored structures, so space is O(V + E).",
        uses: [
            "Defensive resource placement on networks",
            "Teaching combinatorial optimization by subset search",
            "Modeling two-level protection in infrastructure graphs",
        ],
        references: [
            "Cockayne, Dreyer, Hedetniemi and Hedetniemi, Roman domination in graphs, Discrete Mathematics 2004",
            "ReVelle and Rosing, Defendens imperium romanum, Mathematical and Computer modeling 2000",
        ],
        workedExample:
            "On a path A-B-C, choose S = {B}. Both A and C are adjacent to B, so the weight is 2 and the labels are A=0, B=2, C=0. No single legion covers a path of four vertices entirely, so on A-B-C-D the best is S = {B, D} or {A, C} with weight 4, or S = {B} plus C labeled 1, also weight 3, which is optimal.",
    },
};

export default module;
