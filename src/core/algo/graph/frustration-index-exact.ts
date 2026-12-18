/**
 * frustration-index-exact.ts – Frustration Index by Branch and Bound
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A signed graph is balanced when its vertices can be split into two sides
 * with every positive edge inside a side and every negative edge across.
 * Real graphs rarely balance perfectly, so the frustration index asks for the
 * split that violates the fewest edges. That number is the minimum number of
 * edges to delete before the graph becomes balanced.
 *
 * The search fixes vertex 0 on the plus side to kill the global sign flip,
 * assigns the rest one at a time, and prunes as soon as the partial violation
 * count can no longer beat the best complete assignment found so far.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^(V-1) · E) worst case, much less with pruning
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Plus-side vertices are BLUE (active), minus-side ORANGE (visited).
 *   - The vertex being assigned is YELLOW (comparing).
 *   - Violating edges are RED (error), satisfied edges GREEN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Flipping every side leaves the cost unchanged, so fixing vertex 0 loses
 *     nothing.
 *   - The partial cost is a lower bound: assigning more vertices can only add
 *     violations.
 *   - A tree is always balanced, so its frustration index is 0.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type SignedEdge = [string, string, number];
type Meta = Record<string, number | string | boolean | string[]>;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { edges?: SignedEdge[] } | null) ?? {};
    const signed: SignedEdge[] = task.edges ?? [
        ["A", "B", -1],
        ["B", "C", -1],
        ["C", "A", -1],
        ["C", "D", 1],
        ["D", "E", -1],
        ["E", "A", 1],
    ];

    const labels = [...new Set(signed.flatMap(([a, b]) => [a, b]))].sort();
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const edges = signed
        .filter(([a, b]) => a !== b)
        .map(([a, b, sign]) => ({
            u: index.get(a) as number,
            v: index.get(b) as number,
            sign: sign < 0 ? -1 : 1,
        }));

    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const byId = new Map(nodes.map((node) => [node.id, node]));

    const side: number[] = Array<number>(n).fill(0);
    let current = -1;
    let best = edges.length;
    let bestSide: number[] = [];
    let step = 0;

    const snap = (description: string, line: number, meta: Meta = {}): VisualFrame => {
        for (const node of nodes) {
            const i = index.get(String(node.value)) ?? 0;
            node.state =
                i === current
                    ? "comparing"
                    : side[i] === 1
                      ? "active"
                      : side[i] === -1
                        ? "visited"
                        : "unvisited";
        }
        const visualEdges = edges.map((edge, k) => {
            const assigned = side[edge.u] !== 0 && side[edge.v] !== 0;
            const violates = assigned
                ? edge.sign > 0
                    ? side[edge.u] !== side[edge.v]
                    : side[edge.u] === side[edge.v]
                : false;
            return {
                id: `edge-${labels[edge.u]}-${labels[edge.v]}-${k}`,
                sourceId: `node-${labels[edge.u]}`,
                targetId: `node-${labels[edge.v]}`,
                label: edge.sign < 0 ? "-" : "+",
                state: (assigned
                    ? violates
                        ? "error"
                        : "path"
                    : edge.u === current || edge.v === current
                      ? "comparing"
                      : "idle") as EntityState,
                directed: false,
            };
        });
        return {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                best,
                assigned: side.filter((value) => value !== 0).length,
                ...meta,
            },
        };
    };
    const emit = (description: string, line: number, meta: Meta = {}): VisualFrame => {
        const frame = snap(description, line, meta);
        step += 1;
        return frame;
    };

    if (n === 0) {
        yield emit("Done: no signed edges, so the frustration index is 0.", 7, {
            frustration: 0,
            bestPartition: [],
        });
        return;
    }

    side[0] = 1;
    const MAX_VERTICES = 16;
    if (n > MAX_VERTICES) {
        yield emit(
            `Input has ${n} vertices; the exact branch-and-bound is capped at ${MAX_VERTICES}, so the frustration index is undecided.`,
            0,
            { frustration: "undecided", capped: true },
        );
        return;
    }
    yield emit(
        `Signed graph on ${n} vertices with ${edges.length} edge(s); fix ${labels[0]} on the plus side.`,
        0,
    );
    yield emit(`Initial upper bound best = ${best} (violate every edge).`, 1);

    const partialCost = (): number => {
        let cost = 0;
        for (const edge of edges) {
            if (side[edge.u] === 0 || side[edge.v] === 0) {
                continue;
            }
            const same = side[edge.u] === side[edge.v];
            if ((edge.sign > 0 && !same) || (edge.sign < 0 && same)) {
                cost += 1;
            }
        }
        return cost;
    };

    function* assign(position: number): Generator<VisualFrame, void, unknown> {
        if (position >= n) {
            return;
        }
        current = position;
        yield emit(`Extend the assignment to ${labels[position]}.`, 2);
        for (const choice of [1, -1]) {
            side[position] = choice;
            const cost = partialCost();
            yield emit(
                `${labels[position]} ← ${choice === 1 ? "plus" : "minus"}: partial cost ${cost}.`,
                3,
                {
                    vertex: labels[position] as string,
                    choice: choice === 1 ? "plus" : "minus",
                    cost,
                },
            );

            if (cost < best) {
                if (position === n - 1) {
                    best = cost;
                    bestSide = [...side];
                    yield emit(`Complete assignment with cost ${cost}: new best.`, 4, {
                        cost,
                        bestPartition: labels.map(
                            (label, i) => `${label}:${bestSide[i] === 1 ? "+" : "-"}`,
                        ),
                    });
                } else {
                    yield emit(`Cost ${cost} < best ${best}: extend this branch.`, 5, {
                        cost,
                        pruned: false,
                    });
                    yield* assign(position + 1);
                }
            } else {
                yield emit(`Cost ${cost} ≥ best ${best}: prune this branch.`, 5, {
                    cost,
                    pruned: true,
                });
            }

            side[position] = 0;
            current = position;
            yield emit(`Undo ${labels[position]} and try the other side.`, 6, {
                vertex: labels[position] as string,
            });
        }
        current = -1;
    }

    if (n === 1) {
        best = 0;
        bestSide = [1];
        yield emit("Single vertex: any assignment has cost 0.", 4, { cost: 0 });
    } else {
        yield* assign(1);
    }

    yield emit(
        `Done: frustration index ${best}, achieved by ${labels.map((label, i) => `${label}:${bestSide[i] === 1 ? "+" : "-"}`).join(" ")}.`,
        7,
        {
            frustration: best,
            bestPartition: labels.map((label, i) => `${label}:${bestSide[i] === 1 ? "+" : "-"}`),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Balance is a two-coloring promise: positive edges want equal colors, negative edges want different ones. When cycles disagree, some edge must lose. Frustration is the smallest possible number of losers, found by trying colorings and keeping the cheapest. Fixing one vertex removes the symmetry that colors and their global flip are the same.",
        invariants: [
            "The cost of a partial assignment only grows as more vertices are colored.",
            "Pruning a branch at cost ≥ best cannot discard a strictly better solution.",
            "Flipping all colors leaves every edge's satisfaction unchanged.",
        ],
        correctness:
            "Every complete coloring is explored unless its partial cost already reaches the best known complete cost. Since extending a coloring never lowers the cost, a pruned branch cannot contain a better solution. The recorded best is therefore the minimum over all colorings, which is exactly the frustration index.",
        complexityRationale:
            "With vertex 0 fixed there are 2^(V-1) colorings, and each partial cost scan touches E edges, giving O(2^(V-1) · E) worst-case time. Pruning usually cuts this drastically. The side array and edge list use O(V + E) space.",
        uses: [
            "Measuring how close a signed social network is to balance",
            "Finding the minimum edge deletion that makes a signed graph balanced",
            "Ground-state energy of small Ising spin glasses",
            "Evaluating clustering quality in signed graphs",
        ],
        references: [
            "Harary, On the notion of balance of a signed graph (1953)",
            "Aref and Wilson, Balance in signed graphs (2019)",
            "Barahona, On the computational complexity of Ising spin glass models (1982)",
        ],
        workedExample:
            "A triangle with three negative edges cannot be balanced: any two-coloring puts two negatives across and one inside, so the frustration index is 1. A tree is always balanced, so its frustration index is 0 regardless of the signs.",
    },
    id: "frustration-index-exact",
    name: "Frustration Index (Exact)",
    category: "graph",
    complexity: { time: "O(2^(V-1) · E)", space: "O(V + E)" },
    defaultInput: {
        edges: [
            ["A", "B", -1],
            ["B", "C", -1],
            ["C", "A", -1],
            ["C", "D", 1],
            ["D", "E", -1],
            ["E", "A", 1],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the signed graph and fix vertex 0 to the plus side",
        "best ← number of signed edges",
        "for each assignment of the remaining vertices to plus or minus",
        "cost ← positives crossing the partition + negatives inside a side",
        "if cost < best, record the assignment as the new best",
        "if cost >= best, prune the branch; otherwise extend it",
        "undo the assignment and try the other side",
        "done: report the minimum cost (frustration index) and a best partition",
    ],
};

export default module;
