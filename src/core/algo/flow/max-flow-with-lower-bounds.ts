/**
 * max-flow-with-lower-bounds.ts - Maximum Flow with Lower Bounds
 *
 * Every edge has a lower bound as well as an upper bound. First satisfy the
 * lower bounds, then repair conservation with a super source and super sink.
 * If that auxiliary max flow saturates every super edge, a feasible flow
 * exists; the flow on the return arc t -> s is its value. Removing the
 * auxiliary arcs and augmenting from s to t gives the maximum value.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type EdgeSpec = [string, string, number, number];

interface Arc {
    to: string;
    cap: number;
    rev: number;
    kind: "orig" | "super" | "return" | "rev";
    edge?: number;
    owner?: string;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: EdgeSpec[];
            source?: string;
            sink?: string;
        } | null) ?? {};
    const vertices = task.vertices ?? ["S", "A", "T"];
    const edgeList: EdgeSpec[] = task.edges ?? [
        ["S", "A", 1, 3],
        ["A", "T", 0, 2],
        ["S", "T", 0, 2],
    ];
    const source = task.source ?? "S";
    const sink = task.sink ?? "T";
    const SS = "SS";
    const TT = "TT";
    const all = [...vertices, SS, TT];

    const adj = new Map<string, Arc[]>(all.map((v) => [v, []]));
    const arcsOf = (v: string): Arc[] => {
        let list = adj.get(v);
        if (!list) {
            list = [];
            adj.set(v, list);
        }
        return list;
    };
    const addArc = (
        u: string,
        v: string,
        cap: number,
        kind: Arc["kind"],
        edge?: number,
        owner?: string,
    ): Arc => {
        const listU = arcsOf(u);
        const listV = arcsOf(v);
        const forward: Arc = { to: v, cap, rev: listV.length, kind, edge, owner };
        const backward: Arc = { to: u, cap: 0, rev: listU.length, kind: "rev" };
        listU.push(forward);
        listV.push(backward);
        return forward;
    };

    const lower: number[] = edgeList.map((e) => e[2]);
    const upper: number[] = edgeList.map((e) => e[3]);
    const origForward: Arc[] = [];
    const origInitial: number[] = [];
    edgeList.forEach(([u, v, lo, hi], index) => {
        origForward.push(addArc(u, v, hi - lo, "orig", index));
        origInitial.push(hi - lo);
    });

    const balance = new Map<string, number>(vertices.map((v) => [v, 0]));
    for (const [u, v, lo] of edgeList) {
        balance.set(u, (balance.get(u) ?? 0) - lo);
        balance.set(v, (balance.get(v) ?? 0) + lo);
    }

    const superArcs: Arc[] = [];
    const superOwner = new Map<Arc, string>();
    for (const vertex of vertices) {
        const b = balance.get(vertex) ?? 0;
        if (b > 0) {
            const arc = addArc(SS, vertex, b, "super", undefined, vertex);
            superArcs.push(arc);
            superOwner.set(arc, vertex);
        } else if (b < 0) {
            const arc = addArc(vertex, TT, -b, "super", undefined, vertex);
            superArcs.push(arc);
            superOwner.set(arc, vertex);
        }
    }
    const INF = upper.reduce((sum, u) => sum + u, 0) + 1;
    let returnArc: Arc | null = addArc(sink, source, INF, "return");

    let step = 0;
    let superValue = 0;
    let feasible = 0;
    let additional = 0;
    const removedSuper = new Set<Arc>();
    let returnVisible = true;
    const highlight = new Set<string>();

    const flowOf = (index: number): number =>
        Math.max(0, (origInitial[index] ?? 0) - (origForward[index]?.cap ?? 0));

    const entities = (): VisualEntity[] =>
        all.map((label) => {
            let state: EntityState = "unvisited";
            if (label === source || label === sink) state = "highlight";
            if ((label === SS || label === TT) && !returnVisible) state = "idle";
            return {
                id: `node-${label}`,
                type: "node" as const,
                label,
                value: label,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { label },
            };
        });

    const edges = (): VisualEdge[] => {
        const list: VisualEdge[] = edgeList.map(([u, v], index) => ({
            id: `orig-${index}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: `${lower[index]! + flowOf(index)}/${upper[index]}`,
            state: highlight.has(`orig-${index}`)
                ? "path"
                : flowOf(index) > lower[index]!
                  ? "sorted"
                  : "idle",
            directed: true,
        }));
        for (const arc of superArcs) {
            if (removedSuper.has(arc)) {
                continue;
            }
            const owner = superOwner.get(arc) as string;
            const from = arc.to === TT ? owner : SS;
            const to = arc.to === TT ? TT : owner;
            list.push({
                id: `super-${owner}`,
                sourceId: `node-${from}`,
                targetId: `node-${to}`,
                label: String(arc.cap),
                state: highlight.has(`super-${owner}`) ? "path" : "active",
                directed: true,
            });
        }
        if (returnArc && returnVisible) {
            list.push({
                id: "return",
                sourceId: `node-${sink}`,
                targetId: `node-${source}`,
                label: "return",
                state: highlight.has("return") ? "path" : "highlight",
                directed: true,
            });
        }
        return list;
    };

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: entities(),
        edges: edges(),
        description,
        codeLineNumber,
        layout: "graph",
        meta: {
            maxFlow: feasible + additional,
            ...meta,
        },
    });

    yield frame(
        `Lower-bounded max flow from ${source} to ${sink} on ${vertices.length} vertices, ${edgeList.length} edges.`,
        0,
    );
    step += 1;

    for (let index = 0; index < edgeList.length; index += 1) {
        const [u, v, lo, hi] = edgeList[index] as EdgeSpec;
        yield frame(
            `Edge ${u}–${v}: send the lower bound ${lo}, leaving residual capacity ${hi - lo}.`,
            0,
            { edge: index },
        );
        step += 1;
    }

    for (const arc of superArcs) {
        const owner = superOwner.get(arc) as string;
        const b = balance.get(owner) ?? 0;
        yield frame(
            b > 0
                ? `${owner} has balance ${b} – connect the super source to ${owner}.`
                : `${owner} has balance ${b} – connect ${owner} to the super sink.`,
            1,
            { vertex: owner },
        );
        step += 1;
    }

    const bfs = (from: string, to: string): Map<string, { from: string; arc: Arc }> | null => {
        const parent = new Map<string, { from: string; arc: Arc }>();
        const seen = new Set<string>([from]);
        const queue = [from];
        while (queue.length > 0) {
            const u = queue.shift() as string;
            for (const arc of adj.get(u) ?? []) {
                if (arc.cap > 0 && !seen.has(arc.to)) {
                    seen.add(arc.to);
                    parent.set(arc.to, { from: u, arc });
                    if (arc.to === to) {
                        return parent;
                    }
                    queue.push(arc.to);
                }
            }
        }
        return seen.has(to) ? parent : null;
    };

    const augment = function* (
        from: string,
        to: string,
        line: number,
    ): Generator<VisualFrame, number, unknown> {
        let total = 0;
        const forwardOf = (arc: Arc): Arc =>
            arc.kind === "rev" ? ((adj.get(arc.to) as Arc[])[arc.rev] as Arc) : arc;
        for (;;) {
            const parent = bfs(from, to);
            if (!parent) {
                yield frame(`No augmenting path from ${from} to ${to} remains.`, line, {
                    augmented: total,
                });
                step += 1;
                return total;
            }
            const path: Arc[] = [];
            let cursor = to;
            let bottleneck = Infinity;
            while (cursor !== from) {
                const info = parent.get(cursor);
                if (!info) break;
                path.push(info.arc);
                bottleneck = Math.min(bottleneck, info.arc.cap);
                cursor = info.from;
            }
            path.reverse();
            highlight.clear();
            for (const arc of path) {
                const forward = forwardOf(arc);
                if (forward.kind === "orig" && forward.edge !== undefined)
                    highlight.add(`orig-${forward.edge}`);
                if (forward.kind === "super" && forward.owner)
                    highlight.add(`super-${forward.owner}`);
                if (forward.kind === "return") highlight.add("return");
            }
            for (const arc of path) {
                arc.cap -= bottleneck;
                const reverse = (adj.get(arc.to) as Arc[])[arc.rev];
                if (reverse) reverse.cap += bottleneck;
            }
            total += bottleneck;
            yield frame(
                `Augment ${bottleneck} unit(s) along a ${path.length}-edge path from ${from} to ${to}.`,
                line,
                { augmented: total, bottleneck },
            );
            step += 1;
        }
    };

    superValue = yield* augment(SS, TT, 2);
    const saturated = superArcs.every((arc) => arc.cap === 0);
    yield frame(
        saturated
            ? `Super flow ${superValue} saturates every auxiliary edge – the lower bounds are feasible.`
            : `Super flow ${superValue} leaves an auxiliary edge unsaturated – the lower bounds are infeasible.`,
        3,
        { feasible: saturated },
    );
    step += 1;

    if (!saturated) {
        yield frame("Infeasible: no flow can respect every lower bound.", 7, { feasible: false });
        return;
    }

    feasible = returnArc ? INF - returnArc.cap : 0;
    if (returnArc) {
        const reverse = (adj.get(source) as Arc[])[returnArc.rev];
        returnArc.cap = 0;
        if (reverse) reverse.cap = 0;
    }
    for (const arc of superArcs) {
        const reverse = (adj.get(arc.to) as Arc[])[arc.rev];
        arc.cap = 0;
        if (reverse) reverse.cap = 0;
        removedSuper.add(arc);
    }
    returnArc = null;
    returnVisible = false;
    highlight.clear();
    yield frame(
        `Feasible flow has value ${feasible} – the return arc carried it. Remove the auxiliary arcs and keep augmenting.`,
        4,
        { feasible },
    );
    step += 1;

    additional = yield* augment(source, sink, 5);

    const finalFlows = edgeList.map((_, index) => lower[index]! + flowOf(index));
    yield frame(`Maximum flow is ${feasible} + ${additional} = ${feasible + additional}.`, 6, {
        feasible,
        additional,
        value: feasible + additional,
    });
    step += 1;

    yield frame(
        `Done: edge flows ${finalFlows.join(", ")} give maximum value ${feasible + additional}.`,
        7,
        { edgeFlows: finalFlows.join(","), value: feasible + additional },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Most flow problems force flow to be at most a capacity. Here each edge also has a minimum. Satisfy every minimum first, which may break conservation at vertices. Then ask whether the leftover capacities can repair those imbalances, using a super source for vertices that owe inflow and a super sink for vertices that have too much. A return arc from the sink to the source turns the whole thing into a circulation. Once a feasible flow exists, ordinary augmentation squeezes out the maximum value.",
        invariants: [
            "Every residual flow plus its lower bound stays within the edge's bounds.",
            "The balance at a vertex is exactly the net inflow forced by the lower bounds.",
            "A super-edge max flow that saturates all auxiliary arcs leaves a conserving feasible flow.",
        ],
        correctness:
            "Subtracting the lower bounds turns each edge into a residual edge with capacity upper minus lower and gives each vertex a fixed imbalance. Sending flow from the super source to the super sink exactly cancels those imbalances, so the resulting circulation plus the lower bounds is feasible iff every auxiliary arc is saturated. With the return arc t to s included, the circulation value on that arc equals the s-t flow value. Removing the auxiliary arcs leaves a feasible s-t flow, and augmenting in its residual network reaches the maximum by the max-flow min-cut theorem.",
        complexityRationale:
            "The auxiliary network has V + 2 vertices and E + V + 1 arcs. Edmonds-Karp on it costs O(V E^2), and the final augmentation is the same order. The arc table, parent maps, and edge flows use O(V + E) space.",
        uses: [
            "Scheduling with mandatory and optional assignments",
            "Network design where each link must carry a contracted minimum",
            "Feasibility checks before optimizing flows with commitments",
        ],
        references: [
            "R. K. Ahuja, T. L. Magnanti, and J. B. Orlin, Network Flows, Chapter 6 on lower bounds",
            "T. H. Cormen, C. E. Leiserson, R. L. Rivest, and C. Stein, Introduction to Algorithms, circulation section",
        ],
        workedExample:
            "On S->A [1,3], A->T [0,2], S->T [0,2], sending the lower bound 1 on S->A makes S owe 1 unit of outflow. The auxiliary flow repairs it, and the feasible circulation has value 1. Augmenting finds another 3 units, for a maximum of 4: S->A = 2, A->T = 2, S->T = 2.",
    },
    id: "max-flow-with-lower-bounds",
    name: "Maximum Flow with Lower Bounds",
    category: "flow",
    complexity: { time: "O(V E^2)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["S", "A", "T"],
        edges: [
            ["S", "A", 1, 3],
            ["A", "T", 0, 2],
            ["S", "T", 0, 2],
        ],
        source: "S",
        sink: "T",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "replace each edge by its residual capacity and update node balances",
        "add a super source and super sink for the imbalances",
        "run max flow from the super source to the super sink",
        "if any super edge is unsaturated, the lower bounds are infeasible",
        "drop the super nodes and read the feasible s-t flow from the return arc",
        "augment the residual network from s to t",
        "the maximum flow is the feasible value plus the augmentation",
        "done: report each edge flow and the maximum value",
    ],
};

export default module;
