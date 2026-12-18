/**
 * snowball-sampling.ts – Snowball Sampling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Snowball sampling grows a sample outward from a seed the way a rumor
 * spreads. Each wave expands the current frontier, keeps at most m unvisited
 * neighbors per frontier vertex, removes duplicates, and promotes the first k
 * candidates to the next frontier. Capping both the branching per vertex and
 * the width per wave keeps the sample small and connected even when the graph
 * is enormous, which is exactly why field researchers use it when the full
 * network is impossible to enumerate.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(r * (k * m log d)) for r waves and average degree d
 *   Space: O(k * m * r) for the sample and frontier
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The frontier is YELLOW (active); already sampled vertices are GREEN.
 *   - Neighbors kept by the per-vertex cap are ORANGE (visited).
 *   - Edges used to reach a new vertex are BLUE (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The sample is connected: every new vertex touches the previous frontier.
 *   - Every sampled vertex lies within r hops of the seed.
 *   - The sample size is at most 1 + r * k.
 *   - The procedure is deterministic because neighbors are expanded in order.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface SampleInput {
    graph?: Record<string, string[]>;
    start?: string;
    waveSize?: number;
    neighborCap?: number;
    waves?: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SampleInput | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "C", "D"],
        B: ["A", "E"],
        C: ["A", "F", "G"],
        D: ["A", "H"],
        E: ["B", "I"],
        F: ["C", "J"],
        G: ["C", "K"],
        H: ["D"],
        I: ["E"],
        J: ["F"],
        K: ["G"],
    };
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const neighborSets = new Map<string, Set<string>>(
        labels.map((label) => [label, new Set<string>()]),
    );
    for (const [u, targets] of Object.entries(adjacency)) {
        for (const v of targets) {
            if (u === v || !neighborSets.has(u) || !neighborSets.has(v)) continue;
            neighborSets.get(u)?.add(v);
            neighborSets.get(v)?.add(u);
        }
    }
    const neighbors = new Map<string, string[]>();
    for (const label of labels) {
        neighbors.set(label, [...(neighborSets.get(label) ?? [])].sort());
    }
    const edgeAdjacency: Record<string, string[]> = {};
    for (const label of labels) {
        edgeAdjacency[label] = (neighbors.get(label) ?? []).filter((n) => label < n);
    }

    const waveSize = Math.max(1, Math.min(8, Math.floor(Number(task.waveSize ?? 3)) || 3));
    const neighborCap = Math.max(1, Math.min(8, Math.floor(Number(task.neighborCap ?? 2)) || 2));
    const maxWaves = Math.max(1, Math.min(6, Math.floor(Number(task.waves ?? 2)) || 2));
    const start = task.start && labels.includes(task.start) ? task.start : (labels[0] ?? "A");

    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(edgeAdjacency);
    const byId = new Map(nodes.map((node) => [node.id, node]));

    const sampled = new Set<string>([start]);
    let frontier: string[] = [start];
    const reachedEdges = new Set<string>();

    let step = 0;
    const snap = (
        message: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description: message,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            waveSize,
            neighborCap,
            waves: maxWaves,
            sampled: [...sampled].sort(),
            frontier: [...frontier],
            sampleSize: sampled.size,
            ...extra,
        },
    });

    const paint = (current: string | null, kept: string[]): void => {
        for (const node of nodes) node.state = sampled.has(node.label) ? "visited" : "unvisited";
        for (const vertex of frontier) {
            const node = byId.get(`node-${vertex}`);
            if (node) node.state = "active";
        }
        for (const vertex of kept) {
            const node = byId.get(`node-${vertex}`);
            if (node) node.state = "comparing";
        }
        if (current) {
            const node = byId.get(`node-${current}`);
            if (node) node.state = "active";
        }
        for (const edge of edges) {
            edge.state = reachedEdges.has(edge.id) ? "path" : "idle";
        }
    };

    paint(null, []);
    yield snap(
        `Start at seed ${start}; each wave keeps up to ${waveSize} vertices and ${neighborCap} neighbors each.`,
        0,
    );
    step += 1;

    for (let wave = 1; wave <= maxWaves; wave += 1) {
        paint(null, []);
        yield snap(`Wave ${wave} begins with frontier [${frontier.join(", ")}].`, 1);
        step += 1;

        const candidates: string[] = [];
        const seen = new Set<string>();
        for (const vertex of frontier) {
            paint(vertex, []);
            yield snap(`Expand frontier vertex ${vertex}.`, 2);
            step += 1;

            const available = (neighbors.get(vertex) ?? []).filter((n) => !sampled.has(n));
            const kept = available.slice(0, neighborCap);
            for (const next of kept) {
                if (!seen.has(next)) {
                    seen.add(next);
                    candidates.push(next);
                }
            }
            paint(vertex, kept);
            yield snap(
                `Keep ${kept.length} of ${available.length} unvisited neighbor(s) of ${vertex}: [${kept.join(", ") || "none"}].`,
                3,
            );
            step += 1;
        }

        paint(null, []);
        yield snap(`Deduplicated candidates: [${candidates.join(", ") || "none"}].`, 4);
        step += 1;

        paint(null, []);
        yield snap(
            candidates.length === 0
                ? "Candidate list is empty; stop."
                : "Candidates remain; continue.",
            6,
        );
        step += 1;

        if (candidates.length === 0) {
            break;
        }

        const nextFrontier = candidates.slice(0, waveSize);
        for (const next of nextFrontier) {
            sampled.add(next);
            for (const from of frontier) {
                if ((neighbors.get(from) ?? []).includes(next)) {
                    reachedEdges.add(from < next ? `edge-${from}-${next}` : `edge-${next}-${from}`);
                }
            }
        }
        frontier = nextFrontier;
        paint(null, []);
        yield snap(`Next frontier [${frontier.join(", ")}]; sample size ${sampled.size}.`, 5);
        step += 1;
    }

    paint(null, []);
    yield snap(
        `Snowball sample complete: ${sampled.size} vertices [${[...sampled].sort().join(", ")}].`,
        7,
    );
}

const module: AlgorithmModule = {
    id: "snowball-sampling",
    name: "Snowball Sampling",
    category: "graph",
    complexity: { time: "O(r * k * m log d)", space: "O(k * m * r)" },
    defaultInput: {
        graph: {
            A: ["B", "C", "D"],
            B: ["A", "E"],
            C: ["A", "F", "G"],
            D: ["A", "H"],
            E: ["B", "I"],
            F: ["C", "J"],
            G: ["C", "K"],
            H: ["D"],
            I: ["E"],
            J: ["F"],
            K: ["G"],
        },
        start: "A",
        waveSize: 3,
        neighborCap: 2,
        waves: 2,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start from the seed vertex",
        "for each wave up to r:",
        "  expand each frontier vertex in order",
        "  keep at most m unvisited neighbors per vertex",
        "  collect candidates without duplicates",
        "  add the first k candidates as the next frontier",
        "  stop if the candidate list is empty",
        "done: the sampled connected subgraph",
    ],
    education: {
        intuition:
            "Snowball sampling treats a graph like a hidden population: you can only follow referrals from people you already met. Starting from a seed, each wave asks the current frontier for a bounded number of unseen contacts, trims the list to a fixed width, and repeats. The two caps control the trade-off between reach and cost.",
        invariants: [
            "Every sampled vertex except the seed was adjacent to the previous frontier.",
            "The sampled set is connected throughout.",
            "No vertex appears twice in the sample.",
            "Sample size never exceeds 1 + r * k.",
        ],
        correctness:
            "Induction on the wave number shows that each newly added vertex has a neighbor in the frontier it came from, and that frontier is already sampled, so connectivity is preserved. Since candidates are filtered by membership in the sampled set, no duplicates are introduced. The wave counter bounds the distance from the seed by r, and the width cap bounds the total size. When the candidate list is empty no further referral exists in this component, so stopping early loses nothing.",
        complexityRationale:
            "Each wave expands at most k frontier vertices, each sorting or scanning at most m of its d neighbors, which costs O(k * m log d) per wave and O(r * k * m log d) overall. Storing the sample, frontier, and reached edges takes O(k * m * r) space.",
        uses: [
            "Sampling hidden or hard-to-enumerate populations",
            "Recruiting survey participants through referrals",
            "Crawling a large graph under a budget",
            "Estimating network properties from a connected sample",
        ],
        references: [
            "Goodman, Snowball Sampling, Annals of Mathematical Statistics, 1961",
            "Heckathorn, Respondent-Driven Sampling, Social Problems, 1997",
            "Newman, Networks: An Introduction, Oxford University Press, 2010",
        ],
        workedExample:
            "From seed A with k = 3 and m = 2, the first wave keeps B and C (D is cut by the per-vertex cap). The second wave expands B and C: B offers E and C offers F and G, so the candidates E, F, G fill the frontier. The sample is A, B, C, E, F, G: connected, at most 1 + 2*3 = 7 vertices, and every vertex within two hops of A.",
    },
};

export default module;
