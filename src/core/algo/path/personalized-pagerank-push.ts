/**
 * personalized-pagerank-push.ts - Push-Based Personalized PageRank
 *
 * Personalized PageRank scores vertices by how much a random walk started at a
 * seed set visits them, with restarts back to the seeds. The push algorithm
 * computes it locally: keep an estimate p and a residual r, and whenever a
 * vertex holds more residual than a threshold, move alpha of it into p and
 * spread the rest to its neighbors. Only the neighborhood of the seeds is
 * touched, so the work adapts to how local the answer is instead of running a
 * full power iteration over the whole graph.
 *
 * Time:  O(sum of degrees over pushed vertices), about O(1/epsilon) pushes
 * Space: O(V + E)
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string]>;
            seeds?: string[];
            alpha?: number;
            epsilon?: number;
        } | null) ?? {};
    const vertices: string[] = task.vertices ?? ["A", "B", "C", "D", "E", "F"];
    const edgeList: Array<[string, string]> = task.edges ?? [
        ["A", "B"],
        ["A", "C"],
        ["B", "C"],
        ["C", "D"],
        ["D", "E"],
        ["E", "F"],
        ["D", "F"],
    ];
    const seeds: string[] = task.seeds ?? ["A"];
    const rawAlpha = task.alpha ?? 0.15;
    const alpha = Number.isFinite(rawAlpha) && rawAlpha > 0 && rawAlpha < 1 ? rawAlpha : 0.15;
    const rawEpsilon = task.epsilon ?? 0.02;
    const epsilon = Number.isFinite(rawEpsilon) && rawEpsilon > 0 ? rawEpsilon : 0.02;

    const index = new Map(vertices.map((vertex, position) => [vertex, position]));
    const adjacency: number[][] = vertices.map(() => []);
    for (const [a, b] of edgeList) {
        const ia = index.get(a);
        const ib = index.get(b);
        if (ia === undefined || ib === undefined) continue;
        adjacency[ia]!.push(ib);
        adjacency[ib]!.push(ia);
    }
    const degree = adjacency.map((neighbors) => neighbors.length);
    const p = new Array(vertices.length).fill(0);
    const r = new Array(vertices.length).fill(0);
    for (const seed of seeds) {
        const position = index.get(seed);
        if (position !== undefined) r[position] += 1 / Math.max(1, seeds.length);
    }

    let step = 0;
    let pushes = 0;

    const makeEntities = (active: number, neighbors: Set<number>): VisualEntity[] =>
        vertices.map((label, position) => {
            let state: EntityState = "idle";
            if (neighbors.has(position)) state = "comparing";
            if (position === active) state = "active";
            return {
                id: `node-${label}`,
                type: "node" as const,
                label: `${label} ${(p[position] ?? 0).toFixed(2)}`,
                value: p[position] ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    p: p[position] ?? 0,
                    r: r[position] ?? 0,
                    degree: degree[position] ?? 0,
                    seed: seeds.includes(label),
                },
            };
        });

    const makeEdges = (active: number): VisualEdge[] =>
        edgeList.map(([a, b], edgeIndex) => {
            const ia = index.get(a) ?? -1;
            const ib = index.get(b) ?? -1;
            const touched = active >= 0 && (ia === active || ib === active);
            return {
                id: `edge-${edgeIndex}`,
                sourceId: `node-${a}`,
                targetId: `node-${b}`,
                label: "",
                state: (touched ? "active" : "idle") as EntityState,
                directed: false,
            };
        });

    const push = (
        description: string,
        line: number,
        active = -1,
        neighbors: Set<number> = new Set(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeEntities(active, neighbors),
            edges: makeEdges(active),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                p: Object.fromEntries(vertices.map((label, position) => [label, p[position] ?? 0])),
                r: Object.fromEntries(vertices.map((label, position) => [label, r[position] ?? 0])),
                pushes,
                alpha,
                epsilon,
                seedMass: seeds.reduce((total, seed) => total + (r[index.get(seed) ?? 0] ?? 0), 0),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield push(`Push-based personalized PageRank from seed(s) ${seeds.join(", ")}.`, 0);

    let first = true;
    for (;;) {
        let active = -1;
        for (let position = 0; position < vertices.length; position += 1) {
            if ((r[position] ?? 0) > epsilon * Math.max(1, degree[position] ?? 0)) {
                active = position;
                break;
            }
        }
        if (active < 0) break;
        if (first) {
            first = false;
            yield push(`Some residual exceeds epsilon times its degree; start pushing.`, 1, active);
        }

        const mass = r[active] ?? 0;
        const neighbors = new Set(adjacency[active] ?? []);
        p[active] = (p[active] ?? 0) + alpha * mass;
        r[active] = 0;
        pushes += 1;
        yield push(
            `Push ${vertices[active]}: p becomes ${(p[active] ?? 0).toFixed(3)} and its residual is cleared.`,
            2,
            active,
            neighbors,
            { mass },
        );

        for (const neighbor of neighbors) {
            r[neighbor] =
                (r[neighbor] ?? 0) + ((1 - alpha) * mass) / Math.max(1, degree[active] ?? 1);
        }
        yield push(
            `Spread ${((1 - alpha) * mass).toFixed(3)} over the ${neighbors.size} neighbor(s) of ${vertices[active]}.`,
            3,
            active,
            neighbors,
            { mass },
        );
    }

    yield push(
        `Done after ${pushes} push(es); residual mass left is ${r.reduce((sum, value) => sum + value, 0).toFixed(4)}.`,
        4,
        -1,
        new Set(),
        { maxResidual: Math.max(0, ...r) },
    );
}

const module: AlgorithmModule = {
    id: "personalized-pagerank-push",
    name: "Personalized PageRank (Push)",
    category: "shortest-path",
    complexity: { time: "O(1/ε) pushes", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E", "F"],
        edges: [
            ["A", "B"],
            ["A", "C"],
            ["B", "C"],
            ["C", "D"],
            ["D", "E"],
            ["E", "F"],
            ["D", "F"],
        ],
        seeds: ["A"],
        alpha: 0.15,
        epsilon: 0.02,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "p ← 0; r ← seed indicator",
        "while some u has r[u] > ε · degree(u):",
        "push u: p[u] ← p[u] + α · r[u]; r[u] ← 0",
        "for each neighbor v: r[v] ← r[v] + (1−α) · mass / degree(u)",
        "done: p approximates personalized PageRank",
    ],
    education: {
        intuition:
            "Think of residual as unspent random-walk mass. A push spends the alpha share that restarts at u and hands the remaining mass to u's neighbors. Once no vertex holds more than a tiny residual, the estimate has absorbed almost all of the walk's probability, and the untouched part of the graph never needed to be visited.",
        invariants: [
            "p + r always carries the same total mass as the initial seed distribution.",
            "Every push keeps p[u] + r[u] equal to the mass that reached u, splitting it between restart and spread.",
            "After termination, r[u] ≤ ε · degree(u) for every vertex u.",
        ],
        correctness:
            "The exact personalized PageRank vector satisfies p = α e_s + (1 − α) Pᵀ p. A push applies one coordinate of that fixed-point equation exactly and leaves a residual that measures the remaining error. Because the operator is a contraction with factor 1 − α, the error after termination is bounded by the residual divided by α, which shrinks with ε.",
        complexityRationale:
            "Each push spends residual above ε · degree(u) and touches degree(u) neighbors, so the number of pushes is bounded by roughly 1/ε and the total work by the sum of degrees of pushed vertices. The graph, the two vectors, and the metadata are the only storage.",
        uses: [
            "Local community detection around seed vertices",
            "Graph-based ranking and recommendation",
            "Node proximity queries in large networks without touching the whole graph",
        ],
        references: [
            "Page, Brin, Motwani, and Winograd, The PageRank Citation Ranking, 1999",
            "Andersen, Chung, and Lang, Local Graph Partitioning using PageRank Vectors, 2006",
        ],
        workedExample:
            "From seed A on a triangle A-B-C with a tail C-D, the first push gives p[A] = 0.15 and hands 0.425 to both B and C. B and C are pushed next, passing mass back and forth, and the process stops once every residual is below epsilon times its degree. The final estimate is close to the exact solution of the linear system.",
    },
};

export default module;
