/**
 * metropolis-hastings-random-walk.ts – Metropolis-Hastings Random Walk
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A plain random walk on a graph visits high-degree vertices more often, so it
 * is a biased sampler. The Metropolis-Hastings random walk removes that bias:
 * from the current vertex u it proposes a uniformly random neighbor v and
 * accepts the move with probability min(1, deg(u)/deg(v)). A move to a
 * higher-degree vertex is therefore discounted by the degree ratio, while a
 * move to a lower-degree vertex is always accepted. The resulting chain is
 * reversible with respect to the uniform distribution, so the visit histogram
 * converges to uniform over the vertices – the standard way to sample nodes
 * from a network without knowing its size.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps · dmax) – each proposal picks a neighbor in O(1) with a list
 *   Space: O(V + E) for the graph plus O(V) visit counters
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current vertex is YELLOW (comparing) and the proposed vertex BLUE.
 *   - Accepted moves turn the traversed edge GREEN (sorted); rejected ones RED.
 *   - Node metadata carries the running visit count.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The stationary distribution is uniform whenever the graph is connected.
 *   - Detailed balance holds: π(u)·P(u→v) = π(v)·P(v→u) with π constant.
 *   - On a regular graph the acceptance probability is always one, so it
 *     reduces to the ordinary random walk.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface MhrwInput {
    graph?: Record<string, string[]>;
    steps?: number;
    seed?: number;
    start?: string;
}

function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MhrwInput | null) ?? {};
    const adjacencyInput = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "C", "D"],
        C: ["A", "B", "D"],
        D: ["B", "C", "E"],
        E: ["D"],
    };
    const steps = Math.max(1, Math.min(4000, Math.floor(Number(task.steps ?? 40)) || 40));
    const seed = Math.floor(Number(task.seed ?? 3)) || 3;
    const rng = makeRng(seed);
    const labels = [
        ...new Set([...Object.keys(adjacencyInput), ...Object.values(adjacencyInput).flat()]),
    ].sort();
    const n = labels.length;
    const indexOf = new Map(labels.map((label, i) => [label, i]));
    const neighbors: number[][] = labels.map(() => []);
    for (const [u, list] of Object.entries(adjacencyInput)) {
        const i = indexOf.get(u);
        if (i === undefined) continue;
        for (const v of list) {
            const j = indexOf.get(v);
            if (j === undefined || i === j) continue;
            if (!neighbors[i]!.includes(j)) neighbors[i]!.push(j);
            if (!neighbors[j]!.includes(i)) neighbors[j]!.push(i);
        }
    }
    const degree = neighbors.map((list) => list.length);
    const nodes = makeGraphNodes(labels);
    const edges = neighbors.flatMap((list, u) =>
        list
            .filter((v) => u < v)
            .map((v) => ({
                id: `edge-${labels[u]}-${labels[v]}`,
                sourceId: `node-${labels[u]}`,
                targetId: `node-${labels[v]}`,
                label: "",
                state: "idle" as EntityState,
                directed: false,
            })),
    );
    const startIndex =
        task.start !== undefined && indexOf.has(task.start) ? indexOf.get(task.start)! : 0;
    const visits = new Array<number>(n).fill(0);
    let current = startIndex;
    visits[current] = 1;
    let step = 0;

    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node, i) => ({
            ...node,
            state:
                i === current
                    ? ("comparing" as EntityState)
                    : visits[i]! > 0
                      ? ("visited" as EntityState)
                      : ("unvisited" as EntityState),
            metadata: { ...node.metadata, visits: visits[i] ?? 0 },
        })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            current: labels[current] ?? "",
            visits: [...visits],
            steps,
            ...meta,
        },
    });

    yield snap(
        `Start at ${labels[current]}; visit counts begin at one there and zero elsewhere.`,
        0,
    );
    step += 1;

    for (let t = 0; t < steps; t += 1) {
        const options = neighbors[current] ?? [];
        const proposed =
            options.length > 0 ? options[Math.floor(rng() * options.length)]! : current;
        const acceptProbability =
            degree[proposed]! > 0 ? Math.min(1, (degree[current] ?? 0) / degree[proposed]!) : 1;

        if (t === 0) {
            for (const edge of edges) edge.state = "idle";
            const edge = edges.find(
                (e) =>
                    (e.sourceId === `node-${labels[current]}` &&
                        e.targetId === `node-${labels[proposed]}`) ||
                    (e.targetId === `node-${labels[current]}` &&
                        e.sourceId === `node-${labels[proposed]}`),
            );
            if (edge) edge.state = "active";
            yield snap(
                `Propose moving ${labels[current]} → ${labels[proposed]} (degrees ${degree[current]} → ${degree[proposed]}).`,
                1,
                { proposed: labels[proposed] ?? "", acceptProbability },
            );
            step += 1;
            yield snap(
                `Accept with probability min(1, ${degree[current]}/${degree[proposed]}) = ${acceptProbability.toFixed(3)}.`,
                2,
                { proposed: labels[proposed] ?? "", acceptProbability },
            );
            step += 1;
        }

        const from = current;
        const accepted = rng() < acceptProbability;
        if (accepted) current = proposed;
        visits[current] = (visits[current] ?? 0) + 1;

        const edge = edges.find(
            (e) =>
                (e.sourceId === `node-${labels[from]}` &&
                    e.targetId === `node-${labels[proposed]}`) ||
                (e.targetId === `node-${labels[from]}` &&
                    e.sourceId === `node-${labels[proposed]}`),
        );
        if (edge) edge.state = accepted ? "sorted" : "swapped";
        yield snap(
            accepted
                ? `Accepted: moved to ${labels[current]}.`
                : `Rejected: stayed at ${labels[current]} (degree ratio favored the proposal).`,
            3,
            { accepted, proposed: labels[proposed] ?? "", acceptProbability },
        );
        step += 1;
    }

    for (const node of nodes) node.state = "sorted";
    const total = visits.reduce((sum, value) => sum + value, 0);
    yield snap(
        `Done: ${total} visits, frequencies ${visits.map((value, i) => `${labels[i]}=${(value / total).toFixed(2)}`).join(", ")}.`,
        4,
        { total, fractions: visits.map((value) => Number((value / total).toFixed(3))) },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A plain random walk is lazy about high-degree vertices because they have more ways in. To sample vertices uniformly, discount a move by how much easier the destination is to enter: accept a jump from u to v only with probability deg(u)/deg(v) when v has the larger degree. The chain then spends the same expected time at every vertex.",
        invariants: [
            "The current vertex is always a vertex of the input graph.",
            "Every visit counter increases by exactly one per step.",
            "The acceptance probability is min(1, deg(u)/deg(v)) for a proposed u → v.",
        ],
        correctness:
            "For an edge u–v the proposal probability is 1/deg(u) from u and 1/deg(v) from v. With uniform target π, the flow u → v is (1/n)·(1/deg(u))·min(1, deg(u)/deg(v)) and the reverse flow is (1/n)·(1/deg(v))·min(1, deg(v)/deg(u)). Both equal 1/(n·max(deg(u), deg(v))), so detailed balance holds. An irreducible aperiodic chain with uniform stationary distribution converges to it, hence the visit histogram estimates the uniform law.",
        complexityRationale:
            "Each step draws one neighbor and one uniform number, O(1) plus the O(1) neighbor lookup, so steps cost O(steps) time; storing the graph and the counters costs O(V + E) space.",
        uses: [
            "Uniform node sampling from online social networks",
            "Estimating averages over a network without a full crawl",
            "Building unbiased training samples for graph learning",
        ],
        references: [
            "Metropolis et al., Equation of State Calculations by Fast Computing Machines, 1953",
            "Gjoka, Kurant, Butts, and Markopoulou, Walking in Facebook: A Case Study of Unbiased Sampling of OSNs, 2010",
        ],
        workedExample:
            "On a path A–B–C the degrees are 1, 2, 1. From B, proposing A is always accepted because deg(B)/deg(A) = 2 caps at 1, while proposing C has the same ratio. From A, the only proposal B has acceptance min(1, 1/2) = 1/2, which is exactly what keeps A from being under-visited.",
    },
    id: "metropolis-hastings-random-walk",
    name: "Metropolis-Hastings Random Walk",
    category: "graph",
    complexity: { time: "O(steps)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: ["B", "C"],
            B: ["A", "C", "D"],
            C: ["A", "B", "D"],
            D: ["B", "C", "E"],
            E: ["D"],
        },
        steps: 40,
        seed: 3,
        start: "A",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start at a chosen vertex and zero the visit counts",
        "pick a uniformly random neighbor v of the current vertex u",
        "accept the move with probability min(1, deg(u)/deg(v))",
        "otherwise stay at u; increment the visit count",
        "done: visit histogram estimates the uniform distribution",
    ],
};

export default module;
