/**
 * maslov-sneppen-rewiring.ts - Maslov-Sneppen Degree-Preserving Rewiring
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Maslov-Sneppen procedure randomizes a graph without changing its degree
 * sequence. Each trial picks two edges (a, b) and (c, d) and proposes trading
 * their endpoints into (a, d) and (c, b) (or the mirror choice). The move is
 * accepted only when it creates no self-loop and no duplicate edge. Repeating
 * the trial many times mixes the graph over the set of simple graphs with the
 * same degrees, which is the standard null model for testing whether an
 * observed network property is explained by its degrees alone.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(S * E) for S trials with a duplicate check over E edges
 *   Space: O(V + E) for the edge list and the degree map
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two chosen edges are YELLOW (comparing).
 *   - Applied swaps turn their edges BLUE (active); rejected proposals flash
 *     RED (error).
 *   - The final graph is GREEN (sorted), and meta records the preserved
 *     degree sequence.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Edge = [string, string];

interface RewireInput {
    edges?: Edge[];
    swaps?: number;
    seed?: number;
}

const DEFAULT_EDGES: Edge[] = [
    ["A", "B"],
    ["A", "C"],
    ["B", "D"],
    ["C", "D"],
    ["D", "E"],
    ["E", "F"],
    ["B", "F"],
    ["C", "G"],
    ["G", "H"],
    ["F", "H"],
];

function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

const key = (a: string, b: string): string => (a < b ? `${a}-${b}` : `${b}-${a}`);

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RewireInput | null) ?? {};
    const rawEdges =
        Array.isArray(task.edges) && task.edges.length > 0 ? task.edges : DEFAULT_EDGES;
    const seen = new Set<string>();
    const edges: Edge[] = [];
    for (const pair of rawEdges) {
        if (!Array.isArray(pair) || typeof pair[0] !== "string" || typeof pair[1] !== "string") {
            continue;
        }
        const a = pair[0];
        const b = pair[1];
        if (a === b) {
            continue;
        }
        const kk = key(a, b);
        if (seen.has(kk)) {
            continue;
        }
        seen.add(kk);
        edges.push([a, b]);
    }
    if (edges.length < 2) {
        for (const candidate of [
            ["A", "B"],
            ["C", "D"],
            ["A", "C"],
            ["B", "D"],
        ] as Edge[]) {
            if (edges.length >= 2) break;
            const kk = key(candidate[0], candidate[1]);
            if (seen.has(kk)) continue;
            seen.add(kk);
            edges.push(candidate);
        }
    }
    const swaps = Math.max(1, Math.min(60, Math.floor(Number(task.swaps ?? 18)) || 18));
    const seed = Math.floor(Number(task.seed ?? 3)) || 3;
    const rng = makeRng(seed);
    const labels = [...new Set(edges.flat())].sort();
    const nodes = makeGraphNodes(labels);

    const degreeMap = (list: Edge[]): Record<string, number> => {
        const degree: Record<string, number> = {};
        for (const label of labels) {
            degree[label] = 0;
        }
        for (const [a, b] of list) {
            degree[a] = (degree[a] ?? 0) + 1;
            degree[b] = (degree[b] ?? 0) + 1;
        }
        return degree;
    };
    const initialDegrees = degreeMap(edges);

    let step = 0;
    let accepted = 0;
    let rejected = 0;

    const frame = (
        description: string,
        line: number,
        list: Edge[],
        highlight: Edge[],
        rejectedMove: boolean,
    ): VisualFrame => {
        const keys = highlight.map(([a, b]) => key(a, b));
        const entities = nodes.map((node) => {
            const label = String(node.value);
            const touched = highlight.some(([a, b]) => a === label || b === label);
            return {
                ...node,
                state: (touched ? "comparing" : "unvisited") as EntityState,
            };
        });
        return {
            stepNumber: step,
            entities,
            edges: list.map(([a, b]) => ({
                id: `edge-${key(a, b)}`,
                sourceId: `node-${a}`,
                targetId: `node-${b}`,
                label: "",
                state: (keys.includes(key(a, b))
                    ? rejectedMove
                        ? "error"
                        : "active"
                    : "idle") as EntityState,
                directed: false,
            })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                edges: list.map(([a, b]) => key(a, b)).sort(),
                degree: degreeMap(list) as unknown as MetaValue,
                initialDegree: initialDegrees as unknown as MetaValue,
                accepted,
                rejected,
            },
        };
    };

    yield frame(
        `Degree sequence fixed with ${edges.length} edges; start the double-edge swaps.`,
        0,
        edges,
        [],
        false,
    );
    step += 1;

    for (let trial = 0; trial < swaps; trial += 1) {
        yield frame(`Trial ${trial + 1} of ${swaps}: draw two edges.`, 1, edges, [], false);
        step += 1;

        const first = Math.floor(rng() * edges.length);
        let second = Math.floor(rng() * edges.length);
        if (second === first) {
            second = (second + 1) % edges.length;
        }
        const e1 = edges[first] as Edge;
        const e2 = edges[second] as Edge;
        const [a, b] = e1;
        const [c, d] = e2;
        yield frame(`Picked edges ${a}-${b} and ${c}-${d}.`, 2, edges, [e1, e2], false);
        step += 1;

        const flip = rng() < 0.5;
        const proposal: [Edge, Edge] = flip
            ? [
                  [a, d],
                  [c, b],
              ]
            : [
                  [a, c],
                  [b, d],
              ];
        yield frame(
            `Propose ${proposal[0][0]}-${proposal[0][1]} and ${proposal[1][0]}-${proposal[1][1]}.`,
            3,
            edges,
            proposal,
            false,
        );
        step += 1;

        const others = edges.filter((_, index) => index !== first && index !== second);
        const otherKeys = new Set(others.map(([x, y]) => key(x, y)));
        const valid =
            proposal[0][0] !== proposal[0][1] &&
            proposal[1][0] !== proposal[1][1] &&
            !otherKeys.has(key(proposal[0][0], proposal[0][1])) &&
            !otherKeys.has(key(proposal[1][0], proposal[1][1])) &&
            key(proposal[0][0], proposal[0][1]) !== key(proposal[1][0], proposal[1][1]);

        if (!valid) {
            rejected += 1;
            yield frame(
                "Rejected: the proposal would create a self-loop or duplicate.",
                4,
                edges,
                [e1, e2],
                true,
            );
            step += 1;
            continue;
        }

        edges[first] = proposal[0];
        edges[second] = proposal[1];
        accepted += 1;
        yield frame("Proposal is simple, so replace the two edges.", 4, edges, proposal, false);
        step += 1;
    }

    for (const node of nodes) {
        node.state = "sorted";
    }
    yield frame(
        `Done: ${accepted} swap(s) applied and ${rejected} rejected; every degree is unchanged.`,
        5,
        edges,
        [],
        false,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "To ask whether a network feature is surprising, compare it with random graphs that keep the same degrees. Cutting two edges and reconnecting their loose ends preserves every degree, and repeating the move shuffles the wiring while the degree sequence stays pinned. Forbidden outcomes are self-loops and parallel edges, so the walk stays inside the space of simple graphs.",
        invariants: [
            "Every vertex keeps its original degree after each accepted swap.",
            "The edge count is constant.",
            "The graph stays simple: no self-loop and no duplicate edge is ever inserted.",
        ],
        correctness:
            "A swap replaces (a, b) and (c, d) by (a, d) and (c, b). Each of a, b, c, d loses one endpoint and gains one, so all four degrees are unchanged, and the other vertices are untouched. Rejecting proposals that would break simplicity keeps the state inside the target space. The move is symmetric, so the induced Markov chain is reversible and, when it is irreducible and aperiodic, converges to the uniform distribution over simple graphs with the given degree sequence.",
        complexityRationale:
            "Each trial checks the proposal against the remaining edge keys in O(E), and there are S trials, giving O(S * E) time. The edge list, key set, and degree map each hold O(V + E) entries.",
        uses: [
            "Building degree-preserving null models for network-science tests",
            "Assessing whether assortativity or clustering exceeds the degree baseline",
            "Generating randomized simple graphs with a prescribed degree sequence",
        ],
        references: [
            "Maslov and Sneppen, Specificity and stability in topology of protein networks, 2002",
            "Milo et al., Network motifs: simple building blocks of complex networks, 2002",
            "Fosdick et al., Configuring random graph models with fixed degree sequences, 2018",
        ],
        workedExample:
            "From edges A-B, A-C, B-D, C-D, swap A-B and C-D to get A-D and C-B. Degrees stay A=2, B=2, C=2, D=2. Proposing A-A would be rejected as a self-loop, and proposing an edge that already exists would be rejected as a duplicate.",
    },
    id: "maslov-sneppen-rewiring",
    name: "Maslov-Sneppen Rewiring",
    category: "graph",
    complexity: { time: "O(S * E)", space: "O(V + E)" },
    defaultInput: { edges: DEFAULT_EDGES, swaps: 18, seed: 3 },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and record the degree sequence",
        "repeat for the requested number of swaps",
        "pick two distinct edges (a, b) and (c, d) at random",
        "propose exchanging their endpoints to (a, d) and (c, b)",
        "reject the move if it creates a self-loop or duplicate edge, otherwise replace the two edges, keeping every degree fixed",
        "done: a randomized graph with the original degree sequence",
    ],
};

export default module;
