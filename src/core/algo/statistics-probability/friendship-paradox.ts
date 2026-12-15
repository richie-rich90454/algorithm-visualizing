/**
 * friendship-paradox.ts - The Friendship Paradox
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * On average your friends have more friends than you do. Sampling a random
 * person and then a random one of their friends oversamples high-degree people,
 * because a person with d friends is reachable through d different edges. The
 * expected degree of the sampled friend is therefore the degree-weighted mean
 * sum(d^2) / sum(d), which is at least the plain mean degree whenever the
 * degrees differ. This module computes both exactly and then samples.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E + samples * average degree) for V nodes and E edges
 *   Space: O(V + E) for the adjacency lists
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show degrees, neighbor sums, and per-node average neighbor degree.
 *   - Sampling frames accumulate the degrees of randomly reached neighbors.
 *   - The last frame compares the plain, sampled, and weighted means.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    nodeCount?: number;
    edges?: [number, number][];
    seed?: number;
    samples?: number;
}

function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function bars(values: number[], labels: string[], states: EntityState[]): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: labels[index] ?? value.toFixed(3),
        value,
        state: states[index] ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

/** The friendship paradox generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const edges: [number, number][] = Array.isArray(task.edges) && task.edges.length > 0
        ? task.edges
        : [[0, 1], [0, 2], [0, 3], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 4], [4, 7]];
    const nodeCount = typeof task.nodeCount === "number" && task.nodeCount > 0
        ? Math.floor(task.nodeCount)
        : Math.max(...edges.flat()) + 1;
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 21;
    const samples = Math.max(1, Math.min(400, Math.floor(task.samples ?? 10)));
    const rand = mulberry32(seed);

    const neighbors: number[][] = Array.from({ length: nodeCount }, () => []);
    for (const [u, v] of edges) {
        if (u < nodeCount && v < nodeCount && u !== v) {
            neighbors[u]!.push(v);
            neighbors[v]!.push(u);
        }
    }
    const degrees = neighbors.map((list) => list.length);
    const neighborSums = neighbors.map((list) => list.reduce((sum, v) => sum + degrees[v]!, 0));
    const averageNeighbor = neighborSums.map((sum, v) => (degrees[v]! > 0 ? sum / degrees[v]! : 0));
    const degreeSum = degrees.reduce((sum, d) => sum + d, 0);
    const meanDegree = degreeSum / nodeCount;
    const weightedMean = degreeSum > 0 ? degrees.reduce((sum, d) => sum + d * d, 0) / degreeSum : 0;

    const base = { nodeCount, edges: edges.map(([u, v]) => [u, v]), meanDegree, weightedMean, degreeSum };
    let step = 0;
    yield {
        stepNumber: step,
        entities: bars(new Array<number>(nodeCount).fill(0), degrees.map((_d, v) => `v${v}`), new Array<EntityState>(nodeCount).fill("idle")),
        edges: [],
        description: `Read ${nodeCount} nodes and ${edges.length} edges with seed ${seed} and ${samples} samples.`,
        codeLineNumber: 0,
        layout: "array",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(degrees, degrees.map((d, v) => `deg(${v})=${d}`), new Array<EntityState>(nodeCount).fill("comparing")),
        edges: [],
        description: "Count each node's degree from the edge list.",
        codeLineNumber: 1,
        layout: "array",
        meta: { ...base, degrees: degrees.slice() },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(neighborSums, neighborSums.map((s, v) => `nbr(${v})=${s}`), new Array<EntityState>(nodeCount).fill("active")),
        edges: [],
        description: "Sum the degrees of every node's neighbors.",
        codeLineNumber: 2,
        layout: "array",
        meta: { ...base, degrees: degrees.slice(), neighborSums: neighborSums.slice() },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(averageNeighbor, averageNeighbor.map((a, v) => `avg${v}=${a.toFixed(2)}`), new Array<EntityState>(nodeCount).fill("highlight")),
        edges: [],
        description: "Average neighbor degree per node: how popular your friends look from each node.",
        codeLineNumber: 3,
        layout: "array",
        meta: { ...base, degrees: degrees.slice(), neighborSums: neighborSums.slice(), averageNeighbor: averageNeighbor.slice() },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars([meanDegree, weightedMean], ["mean degree", "degree-weighted"], ["idle", "sorted"]),
        edges: [],
        description: `Plain mean degree ${meanDegree.toFixed(4)} versus the degree-weighted mean ${weightedMean.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { ...base, degrees: degrees.slice(), averageNeighbor: averageNeighbor.slice() },
    };
    step += 1;

    const sampled: number[] = [];
    let firstSampleShown = false;
    for (let s = 0; s < samples; s += 1) {
        const node = Math.floor(rand() * nodeCount);
        const list = neighbors[node]!;
        const friend = list.length > 0 ? list[Math.floor(rand() * list.length)]! : node;
        const friendDegree = degrees[friend]!;
        sampled.push(friendDegree);
        if (!firstSampleShown) {
            firstSampleShown = true;
            yield {
                stepNumber: step,
                entities: bars([degrees[node]!, friendDegree], [`deg(v${node})`, `deg(friend ${friend})`], ["comparing", "highlight"]),
                edges: [],
                description: `First sample: node ${node} has ${degrees[node]} friends, the chosen friend ${friend} has ${friendDegree}.`,
                codeLineNumber: 5,
                layout: "array",
                meta: { ...base, node, friend, nodeDegree: degrees[node]!, friendDegree },
            };
            step += 1;
        }
        const runningMean = sampled.reduce((sum, d) => sum + d, 0) / sampled.length;
        yield {
            stepNumber: step,
            entities: bars(sampled.slice(0, 12), sampled.slice(0, 12).map((_d, i) => `s${i}`), sampled.slice(0, 12).map(() => "visited" as EntityState)),
            edges: [],
            description: `Sample ${s + 1}: neighbor degree ${friendDegree}, running mean ${runningMean.toFixed(4)}.`,
            codeLineNumber: 6,
            layout: "array",
            meta: { ...base, sampled: sampled.slice(), runningMean, samplesDone: s + 1 },
        };
        step += 1;
    }

    const sampledMean = sampled.reduce((sum, d) => sum + d, 0) / sampled.length;
    yield {
        stepNumber: step,
        entities: bars([meanDegree, sampledMean, weightedMean], ["mean", "sampled", "weighted"], ["idle", "highlight", "sorted"]),
        edges: [],
        description: `Done: plain ${meanDegree.toFixed(3)}, sampled ${sampledMean.toFixed(3)}, weighted ${weightedMean.toFixed(3)}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: {
            ...base, degrees: degrees.slice(), neighborSums: neighborSums.slice(),
            averageNeighbor: averageNeighbor.slice(), sampled: sampled.slice(), sampledMean,
        },
    };
}

/** The friendship paradox module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Your friends are not a fair sample of people. A person with many friends appears in many friend lists, so when you pick a friend at random you are more likely to land on someone popular. This size bias makes the average friend count of friends exceed the average person's friend count, even though no single person's friends are necessarily more popular than they are.",
        invariants: [
            "The degree-weighted mean equals sum(d^2) / sum(d) over nodes with positive degree.",
            "The degree-weighted mean is at least the plain mean degree, with equality exactly when all positive degrees are equal.",
            "Each node's average neighbor degree equals its neighbor degree sum divided by its degree.",
        ],
        correctness:
            "Picking a random edge endpoint selects node v with probability d(v) / sum(d), because v is incident to d(v) edges. The expected degree of that endpoint is therefore sum(d^2) / sum(d). By the identity sum of (d - mean)^2 over nodes, this quantity is the mean plus variance over mean, which is at least the mean. The graph identity sum over v of d(v) times average neighbor degree equals sum(d^2) confirms the bookkeeping used in the frames.",
        complexityRationale:
            "Building adjacency lists touches every edge once, for O(V + E). Each of the S samples picks a neighbor in constant time on average, and the final reduction over nodes is O(V), giving O(V + E + S) time. The adjacency lists store 2E entries, so the space is O(V + E).",
        uses: [
            "Explaining size-biased sampling in social and contact networks",
            "Designing monitoring networks that intentionally sample high-degree nodes",
            "Demonstrating why a random friend is a better sentinel for epidemics",
        ],
        references: [
            "S. L. Feld, Why Your Friends Have More Friends Than You Do, American Journal of Sociology, 1991",
            "N. A. Christakis and J. H. Fowler, Social Network Sensors for Early Detection of Contagious Outbreaks, PLoS ONE, 2010",
        ],
        workedExample:
            "In a seven-person graph with degrees one, one, one, one, one, one, and six, the mean degree is 12/7, about 1.71. The degree-weighted mean is (6 + 36)/12 = 3.5, because the hub is a neighbor of almost everyone. Sampling friends lands on the hub far more often than on a leaf.",
    },
    id: "friendship-paradox",
    name: "Friendship Paradox",
    category: "statistics-probability",
    complexity: { time: "O(V + E + S)", space: "O(V + E)" },
    defaultInput: {
        nodeCount: 8,
        edges: [[0, 1], [0, 2], [0, 3], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 4], [4, 7]],
        seed: 21,
        samples: 10,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the edge list, node count, seed, and sample count",
        "compute each node's degree",
        "sum the degrees of each node's neighbors",
        "average neighbor degrees per node",
        "compute the degree-weighted mean sum(d^2) / sum(d)",
        "pick a seeded random node and one of its random neighbors",
        "accumulate the neighbor degrees seen by this sampling",
        "done: compare the sampled mean with the plain mean degree",
    ],
};

export default module;
