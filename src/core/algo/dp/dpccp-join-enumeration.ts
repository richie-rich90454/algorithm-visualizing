/**
 * dpccp-join-enumeration.ts - DPccp Join Enumeration
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Join ordering picks how to combine relations so that intermediate results
 * stay small. DPccp enumerates only connected subgraph pairs (csg-cmp pairs):
 * if a relation set U is split into two parts, both parts must be connected and
 * a join predicate must connect them, otherwise the split is a cross product
 * that a connected plan never needs.
 *
 *   best[U] = min over splits (S1, S2) of
 *             best[S1] + best[S2] + cardinality(S1) * cardinality(S2)
 *
 * with best[{r}] = 0. The third term models the intermediate result produced
 * by joining the two parts.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(3^n) for the split enumeration
 *   Space: O(2^n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes are relations, edges are join predicates.
 *   - Left parts are active, right parts comparing, and a union with a new
 *     best plan turns sorted.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every considered split has both parts connected and joined by an edge.
 *   - best[U] never increases from one candidate to the next.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

/**
 * Build node and edge entities for a query graph.
 *
 * @param relations Relation cardinalities.
 * @param edges Join predicates.
 * @param states Optional node index to state overrides.
 * @returns Nodes first, then edges.
 */
function makeGraph(
    relations: number[],
    edges: Array<[number, number]>,
    states: Map<number, EntityState> = new Map(),
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const nodes: VisualEntity[] = relations.map((size, i) => ({
        id: `node-${i}`,
        type: "node" as const,
        label: `R${i}`,
        value: size,
        state: states.get(i) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { relation: i, size },
    }));
    const visualEdges: VisualEdge[] = edges.map(([u, v], i) => ({
        id: `edge-${i}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));
    return { entities: nodes, edges: visualEdges };
}

/**
 * Connected-subgraph join enumeration.
 *
 * @param input `{ relations, edges }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { relations?: number[]; edges?: Array<[number, number]> } | null) ?? {};
    // shortcut: subset enumeration is exponential, cap relations to keep it small
    const relations = (task.relations ?? [10, 20, 30, 40]).slice(0, 10);
    const edges = task.edges ?? [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 0],
    ];
    const n = relations.length;
    const full = (1 << n) - 1;
    const best = new Array<number>(1 << n).fill(Number.POSITIVE_INFINITY);
    for (let i = 0; i < n; i += 1) best[1 << i] = 0;
    let step = 0;

    const popcount = (mask: number): number => {
        let count = 0;
        for (let m = mask; m; m &= m - 1) count += 1;
        return count;
    };

    const connected = (mask: number): boolean => {
        if (mask === 0) return false;
        const start = mask & -mask;
        let seen = start;
        const queue = [start];
        while (queue.length) {
            const bit = queue.pop() ?? 0;
            const u = Math.log2(bit);
            for (const [a, b] of edges) {
                if (a === u && mask & (1 << b) && !(seen & (1 << b))) {
                    seen |= 1 << b;
                    queue.push(1 << b);
                }
                if (b === u && mask & (1 << a) && !(seen & (1 << a))) {
                    seen |= 1 << a;
                    queue.push(1 << a);
                }
            }
        }
        return seen === mask;
    };

    const adjacent = (a: number, b: number): boolean =>
        edges.some(([u, v]) => (a & (1 << u) && b & (1 << v)) || (a & (1 << v) && b & (1 << u)));

    const cardinality = (mask: number): number => {
        let product = 1;
        for (let i = 0; i < n; i += 1) if (mask & (1 << i)) product *= relations[i] ?? 1;
        return product;
    };

    const frame = (
        line: number,
        states: Map<number, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const graph = makeGraph(relations, edges, states);
        return {
            stepNumber: step++,
            entities: graph.entities,
            edges: graph.edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
    };

    yield frame(
        0,
        new Map(Array.from({ length: n }, (_, i) => [i, "sorted"] as [number, EntityState])),
        `Set best[${Array.from({ length: n }, (_, i) => `{R${i}}`).join(", ")}] = 0 and everything else to infinity.`,
        { n, relations: [...relations] },
    );

    for (let size = 2; size <= n; size += 1) {
        for (let u = 1; u <= full; u += 1) {
            if (popcount(u) !== size || !connected(u)) continue;
            yield frame(
                1,
                new Map(
                    Array.from(
                        { length: n },
                        (_, i) => [i, u & (1 << i) ? "active" : "idle"] as [number, EntityState],
                    ),
                ),
                `Connected set ${u.toString(2).padStart(n, "0")} of ${size} relations: try every split.`,
                { u, size },
            );

            for (let s1 = (u - 1) & u; s1; s1 = (s1 - 1) & u) {
                const s2 = u ^ s1;
                if (s2 === 0 || s1 > s2) continue;
                yield frame(
                    2,
                    new Map(
                        Array.from(
                            { length: n },
                            (_, i) =>
                                [
                                    i,
                                    s1 & (1 << i) ? "active" : s2 & (1 << i) ? "comparing" : "idle",
                                ] as [number, EntityState],
                        ),
                    ),
                    `Split ${s1.toString(2).padStart(n, "0")} | ${s2.toString(2).padStart(n, "0")}.`,
                    { u, s1, s2 },
                );

                const ok = connected(s1) && connected(s2) && adjacent(s1, s2);
                yield frame(
                    3,
                    new Map(
                        Array.from(
                            { length: n },
                            (_, i) =>
                                [
                                    i,
                                    s1 & (1 << i)
                                        ? "highlight"
                                        : s2 & (1 << i)
                                          ? "highlight"
                                          : "idle",
                                ] as [number, EntityState],
                        ),
                    ),
                    ok
                        ? "Both parts are connected and a join edge links them: keep the split."
                        : "A part is disconnected or no edge links the parts: skip the split.",
                    { u, s1, s2, ok },
                );
                if (!ok) continue;

                const candidate =
                    (best[s1] ?? 0) + (best[s2] ?? 0) + cardinality(s1) * cardinality(s2);
                yield frame(
                    4,
                    new Map(
                        Array.from(
                            { length: n },
                            (_, i) =>
                                [i, u & (1 << i) ? "comparing" : "idle"] as [number, EntityState],
                        ),
                    ),
                    `Candidate = ${best[s1]} + ${best[s2]} + ${cardinality(s1)}*${cardinality(s2)} = ${candidate}.`,
                    { u, s1, s2, candidate },
                );
                if (candidate < (best[u] ?? Number.POSITIVE_INFINITY)) {
                    best[u] = candidate;
                    yield frame(
                        5,
                        new Map(
                            Array.from(
                                { length: n },
                                (_, i) =>
                                    [i, u & (1 << i) ? "sorted" : "idle"] as [number, EntityState],
                            ),
                        ),
                        `New best plan for ${u.toString(2).padStart(n, "0")}: ${candidate}.`,
                        { u, s1, s2, best: candidate },
                    );
                }
            }
        }
    }

    yield frame(
        6,
        new Map(Array.from({ length: n }, (_, i) => [i, "sorted"] as [number, EntityState])),
        `Done: the cheapest plan for all relations costs ${best[full]}.`,
        { answer: best[full] ?? Number.POSITIVE_INFINITY },
    );
}

/** The DPccp module, registered with the engine. */
const module: AlgorithmModule = {
    id: "dpccp-join-enumeration",
    name: "DPccp Join Enumeration",
    category: "dynamic-programming",
    complexity: { time: "O(3^n)", space: "O(2^n)" },
    defaultInput: {
        relations: [10, 20, 30, 40],
        edges: [
            [0, 1],
            [1, 2],
            [2, 3],
            [3, 0],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "set best[S] <- 0 for a single relation and infinity otherwise",
        "for size <- 2 to n: for each connected relation set U of that size",
        "for each split of U into a nonempty left part S1 and right part S2",
        "if S1 or S2 is disconnected, or no join edge joins them, skip the split",
        "candidate <- best[S1] + best[S2] + cardinality(S1) * cardinality(S2)",
        "best[U] <- min(best[U], candidate)",
        "done: best[all relations] is the cheapest join plan",
    ],
    education: {
        intuition:
            "A join plan is a binary tree over the relations, and every internal node joins two relation sets that share a predicate. If either side were disconnected, the subtree would contain a cross product that never helps when the query graph is connected. DPccp therefore enumerates only connected complement pairs and fills a table indexed by subsets.",
        invariants: [
            "best[U] is the cheapest plan found so far for the connected set U.",
            "best[{r}] is zero because a single relation needs no join.",
            "Every updated split has connected parts joined by at least one edge.",
        ],
        correctness:
            "Take an optimal plan for U. Its root joins S1 and S2, and both subtrees can be assumed connected because replacing a disconnected subtree by a connected one never increases cost in a connected query graph. The recurrence tries that split, and by induction on |U| the costs best[S1] and best[S2] are already optimal. Hence best[U] is at most the optimum, and it can never be smaller because every candidate is the cost of a real plan.",
        complexityRationale:
            "Summing the number of splits over all subsets gives O(3^n) work. The table has 2^n entries, one per relation subset.",
        uses: [
            "Cost-based query optimization in relational databases",
            "Planning multi-way joins with bushy trees",
            "Teaching subset DP with a structural pruning rule",
        ],
        references: [
            "Moerkotte and Neumann, Analysis of Two Existing and One New Dynamic Programming Algorithm for the Generation of Optimal Bushy Join Trees, VLDB 2006",
            "Selinger et al., Access Path Selection in a Relational Database Management System, SIGMOD 1979",
        ],
        workedExample:
            "For four relations in a cycle with cardinalities 10, 20, 30, 40, splitting {R0,R1} and {R2,R3} costs 0 + 0 + 200*1200 = 240000, while a left-deep order such as ((R0,R1),R2),R3 pays smaller intermediates and wins.",
    },
};

export default module;
