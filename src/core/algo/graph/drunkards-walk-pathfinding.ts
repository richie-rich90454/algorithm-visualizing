/**
 * drunkards-walk-pathfinding.ts - Drunkard's Walk Pathfinding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Instead of exploring toward the goal, the walker picks a random neighbor at
 * every step and stumbles around until it hits the target or runs out of its
 * step budget. On a finite connected graph the walk reaches every vertex
 * eventually, so it is correct in the limit, but the expected number of steps
 * can be enormous and the path it finds is nowhere near shortest.
 *
 * The randomness comes from a seeded Mulberry32 generator, so the same seed
 * always produces the same walk and the visualization is reproducible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * average degree) for a budgeted walk
 *   Space: O(V + E) for the graph and visit counters
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current vertex is YELLOW (comparing).
 *   - Previously visited vertices are BLUE (visited) with a visit count.
 *   - Traversed edges are BLUE (path); the target turns GREEN when reached.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

/** Seeded Mulberry32 generator: deterministic and dependency free. */
function makeRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, string[]>;
            start?: string;
            target?: string;
            seed?: number;
            maxSteps?: number;
        } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "D"],
        C: ["A", "E"],
        D: ["B", "F"],
        E: ["C", "F"],
        F: ["D", "E", "G"],
        G: ["F"],
    };
    const labels = [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])];
    const start = task.start && labels.includes(task.start) ? task.start : (labels[0] ?? "A");
    const target =
        task.target && labels.includes(task.target)
            ? task.target
            : (labels[labels.length - 1] ?? start);
    const seed = Number.isFinite(task.seed) ? Math.trunc(Number(task.seed)) : 12345;
    const maxSteps = Math.max(1, Math.min(60, Math.trunc(task.maxSteps ?? 30)));

    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(adjacency);
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const setNode = (label: string, state: EntityState): void => {
        const node = byId.get(`node-${label}`);
        if (node) node.state = state;
    };
    const setEdge = (from: string, to: string, state: EntityState): void => {
        const edge = edges.find(
            (e) => e.sourceId === `node-${from}` && e.targetId === `node-${to}`,
        );
        if (edge) edge.state = state;
    };
    const reset = (): void => {
        for (const node of nodes) node.state = "unvisited";
        for (const edge of edges) edge.state = "idle";
    };

    let step = 0;
    const counts: Record<string, number> = { [start]: 1 };
    const trail: string[] = [];
    const snap = (
        line: number,
        description: string,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({
            ...node,
            label: counts[node.label] ? `${node.label}:${counts[node.label]}` : node.label,
            metadata: { ...node.metadata, visits: counts[node.label] ?? 0 },
        })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph" as const,
        meta: {
            steps: trail.length,
            reached: trail.includes(target),
            visits: { ...counts },
            ...meta,
        },
    });

    reset();
    setNode(start, "comparing");
    yield snap(
        0,
        `Drunkard's walk from ${start} toward ${target}, seed ${seed}, at most ${maxSteps} steps.`,
        {
            seed,
        },
    );
    step += 1;

    const random = makeRandom(seed);
    let current = start;
    let reached = current === target;

    for (let taken = 1; taken <= maxSteps && !reached; taken += 1) {
        const neighbors = adjacency[current] ?? [];
        if (neighbors.length === 0) break;

        if (taken === 1) {
            yield snap(
                1,
                `${current} has ${neighbors.length} neighbor(s); each step picks one uniformly.`,
                {
                    degree: neighbors.length,
                },
            );
            step += 1;
        }

        const index = Math.floor(random() * neighbors.length);
        const next = neighbors[Math.min(index, neighbors.length - 1)] as string;
        trail.push(`${current}->${next}`);
        counts[next] = (counts[next] ?? 0) + 1;
        current = next;
        reached = current === target;

        reset();
        for (const vertex of Object.keys(counts)) setNode(vertex, "visited");
        setNode(current, "comparing");
        for (const edge of trail) {
            const [from, to] = edge.split("->") as [string, string];
            setEdge(from, to, "path");
        }
        if (reached) setNode(target, "sorted");
        yield snap(
            2,
            reached
                ? `Step ${taken}: stumbled into ${target}; the walk stops.`
                : `Step ${taken}: moved ${trail[trail.length - 1]} (${counts[current]} visit(s) at ${current}).`,
            { current, taken },
        );
        step += 1;
    }

    reset();
    for (const vertex of Object.keys(counts)) setNode(vertex, "visited");
    setNode(current, reached ? "sorted" : "error");
    for (const edge of trail) {
        const [from, to] = edge.split("->") as [string, string];
        setEdge(from, to, "path");
    }
    yield snap(
        3,
        reached
            ? `Done after ${trail.length} step(s): reached ${target}, but a walk gives no shortest-path guarantee.`
            : `Done after ${trail.length} step(s): the budget ran out before ${target}; a longer walk would only help on average.`,
        { current, budget: maxSteps, trail: trail.join(" "), reached },
    );
    step += 1;

    yield snap(
        4,
        `Visit counts: ${Object.entries(counts)
            .map(([v, c]) => `${v}=${c}`)
            .join(", ")}.`,
        {
            current,
            trail: trail.join(" "),
            budget: maxSteps,
            distinctVisited: Object.keys(counts).length,
        },
    );
}

const module: AlgorithmModule = {
    id: "drunkards-walk-pathfinding",
    name: "Drunkard's Walk Pathfinding",
    category: "graph",
    complexity: { time: "O(steps * degree)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: ["B", "C"],
            B: ["A", "D"],
            C: ["A", "E"],
            D: ["B", "F"],
            E: ["C", "F"],
            F: ["D", "E", "G"],
            G: ["F"],
        },
        start: "A",
        target: "G",
        seed: 12345,
        maxSteps: 30,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start at the source with the seeded generator",
        "for each step, list the neighbors of the current vertex",
        "pick a neighbor with the generator and move there",
        "stop when the target is reached or the step budget runs out",
        "done: report steps, reached flag, and visit counts",
    ],
    education: {
        intuition:
            "A random walk has no sense of direction. From each vertex it chooses a neighbor by chance, so it often doubles back and can revisit the same corner many times. On a finite connected graph every vertex is eventually reached with probability one, which is why the method is 'correct', but 'eventually' can be far longer than any budget.",
        invariants: [
            "Every move follows an edge of the graph, so the trail is a valid walk.",
            "Visit counts sum to the number of steps plus one (the start).",
            "The seeded generator makes the whole trail reproducible from the seed.",
        ],
        correctness:
            "On a connected finite graph, the simple random walk is recurrent: with probability one it visits every vertex infinitely often, so it reaches the target eventually. With a step budget the guarantee disappears, and the algorithm honestly reports whether the target was reached within the budget. It never claims a path is shortest, because the walk has no notion of distance.",
        complexityRationale:
            "Each step looks at the current adjacency list and draws one random number, costing O(degree) in the worst case, for O(steps * degree) total. Space is O(V + E) for the graph plus O(V) visit counters. The expected hitting time can be as large as O(V * E) or worse, which is why the budget matters.",
        uses: [
            "Sampling nodes in a network when no map is available",
            "Modeling diffusion and Brownian motion on graphs",
            "A baseline that shows why heuristic search beats blind wandering",
        ],
        references: [
            "Lovasz, Random Walks on Graphs: A Survey, 1993",
            "Aldous and Fill, Reversible Markov Chains and Random Walks on Graphs",
            "Mulberry32 generator by Tommy Ettinger (public domain)",
        ],
        workedExample:
            "With seed 12345 on the sample graph, the walk goes A, C, A, B, D, F, E, C, E, F and reaches G on step ten. It took ten steps where the shortest path A to C to E to F to G takes four, and it visited A, C, E, and F twice each.",
    },
};

export default module;
