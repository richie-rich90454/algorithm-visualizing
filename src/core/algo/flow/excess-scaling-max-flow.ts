/**
 * excess-scaling-max-flow.ts – Maximum Flow by Excess Scaling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A push–relabel algorithm that pushes a bounded amount of excess at a time.
 * It keeps a preflow (flow conservation may be violated with positive excess),
 * valid distance labels d, and a scaling parameter Δ. In each phase only
 * vertices holding at least Δ units of excess are discharged, and every push
 * moves at most Δ units along an admissible arc (d[u] = d[v] + 1). When no
 * such vertex remains, Δ halves. Starting from the largest power of two below
 * the maximum excess and ending at 1, the final phase is ordinary preflow–push
 * and leaves a maximum flow.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V E log U) for maximum capacity U
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes show excess and distance label.
 *   - A pushed edge is CYAN (path).
 *   - Each Δ phase ends with a summary frame.
 */

import type { AlgorithmModule, VisualEdge, VisualFrame } from "@/types";
import { makeFlowNodes } from "./flow-util";

type Arc = {
    from: number;
    to: number;
    cap: number;
    original: number;
    owner: number;
    forward: boolean;
};

/** The Excess Scaling maximum flow generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, number]>;
            source?: string;
            sink?: string;
        } | null) ?? {};
    const vertices = task.vertices ?? ["S", "A", "B", "T"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["S", "A", 3],
        ["S", "B", 2],
        ["A", "B", 1],
        ["A", "T", 2],
        ["B", "T", 3],
    ];
    const sourceLabel = task.source ?? "S";
    const sinkLabel = task.sink ?? "T";

    const index = new Map<string, number>();
    vertices.forEach((label, i) => index.set(label, i));
    const n = vertices.length;
    const source = index.get(sourceLabel) ?? 0;
    const sink = index.get(sinkLabel) ?? n - 1;

    const arcs: Arc[] = [];
    const adj: number[][] = vertices.map(() => []);
    const forwardArc = new Array<number>(edgeList.length).fill(-1);
    edgeList.forEach(([u, v, rawCap], owner) => {
        const from = index.get(u);
        const to = index.get(v);
        if (from === undefined || to === undefined || from === to) {
            return;
        }
        const capacity = Math.max(0, Math.floor(rawCap));
        forwardArc[owner] = arcs.length;
        adj[from]!.push(arcs.length);
        arcs.push({ from, to, cap: capacity, original: capacity, owner, forward: true });
        adj[to]!.push(arcs.length);
        arcs.push({ from: to, to: from, cap: 0, original: 0, owner, forward: false });
    });

    const nodes = makeFlowNodes(vertices);
    const excess = new Array<number>(n).fill(0);
    const d = new Array<number>(n).fill(0);
    const current = new Array<number>(n).fill(0);
    const highlighted = new Set<number>();
    let step = 0;
    let frameBudget = 160;

    const frame = (
        description: string,
        codeLineNumber: number,
        extra: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const edges: VisualEdge[] = [];
        edgeList.forEach(([u, v], i) => {
            const fwd = forwardArc[i];
            if (fwd === undefined || fwd < 0) {
                return;
            }
            const arc = arcs[fwd] as Arc;
            edges.push({
                id: `edge-${i}`,
                sourceId: `node-${u}`,
                targetId: `node-${v}`,
                label: `${arc.original - arc.cap}/${arc.original}`,
                state: highlighted.has(i) ? "path" : "idle",
                directed: true,
            });
        });
        return {
            stepNumber: step++,
            entities: nodes.map((node, i) => ({
                ...node,
                label: `${vertices[i]} (e=${excess[i]}, d=${d[i]})`,
            })),
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: { flow: excess[sink] ?? 0, ...extra },
        };
    };

    yield frame("Excess-scaling max flow – start with zero flow.", 0);

    if (source === sink) {
        yield frame("Source and sink coincide; the flow value is zero.", 1, { maxFlow: 0 });
        return;
    }

    // Saturate every source arc to build the initial preflow.
    d[source] = n;
    for (const arcIndex of adj[source] ?? []) {
        const arc = arcs[arcIndex] as Arc;
        if (arc.cap <= 0) {
            continue;
        }
        const amount = arc.cap;
        arc.cap -= amount;
        (arcs[arcIndex ^ 1] as Arc).cap += amount;
        excess[arc.to] = (excess[arc.to] ?? 0) + amount;
        excess[source] = (excess[source] ?? 0) - amount;
        highlighted.clear();
        highlighted.add(arc.owner);
    }
    yield frame(
        "Preflow: every arc out of the source is saturated; excesses appear downstream.",
        1,
    );

    /** Discharge one vertex at scaling Δ, yielding a frame per push or relabel. */
    function* discharge(v: number, delta: number): Generator<VisualFrame, void, unknown> {
        while ((excess[v] ?? 0) >= delta) {
            let pushed = false;
            while ((current[v] ?? 0) < (adj[v] ?? []).length) {
                const arcIndex = (adj[v] ?? [])[current[v] ?? 0] as number;
                const arc = arcs[arcIndex] as Arc;
                if (arc.cap > 0 && d[v] === d[arc.to]! + 1) {
                    const amount = Math.min(excess[v] ?? 0, delta, arc.cap);
                    arc.cap -= amount;
                    (arcs[arcIndex ^ 1] as Arc).cap += amount;
                    excess[v] = (excess[v] ?? 0) - amount;
                    excess[arc.to] = (excess[arc.to] ?? 0) + amount;
                    pushed = true;
                    if (frameBudget > 0) {
                        frameBudget -= 1;
                        highlighted.clear();
                        highlighted.add(arc.owner);
                        yield frame(
                            `Δ=${delta}: push ${amount} from ${vertices[v]} to ${vertices[arc.to]} (excess ${excess[arc.to]}).`,
                            3,
                            { delta },
                        );
                    }
                    break;
                }
                current[v] = (current[v] ?? 0) + 1;
            }
            if (!pushed) {
                let minD = Infinity;
                for (const arcIndex of adj[v] ?? []) {
                    const arc = arcs[arcIndex] as Arc;
                    if (arc.cap > 0) {
                        minD = Math.min(minD, d[arc.to] ?? Infinity);
                    }
                }
                d[v] = minD === Infinity ? n + 1 : minD + 1;
                current[v] = 0;
                if (frameBudget > 0) {
                    frameBudget -= 1;
                    highlighted.clear();
                    yield frame(`Δ=${delta}: relabel ${vertices[v]} to d=${d[v]}.`, 3, { delta });
                }
            }
        }
    }

    let maxExcess = 0;
    for (let v = 0; v < n; v += 1) {
        if (v !== source && v !== sink) {
            maxExcess = Math.max(maxExcess, excess[v] ?? 0);
        }
    }
    let delta = 1;
    while (delta * 2 <= maxExcess) {
        delta *= 2;
    }

    while (delta >= 1) {
        yield frame(`Δ = ${delta}: discharge vertices holding at least Δ excess.`, 2, { delta });
        let active = true;
        while (active) {
            active = false;
            for (let v = 0; v < n; v += 1) {
                if (v !== source && v !== sink && (excess[v] ?? 0) >= delta) {
                    yield* discharge(v, delta);
                    active = true;
                }
            }
        }
        yield frame(`Δ = ${delta} phase complete – current flow value ${excess[sink] ?? 0}.`, 4, {
            delta,
            maxFlow: excess[sink] ?? 0,
        });
        delta = Math.floor(delta / 2);
    }

    const maxFlow = excess[sink] ?? 0;
    highlighted.clear();
    yield frame(`Maximum flow = ${maxFlow}.`, 5, { maxFlow, maxFlowValue: maxFlow });
}

/** The Excess Scaling Max Flow module, registered with the engine. */
const module: AlgorithmModule = {
    id: "excess-scaling-max-flow",
    name: "Excess Scaling Max Flow",
    category: "flow",
    complexity: { time: "O(V E log U)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["S", "A", "B", "T"],
        edges: [
            ["S", "A", 3],
            ["S", "B", 2],
            ["A", "B", 1],
            ["A", "T", 2],
            ["B", "T", 3],
        ],
        source: "S",
        sink: "T",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize zero flow, excess, and distance labels",
        "saturate every source arc to create a preflow",
        "choose Δ as the largest power of two below the maximum excess",
        "while Δ ≥ 1: discharge each vertex with excess ≥ Δ",
        "on discharge, push at most Δ along admissible arcs, else relabel",
        "halve Δ when no vertex reaches the threshold; done: excess at the sink equals the maximum flow",
    ],
    education: {
        intuition:
            "Push–relabel works by keeping a preflow and repeatedly pushing excess toward the sink along edges that lead one step closer according to distance labels. Excess scaling batches this: with a large Δ only the big excesses move, and each push is capped at Δ, so the number of pushes in a phase is bounded. Halving Δ refines the flow until ordinary push–relabel finishes at Δ = 1.",
        invariants: [
            "Distance labels stay valid: for every residual arc (u,v), d[u] ≤ d[v] + 1.",
            "The preflow satisfies capacity constraints and never has negative excess except possibly at the source.",
            "During a Δ phase every push moves at most Δ units, so a vertex with excess below Δ is never touched.",
            "The source arc saturation is a valid preflow because d[source] = n is larger than every other label.",
        ],
        correctness:
            "Push–relabel terminates with no active vertex, which means the preflow satisfies conservation everywhere except the source and sink. A valid labeling then certifies optimality: no residual s–t path can exist, because such a path would have strictly decreasing labels from d[s] = n down to d[t] = 0, impossible with only n vertices. Excess scaling performs the same pushes and relabels as ordinary push–relabel, just restricted to vertices whose excess reaches Δ, so when Δ = 1 every excess is drained and the final flow is maximum.",
        complexityRationale:
            "Each vertex is relabelled O(V) times, and each relabel scans its adjacency, giving O(V E) work per phase in the crude bound. There are O(log U) phases, one per bit of the maximum capacity. Storing the residual arcs and adjacency costs O(V + E).",
        uses: [
            "Maximum flow in large sparse networks",
            "Image segmentation and graph-cut energy minimization",
            "A building block for min-cost flow and scheduling models",
        ],
        references: [
            "Ahuja, Magnanti, and Orlin, Network Flows: Theory, Algorithms, and Applications (1993)",
            "Goldberg and Tarjan, A New Approach to the Maximum-Flow Problem, JACM (1988)",
        ],
        workedExample:
            "On S–A(3), S–B(2), A–B(1), A–T(2), B–T(3), the preflow sends 3 to A and 2 to B. With Δ = 4 no vertex reaches the threshold, so Δ drops to 2: A pushes 2 to T, B pushes 2 to T. At Δ = 1, A pushes 1 to B and B pushes 1 to T, for a total of 5 – matching the minimum cut {S} with capacity 5.",
    },
};

export default module;
