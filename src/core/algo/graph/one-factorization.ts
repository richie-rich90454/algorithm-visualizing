/**
 * one-factorization.ts - Round-Robin One-Factorization of a Complete Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A one-factor is a perfect matching: every vertex paired with exactly one
 * other. A one-factorization splits all edges of a graph into one-factors. For
 * K_{2n} there are exactly 2n-1 of them, and the classic circle method builds
 * them in one sweep: keep one vertex fixed, arrange the other 2n-1 around a
 * circle, pair the fixed vertex with the last one and pair the rest across the
 * circle, then rotate by one position. Every pair of vertices meets exactly
 * once before the rotation returns to its start.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) - n-1 rounds, each pairing n/2 pairs
 *   Space: O(n^2) for all edges and factors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two endpoints of the pair being read are YELLOW (comparing).
 *   - Edges of the current factor are CYAN (active).
 *   - Earlier factors are BLUE (visited); unplayed edges stay IDLE.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Each factor is a perfect matching.
 *   - Factors are disjoint and together cover every edge exactly once.
 *   - The construction works for every even number of vertices.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface FactorizationInput {
    vertices?: string[];
}

const DEFAULT_VERTICES = ["A", "B", "C", "D", "E", "F"];
const MAX_VERTICES = 12;

const edgeKey = (a: string, b: string): string => (a < b ? `${a}-${b}` : `${b}-${a}`);

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as FactorizationInput | null) ?? {};
    const raw = Array.isArray(task.vertices) ? task.vertices.map(String) : DEFAULT_VERTICES;
    const allVertices = [...new Set(raw.filter((label) => label.length > 0))];
    const vertices = allVertices.slice(0, MAX_VERTICES);
    const n = vertices.length;

    if (allVertices.length > vertices.length) {
        yield {
            stepNumber: 0,
            entities: makeGraphNodes(vertices),
            edges: [],
            description: `Input has ${allVertices.length} vertices; the exact construction is capped at ${MAX_VERTICES}, so the one-factorization is undecided.`,
            codeLineNumber: 0,
            layout: "graph",
            meta: { vertices: vertices.join(","), factors: "undecided", capped: true },
        };
        return;
    }

    if (n < 2 || n % 2 !== 0) {
        yield {
            stepNumber: 0,
            entities: makeGraphNodes(vertices),
            edges: [],
            description: "A one-factorization needs an even number of at least two vertices.",
            codeLineNumber: 0,
            layout: "graph",
            meta: { vertices: vertices.join(","), factors: 0 },
        };
        return;
    }

    const nodes = makeGraphNodes(vertices);
    const allEdges: VisualEdge[] = [];
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            const a = vertices[i] as string;
            const b = vertices[j] as string;
            allEdges.push({
                id: `edge-${edgeKey(a, b)}`,
                sourceId: `node-${a}`,
                targetId: `node-${b}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    }

    const edgeState = new Map<string, EntityState>();
    for (const edge of allEdges) edgeState.set(edge.id, "idle");
    const nodeState = new Map<string, EntityState>();
    for (const label of vertices) nodeState.set(label, "unvisited");

    const factors: string[][] = [];
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({
            ...node,
            state: nodeState.get(node.label) ?? "unvisited",
            metadata: { ...node.metadata },
        })),
        edges: allEdges.map((edge) => ({ ...edge, state: edgeState.get(edge.id) ?? "idle" })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    const meta = (extra: Record<string, MetaValue> = {}): Record<string, MetaValue> => ({
        vertices: vertices.join(","),
        factors: factors.length,
        rounds: n - 1,
        ...extra,
    });

    yield emit(`Read ${n} vertices; K${n} has ${allEdges.length} edges to split.`, 0, meta());

    const order = [...vertices];
    yield emit(
        `Fix ${order[0]} and arrange the other ${n - 1} vertices around a circle.`,
        1,
        meta({
            fixed: order[0],
            circle: order.slice(1).join(","),
        }),
    );

    for (let round = 0; round < n - 1; round += 1) {
        yield emit(
            `Round ${round + 1} of ${n - 1}: build one perfect matching.`,
            2,
            meta({ round: round + 1 }),
        );

        const pairs: Array<[string, string]> = [];
        const fixed = order[0] as string;
        const last = order[n - 1] as string;
        pairs.push([fixed, last]);
        for (const label of [fixed, last]) nodeState.set(label, "comparing");
        yield emit(
            `Pair the fixed vertex ${fixed} with the opposite vertex ${last}.`,
            3,
            meta({
                round: round + 1,
                pair: edgeKey(fixed, last),
            }),
        );

        for (let i = 1; i < n / 2; i += 1) {
            const a = order[i] as string;
            const b = order[n - 1 - i] as string;
            pairs.push([a, b]);
        }
        for (const [a, b] of pairs.slice(1)) {
            nodeState.set(a, "comparing");
            nodeState.set(b, "comparing");
        }
        yield emit(
            `Pair the remaining vertices across the circle: ${pairs
                .slice(1)
                .map((pair) => edgeKey(pair[0], pair[1]))
                .join(", ")}.`,
            4,
            meta({
                round: round + 1,
                pairs: pairs.map((pair) => edgeKey(pair[0], pair[1])),
            }),
        );

        for (const [a, b] of pairs) {
            edgeState.set(`edge-${edgeKey(a, b)}`, "active");
            nodeState.set(a, "visited");
            nodeState.set(b, "visited");
        }
        factors.push(pairs.map((pair) => edgeKey(pair[0], pair[1])));
        yield emit(
            `Record factor ${factors.length}: ${factors[factors.length - 1]!.join(", ")}.`,
            5,
            meta({
                round: round + 1,
                factor: factors[factors.length - 1]!.join(","),
            }),
        );

        for (const edge of allEdges) {
            if (edgeState.get(edge.id) === "active") edgeState.set(edge.id, "visited");
        }
        const rotating = order.slice(1);
        rotating.unshift(rotating.pop() as string);
        order.splice(1, n - 1, ...rotating);
    }

    const covered = allEdges.filter((edge) => edgeState.get(edge.id) !== "idle").length;
    yield emit(
        `Done: ${factors.length} perfect matchings cover ${covered} of ${allEdges.length} edges exactly once.`,
        6,
        meta({
            covered,
            complete: covered === allEdges.length,
            factorList: factors.map((factor) => factor.join(",")),
        }),
    );
}

const module: AlgorithmModule = {
    id: "one-factorization",
    name: "One-Factorization (Round Robin)",
    category: "graph",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: { vertices: DEFAULT_VERTICES },
    visualType: "graph",
    run,
    pseudocode: [
        "read the even vertex set and list every possible edge",
        "fix one vertex and arrange the rest in a circle",
        "for each of the n-1 rounds",
        "  pair the fixed vertex with the vertex opposite it",
        "  pair the remaining vertices across the circle",
        "  record the round as one factor and rotate the circle",
        "return the n-1 perfect matchings",
    ],
    education: {
        intuition:
            "Think of a round-robin tournament: every team must play every other team once, and each day every team plays at most one game. The circle method gives the schedule directly - keep one team fixed, rotate the rest, and read the pairs - and the schedule is exactly a one-factorization of the complete graph.",
        invariants: [
            "Every factor is a perfect matching: each vertex appears in exactly one pair.",
            "Factors never share an edge, because each round uses a different offset in the circle.",
            "After r rounds, 2r vertices have been paired with the fixed vertex, all distinct.",
        ],
        correctness:
            "Label the rotating vertices by their offset around the circle. In each round the pairs use every offset exactly once, and the fixed vertex meets one new offset per round, so over n-1 rounds it meets all n-1 others. For two rotating vertices at offsets a and b, the difference b-a is fixed; the rotation shifts both equally, and a pair with that difference appears in exactly one round. Hence every edge appears exactly once.",
        complexityRationale:
            "There are n-1 rounds and each round pairs n/2 vertices, so the construction does O(n^2) work. Storing all edges of K_n and all factors also takes O(n^2) space.",
        uses: [
            "Scheduling round-robin tournaments with one game per team per day",
            "Designing balanced experiments where each treatment pair meets once",
            "Edge-coloring complete graphs and constructing Latin squares",
        ],
        references: [
            "Lucas, Récréations Mathématiques, 1883 (the circle method)",
            "Wallis, Combinatorial Designs, Chapter 2",
            "Colbourn and Dinitz, Handbook of Combinatorial Designs, Section VI",
        ],
        workedExample:
            "For A, B, C, D, E, F with A fixed, round 1 pairs A-F, B-E, C-D. Rotating gives A-E, F-D, B-C in round 2, then A-D, E-C, F-B, then A-C, D-B, E-F, and finally A-B, C-F, D-E. Every one of the 15 edges of K6 appears exactly once.",
    },
};

export default module;
