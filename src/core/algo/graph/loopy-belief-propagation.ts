/**
 * loopy-belief-propagation.ts – Loopy Belief Propagation on an Ising Model
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Belief propagation passes messages along edges of a graphical model. For a
 * binary Ising model each node has a field h and each edge a coupling J, and
 * the message from i to j is a two-entry vector, one entry per state of i. It
 * is formed by multiplying the messages arriving at j from every neighbor
 * except i, weighting each state of j by the local factor, and summing over
 * j's state. On a tree this converges to the exact marginals; on a graph with
 * cycles the same update is run anyway and is called loopy belief
 * propagation, an approximation that often works well but has no guarantee.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(sweeps * E * d) message updates over the maximum degree d
 *   Space: O(V + E) for the messages, beliefs, and graph
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge being summarized is GOLD (comparing); others stay gray.
 *   - Nodes with a confident belief are GREEN, uncertain ones BLUE.
 *   - Meta carries every message pair and every belief pair.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every message and belief is a probability pair that sums to one.
 *   - On a tree the fixed point gives the exact marginals.
 *   - Damping keeps the iteration from oscillating on cycles.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "E"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "A"],
    E: ["A"],
};

const DEFAULT_FIELDS: Record<string, number> = { A: 0.3, B: -0.2, C: 0.5, D: 0, E: 0.2 };

type Pair = [number, number];

function normalizePair(pair: Pair): Pair {
    const total = pair[0] + pair[1];
    return Number.isFinite(total) && total > 0 ? [pair[0] / total, pair[1] / total] : [0.5, 0.5];
}

/** Turn the input into a symmetric, sorted adjacency list. */
function normalize(input: unknown): Record<string, string[]> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const source = task.graph ?? DEFAULT_GRAPH;
    const labels = [...new Set([...Object.keys(source), ...Object.values(source).flat()])].sort();
    const sets = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(source)) {
        const su = sets.get(u);
        if (!su) continue;
        for (const v of neighbors) {
            const sv = sets.get(v);
            if (!sv || v === u) continue;
            su.add(v);
            sv.add(u);
        }
    }
    const adjacency: Record<string, string[]> = {};
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    return adjacency;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, string[]>;
            fields?: Record<string, number>;
            coupling?: number;
            iterations?: number;
            damping?: number;
            tolerance?: number;
        } | null) ?? {};
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);
    const clampNum = (v: number, lo: number, hi: number): number =>
        Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : 0));
    const fields = Object.fromEntries(
        Object.entries(task.fields ?? DEFAULT_FIELDS).map(([k, v]) => [
            k,
            clampNum(Number(v), -5, 5),
        ]),
    );
    const coupling = clampNum(Number(task.coupling ?? 0.7), -5, 5);
    const iterations = Math.max(1, Math.min(100, Math.floor(task.iterations ?? 8)));
    const damping = Math.max(0, Math.min(1, Number(task.damping ?? 0.5)));
    const tolerance = Math.max(0, Number(task.tolerance ?? 1e-6));
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(adjacency);

    const directed: Array<[string, string]> = [];
    for (const u of labels) {
        for (const v of adjacency[u])
            if (u < v) {
                directed.push([u, v]);
                directed.push([v, u]);
            }
    }
    directed.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));

    const messages = new Map<string, Pair>();
    for (const [u, v] of directed) messages.set(`${u}->${v}`, [0.5, 0.5]);

    const beliefs = (): Record<string, Pair> => {
        const out: Record<string, Pair> = {};
        for (const v of labels) {
            const product: Pair = [1, 1];
            for (const u of adjacency[v]) {
                const m = messages.get(`${u}->${v}`) ?? [0.5, 0.5];
                product[0] *= m[0];
                product[1] *= m[1];
            }
            const h = fields[v] ?? 0;
            out[v] = normalizePair([Math.exp(-h) * product[0], Math.exp(h) * product[1]]);
        }
        return out;
    };

    let sweep = 0;
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const currentBeliefs = beliefs();
        for (const node of nodes) {
            const pair = currentBeliefs[node.label] ?? [0.5, 0.5];
            const confidence = Math.abs(pair[1] - pair[0]);
            node.state = (confidence > 0.4 ? "sorted" : "visited") as EntityState;
        }
        const sampleEdge = typeof meta.sampleEdge === "string" ? meta.sampleEdge : "";
        for (const edge of edges) {
            const from = edge.sourceId.replace(/^node-/, "");
            const to = edge.targetId.replace(/^node-/, "");
            edge.state = (
                sampleEdge === `${from}->${to}` || sampleEdge === `${to}->${from}`
                    ? "comparing"
                    : "idle"
            ) as EntityState;
        }
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                labels: labels.join(","),
                fields,
                coupling,
                damping,
                sweep,
                messages: Object.fromEntries([...messages].map(([k, v]) => [k, [v[0], v[1]]])),
                beliefs: Object.fromEntries(
                    Object.entries(currentBeliefs).map(([k, v]) => [k, [v[0], v[1]]]),
                ),
                ...meta,
            },
        };
    };

    if (labels.length === 0) {
        yield snap("Empty graph – there is nothing to infer.", 0);
        return;
    }

    yield snap(
        `Ising model on ${labels.length} node(s) with coupling ${coupling} and damping ${damping}.`,
        0,
    );
    yield snap("Initialize every directed message to the uniform pair [1, 1].", 1);

    let converged = false;
    for (let iter = 0; iter < iterations && !converged; iter++) {
        sweep += 1;
        yield snap(`Sweep ${sweep}: start a synchronous message pass.`, 2);

        const old = new Map(messages);
        const fresh = new Map<string, Pair>();
        let sample = { edge: "", product: [1, 1] as Pair, raw: [1, 1] as Pair };
        for (const [i, j] of directed) {
            const product: Pair = [1, 1];
            for (const k of adjacency[i]) {
                if (k === j) continue;
                const m = old.get(`${k}->${i}`) ?? [0.5, 0.5];
                product[0] *= m[0];
                product[1] *= m[1];
            }
            const raw: Pair = [0, 0];
            for (let xj = 0; xj < 2; xj++) {
                const xjv = xj === 0 ? -1 : 1;
                let sum = 0;
                for (let xi = 0; xi < 2; xi++) {
                    const xiv = xi === 0 ? -1 : 1;
                    sum += Math.exp(coupling * xiv * xjv + (fields[i] ?? 0) * xiv) * product[xi];
                }
                raw[xj] = sum;
            }
            const normalized = normalizePair(raw);
            fresh.set(`${i}->${j}`, normalized);
            if (sample.edge === "")
                sample = { edge: `${i}->${j}`, product: [...product] as Pair, raw };
        }

        yield snap(
            `Multiply the incoming messages at each sender, skipping the receiver (sample ${sample.edge}: [${sample.product.map((x) => x.toFixed(3)).join(", ")}]).`,
            3,
            { sampleEdge: sample.edge, sampleProduct: sample.product },
        );
        yield snap(
            `Apply exp(J x_i x_j + h x_i) and sum over the sender state (sample raw [${sample.raw.map((x) => x.toFixed(3)).join(", ")}]).`,
            4,
            { sampleEdge: sample.edge, sampleRaw: sample.raw },
        );

        let maxDelta = 0;
        for (const [key, target] of fresh) {
            const before = old.get(key) ?? [0.5, 0.5];
            const blended = normalizePair([
                (1 - damping) * before[0] + damping * target[0],
                (1 - damping) * before[1] + damping * target[1],
            ]);
            maxDelta = Math.max(
                maxDelta,
                Math.abs(blended[0] - before[0]),
                Math.abs(blended[1] - before[1]),
            );
            messages.set(key, blended);
        }
        yield snap(
            `Normalize and damp every message; the largest change is ${maxDelta.toExponential(2)}.`,
            5,
            { maxDelta },
        );

        const current = beliefs();
        yield snap(
            `Beliefs: ${Object.entries(current)
                .map(([v, p]) => `${v}=${p[1].toFixed(3)}`)
                .join(", ")}.`,
            5,
            { maxDelta },
        );

        converged = maxDelta < tolerance;
        yield snap(
            converged
                ? `Largest change ${maxDelta.toExponential(2)} is below the tolerance; stop.`
                : `Largest change ${maxDelta.toExponential(2)} is above the tolerance; continue.`,
            2,
            { maxDelta, converged },
        );
    }

    const finalBeliefs = beliefs();
    for (const node of nodes) {
        const pair = finalBeliefs[node.label] ?? [0.5, 0.5];
        node.state = (Math.abs(pair[1] - pair[0]) > 0.4 ? "sorted" : "visited") as EntityState;
    }
    yield snap(
        `Done: approximate marginals ${Object.entries(finalBeliefs)
            .map(([v, p]) => `${v}=${p[1].toFixed(3)}`)
            .join(", ")} after ${sweep} sweep(s).`,
        6,
        { converged, final: true },
    );
}

const module: AlgorithmModule = {
    id: "loopy-belief-propagation",
    name: "Loopy Belief Propagation",
    category: "graph",
    complexity: { time: "O(sweeps * E * d)", space: "O(V + E)" },
    defaultInput: {
        graph: DEFAULT_GRAPH,
        fields: DEFAULT_FIELDS,
        coupling: 0.7,
        iterations: 8,
        damping: 0.5,
        tolerance: 1e-6,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph, node fields h, edge coupling J, damping, and a tolerance",
        "initialize every directed message to the uniform pair [1, 1]",
        "repeat for a fixed number of sweeps, stopping early when the largest message change is below the tolerance",
        "for each directed edge i -> j, multiply the messages into i from all neighbors except j",
        "weight each sender state by exp(J x_i x_j + h_i x_i) and sum over x_i",
        "normalize the pair, damp it toward the old message, and read each node's belief from its field and incoming messages",
        "done: report the approximate marginals",
    ],
    education: {
        intuition:
            "A node's opinion about its own state depends on what its neighbors think, and their opinions depend on theirs. Belief propagation captures this by sending a message along each edge: 'here is what I believe about your state, ignoring what you told me.' Multiplying the messages arriving at a node and adding its local evidence gives its belief. On a tree the feedback loops are absent and the messages settle on the exact answer; on a general graph the loops make the same update only approximate.",
        invariants: [
            "Every message and belief is a nonnegative pair normalized to sum to one.",
            "A message from i to j never uses the message from j to i.",
            "Without damping, a sweep is a synchronous function of the previous messages.",
        ],
        correctness:
            "On a tree the factor graph is acyclic, so the message recursion computes each subtree's exact contribution and the resulting beliefs equal the true marginals. The derivation is the sum-product rule: marginalize the joint factor product over everything except the target state. On a graph with cycles the same recursion double-counts information traveling around loops, so the fixed point is only an approximation; damping is a practical fix for the oscillation that cycles can cause.",
        complexityRationale:
            "Each sweep updates 2E directed messages. Forming one message multiplies deg(j) - 1 incoming pairs and sums over two states of the head for each of two states of the tail, which is O(deg j). Summed over edges this is O(E * d) per sweep, and there are at most the configured number of sweeps. Messages and beliefs store two numbers per edge and vertex, so space is O(V + E).",
        uses: [
            "Approximate inference in Markov random fields and error-correcting codes",
            "Stereo vision and image denoising with pairwise smoothness priors",
            "Community detection and phase transitions in sparse stochastic block models",
        ],
        references: [
            "Pearl, Probabilistic Reasoning in Intelligent Systems, Morgan Kaufmann (1988)",
            "Yedidia, Freeman, and Weiss, Understanding Belief Propagation and Its Generalizations, IJCAI (2001)",
            "Murphy, Weiss, and Jordan, Loopy Belief Propagation for Approximate Inference: An Empirical Study, UAI (1999)",
        ],
        workedExample:
            "On a path A–B–C with zero fields and coupling J, symmetry forces every message to [0.5, 0.5], so every belief is uniform. Add a positive field at A: the message A→B tilts toward +1, B's belief follows, and B relays a tilted message to C. Because the path is a tree, those beliefs equal the exact marginals of the three-node Ising chain.",
    },
};

export default module;
