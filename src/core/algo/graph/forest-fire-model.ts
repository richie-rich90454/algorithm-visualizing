/**
 * forest-fire-model.ts – Forest Fire Sampling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The forest fire model grows a subgraph outward from a seed. When a burning
 * vertex is processed it burns a geometrically distributed number of forward
 * edges to vertices not yet burned, adding those vertices to the fire, and a
 * geometrically distributed number of backward edges to vertices already
 * burned. Each new vertex joins the queue, so the fire spreads recursively
 * until no forward edge survives. The forward probability p controls how
 * far the fire reaches; the backward probability q controls how many landing
 * edges it closes behind itself.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) over the burned subgraph, each edge inspected once per end
 *   Space: O(V + E) for the queue, burned set, and burned edges
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Burned vertices are ORANGE (visited); the vertex being processed is GOLD.
 *   - Forward burned edges are BLUE (path); backward edges are PURPLE (highlight).
 *   - Each frame reports the burned set and the queue.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The burned subgraph is connected: every new vertex arrives by an edge.
 *   - Backward burns never add a vertex, only an edge between burned ones.
 *   - With p = 1 and q = 0 the process is a plain BFS of the seed component.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["A", "D", "E"],
    C: ["A", "F"],
    D: ["B", "G"],
    E: ["B", "F", "G"],
    F: ["C", "E", "H"],
    G: ["D", "E", "H"],
    H: ["F", "G", "I"],
    I: ["H", "J"],
    J: ["I"],
};

/** Deterministic 32-bit PRNG shared with the other randomized graph modules. */
function mulberry32(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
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
            seed?: string;
            forward?: number;
            backward?: number;
            randomSeed?: number;
        } | null) ?? {};
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);
    const start = labels.includes(String(task.seed ?? "A"))
        ? String(task.seed ?? "A")
        : (labels[0] ?? "A");
    const p = Math.max(0, Math.min(1, Number(task.forward ?? 0.4)));
    const q = Math.max(0, Math.min(1, Number(task.backward ?? 0.25)));
    const rand = mulberry32(Math.floor(task.randomSeed ?? 5));
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const burned = new Set<string>([start]);
    const queue: string[] = [start];
    const edgeMap = new Map<string, VisualEdge>();
    let step = 0;
    let processed = 0;

    const edgeKey = (u: string, v: string): string => [u, v].sort().join("-");
    const addEdge = (u: string, v: string, state: EntityState): void => {
        const key = edgeKey(u, v);
        const existing = edgeMap.get(key);
        if (existing) {
            if (state === "highlight") existing.state = "highlight";
            return;
        }
        edgeMap.set(key, {
            id: `edge-${key}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: "",
            state,
            directed: false,
        });
    };

    const paint = (current: string): void => {
        for (const n of nodes) {
            n.state = (
                n.label === current ? "comparing" : burned.has(n.label) ? "visited" : "unvisited"
            ) as EntityState;
        }
    };

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        paint(String(meta.current ?? ""));
        return {
            stepNumber: step++,
            entities: nodes.map((n) => ({ ...n })),
            edges: [...edgeMap.values()].map((e) => ({ ...e })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                labels: labels.join(","),
                burnedList: [...burned].sort(),
                burnedCount: burned.size,
                queue: queue.join(","),
                edgeCount: edgeMap.size,
                forward: p,
                backward: q,
                randomSeed: Math.floor(task.randomSeed ?? 5),
                ...meta,
            },
        };
    };

    if (labels.length === 0) {
        yield snap("Empty graph – the fire has nowhere to spread.", 0);
        return;
    }

    yield snap(`Ignite ${start} with forward probability ${p} and backward probability ${q}.`, 0, {
        current: start,
    });

    while (queue.length > 0) {
        const v = queue.shift() as string;
        processed += 1;
        yield snap(`Dequeue burning vertex ${v}.`, 1, { current: v, processed });

        const unburned = adjacency[v].filter((u) => !burned.has(u));
        const forwardBurned: string[] = [];
        for (const u of unburned) {
            if (rand() >= p) break;
            burned.add(u);
            queue.push(u);
            addEdge(v, u, "path");
            forwardBurned.push(u);
        }
        yield snap(
            forwardBurned.length > 0
                ? `Forward burn from ${v}: [${forwardBurned.join(", ")}] joined the fire.`
                : `Forward burn from ${v}: the first random draw failed, so no neighbor joined.`,
            2,
            { current: v, forwardBurned },
        );

        const alreadyBurned = adjacency[v].filter((u) => burned.has(u) && u !== v);
        const backwardBurned: string[] = [];
        for (const u of alreadyBurned) {
            if (rand() >= q) break;
            addEdge(v, u, "highlight");
            backwardBurned.push(u);
        }
        yield snap(
            `Backward burn from ${v}: ${backwardBurned.length} landing edge(s) to already burned vertices.`,
            3,
            { current: v, backwardBurned: backwardBurned.join(",") },
        );

        yield snap(
            `Enqueue the ${forwardBurned.length} newly burned node(s); queue is [${queue.join(", ")}].`,
            4,
            { current: v, enqueued: forwardBurned },
        );
    }

    for (const n of nodes) {
        if (burned.has(n.label)) n.state = "sorted";
    }
    yield snap(
        `Done: the fire burned ${burned.size} node(s) and ${edgeMap.size} edge(s) from ${start}.`,
        5,
        { final: true, processed },
    );
}

const module: AlgorithmModule = {
    id: "forest-fire-model",
    name: "Forest Fire Sampling",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH, seed: "A", forward: 0.4, backward: 0.25, randomSeed: 5 },
    visualType: "graph",
    run,
    pseudocode: [
        "mark the seed vertex burning and add it to the queue",
        "dequeue a burning vertex v",
        "burn unburned neighbors of v forward while a random draw is below p",
        "burn edges back to already burned neighbors while a random draw is below q",
        "enqueue each newly burned vertex",
        "done: report the burned subgraph",
    ],
    education: {
        intuition:
            "A fire spreading through a forest is a useful picture for sampling a network. Forward edges carry the fire into new territory, while backward edges close loops among places already burned. Because the number of edges tried is geometric rather than fixed, most fires stay small while a few explore large regions, which is exactly the heavy-tailed behavior seen in real networks.",
        invariants: [
            "Every burned vertex except the seed arrived through a forward edge from a burned vertex.",
            "Backward burns only add edges between vertices that are already burned.",
            "The queue contains exactly the burned vertices whose forward edges are not yet processed.",
        ],
        correctness:
            "The seed is burned at the start, and a vertex is added to the burned set only immediately before its forward edge is recorded and it is appended to the queue. Processing the queue until it is empty therefore visits every burned vertex once, and the recorded edges span the burned set because each vertex has a parent edge. Geometric stopping with probability p or q means each candidate edge is tried until the first failure, matching the model's edge-burning rule.",
        complexityRationale:
            "Each burned vertex is dequeued once and each of its incident edges is inspected at most once as a forward candidate and once as a backward candidate. The work is proportional to the burned subgraph, O(V + E), and the queue, burned set, and edge map each hold O(V + E) entries.",
        uses: [
            "Sampling representative subgraphs from large online networks",
            "Estimating degree distributions and community structure from samples",
            "Generating realistic-looking graphs for experiments",
        ],
        references: [
            "Leskovec, Kleinberg, and Faloutsos, Graphs over Time: Densification Laws, Shrinking Diameters and Possible Explanations, KDD (2005)",
            "Leskovec and Faloutsos, Sampling from Large Graphs, KDD (2006)",
            "Newman, Networks: An Introduction, Oxford University Press (2010)",
        ],
        workedExample:
            "From seed A with p = 1 and q = 0, every unburned neighbor of A joins, then every unburned neighbor of those vertices joins, and so on. The fire covers the whole component of A and records exactly a spanning tree of it, one edge per newly burned vertex.",
    },
};

export default module;
