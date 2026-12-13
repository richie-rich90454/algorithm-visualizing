/**
 * lfr-benchmark.ts – LFR-Style Community Benchmark
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The LFR benchmark generates graphs with planted communities whose degree
 * distribution and community sizes both follow power laws, which makes it a
 * harder and more realistic test bed than a plain block model. This compact
 * version draws a power-law degree for every vertex, draws power-law community
 * sizes that sum to n, assigns each vertex to one community, then pairs degree
 * stubs: a stub is matched inside its community with probability 1 − μ and
 * outside with probability μ. The mixing parameter μ therefore controls the
 * fraction of edges that cross community boundaries. Invalid pairings (self
 * loops, duplicate edges) are rejected and retried against other stubs.
 *
 * The result is a simple graph together with the ground-truth partition, so a
 * community detector can be scored against known answers.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · dmax) to draw degrees plus O(E · n · dmax) for stub matching
 *   Space: O(n + E) for degrees, communities, stubs, and edges
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The endpoints of the edge being paired are YELLOW (comparing).
 *   - Earlier edges are BLUE (active); cross-community edges are RED (swapped).
 *   - The final frame colors vertices by community with GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every vertex keeps the degree drawn for it when matching succeeds.
 *   - The expected fraction of external edges is μ.
 *   - The graph is simple by construction: rejected pairs are retried.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface LfrInput {
    n?: number;
    averageDegree?: number;
    maxDegree?: number;
    gamma?: number;
    beta?: number;
    minCommunity?: number;
    maxCommunity?: number;
    mu?: number;
    seed?: number;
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

const pairKey = (a: number, b: number): string => (a < b ? `${a}-${b}` : `${b}-${a}`);

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as LfrInput | null) ?? {};
    const n = Math.max(6, Math.min(24, Math.floor(Number(task.n ?? 12)) || 12));
    const averageDegree = Math.max(2, Math.min(n - 1, Number(task.averageDegree ?? 4)));
    const maxDegree = Math.max(2, Math.min(n - 1, Math.floor(Number(task.maxDegree ?? 8)) || 8));
    const gamma = Math.max(1.5, Number(task.gamma ?? 2.5));
    const beta = Math.max(1.5, Number(task.beta ?? 1.5));
    const minCommunity = Math.max(2, Math.min(n, Math.floor(Number(task.minCommunity ?? 3)) || 3));
    const maxCommunity = Math.max(
        minCommunity,
        Math.min(n, Math.floor(Number(task.maxCommunity ?? 6)) || 6),
    );
    const mu = Math.max(0, Math.min(0.9, Number(task.mu ?? 0.3)));
    const seed = Math.floor(Number(task.seed ?? 1)) || 1;
    const rng = makeRng(seed);
    const labels = Array.from(
        { length: n },
        (_, i) => String.fromCharCode(65 + (i % 26)) + (i >= 26 ? String(Math.floor(i / 26)) : ""),
    );
    const nodes = makeGraphNodes(labels);

    const pick = (values: number[], weights: number[]): number => {
        const total = weights.reduce((sum, weight) => sum + weight, 0);
        let r = rng() * total;
        for (let i = 0; i < values.length; i += 1) {
            r -= weights[i] ?? 0;
            if (r <= 0) return values[i] ?? values[0]!;
        }
        return values[values.length - 1]!;
    };

    const minDegree = 2;
    const degreeValues: number[] = [];
    for (let k = minDegree; k <= maxDegree; k += 1) degreeValues.push(k);
    const degreeWeights = degreeValues.map((k) => Math.pow(k, -gamma));
    const rawDegrees = Array.from({ length: n }, () => pick(degreeValues, degreeWeights));
    const rawSum = rawDegrees.reduce((sum, d) => sum + d, 0) || 1;
    const targetSum = Math.round(n * averageDegree);
    const degrees = rawDegrees.map((d) =>
        Math.max(1, Math.min(maxDegree, Math.round((d * targetSum) / rawSum))),
    );
    let degreeSum = degrees.reduce((sum, d) => sum + d, 0);
    if (degreeSum % 2 === 1) {
        const index = degrees.findIndex((d) => d < maxDegree);
        if (index >= 0) {
            degrees[index] = (degrees[index] ?? 0) + 1;
            degreeSum += 1;
        } else {
            degrees[0] = Math.max(1, (degrees[0] ?? 1) - 1);
            degreeSum -= 1;
        }
    }

    const communityValues: number[] = [];
    for (let s = minCommunity; s <= maxCommunity; s += 1) communityValues.push(s);
    const communityWeights = communityValues.map((s) => Math.pow(s, -beta));
    const sizes: number[] = [];
    let remaining = n;
    while (remaining > 0) {
        let size = pick(communityValues, communityWeights);
        if (size > remaining) size = remaining;
        if (size < 1) break;
        sizes.push(size);
        remaining -= size;
    }
    if (sizes.length === 0) sizes.push(n);
    if (remaining > 0) sizes[sizes.length - 1] = (sizes[sizes.length - 1] ?? 0) + remaining;

    let step = 0;
    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: [],
        description: `Drew ${n} power-law degrees (sum ${degreeSum}) and ${sizes.length} community sizes [${sizes.join(", ")}].`,
        codeLineNumber: 0,
        layout: "graph",
        meta: {
            n,
            degrees: [...degrees],
            communitySizes: [...sizes],
            gamma,
            beta,
            mu,
            seed,
        },
    };
    step += 1;

    const community: number[] = [];
    for (let c = 0; c < sizes.length; c += 1) {
        for (let s = 0; s < (sizes[c] ?? 0); s += 1) community.push(c);
    }
    while (community.length < n) community.push(sizes.length - 1);
    for (let v = 0; v < n; v += 1) {
        const node = nodes[v];
        if (node) node.state = "visited";
    }
    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: [],
        description: `Assigned vertices to ${sizes.length} communities: ${labels.map((label, v) => `${label}:${community[v]}`).join(" ")}.`,
        codeLineNumber: 1,
        layout: "graph",
        meta: { communities: [...community], sizes: [...sizes] },
    };
    step += 1;

    const stubs: number[] = [];
    for (let v = 0; v < n; v += 1) {
        for (let s = 0; s < (degrees[v] ?? 0); s += 1) stubs.push(v);
    }
    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: [],
        description: `Created ${stubs.length} stubs, d(v) for every vertex.`,
        codeLineNumber: 2,
        layout: "graph",
        meta: { stubs: stubs.length, degrees: [...degrees] },
    };
    step += 1;

    for (let i = stubs.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = stubs[i]!;
        stubs[i] = stubs[j]!;
        stubs[j] = tmp;
    }
    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: [],
        description: "Shuffled the stub list with the seeded generator.",
        codeLineNumber: 3,
        layout: "graph",
        meta: { stubs: stubs.length },
    };
    step += 1;

    const used = new Array<boolean>(stubs.length).fill(false);
    const edgeSet = new Set<string>();
    const edgeList: Array<[number, number]> = [];
    const degreeLeft = [...degrees];
    let internal = 0;
    let external = 0;
    let rejected = 0;
    let unmatched = 0;

    const edgeEntities = (): Array<{
        id: string;
        sourceId: string;
        targetId: string;
        label: string;
        state: EntityState;
        directed: boolean;
    }> =>
        edgeList.map(([a, b]) => ({
            id: `edge-${labels[a]}-${labels[b]}`,
            sourceId: `node-${labels[a]}`,
            targetId: `node-${labels[b]}`,
            label:
                community[a] === community[b]
                    ? `c${community[a]}`
                    : `c${community[a]}-c${community[b]}`,
            state: community[a] === community[b] ? "active" : "swapped",
            directed: false,
        }));

    for (let i = 0; i < stubs.length; i += 1) {
        if (used[i]) continue;
        const u = stubs[i]!;
        used[i] = true;
        if ((degreeLeft[u] ?? 0) <= 0) continue;

        const candidates: number[] = [];
        for (let j = i + 1; j < stubs.length; j += 1) {
            if (used[j]) continue;
            const v = stubs[j]!;
            if (v === u || edgeSet.has(pairKey(u, v))) {
                rejected += 1;
                continue;
            }
            candidates.push(j);
        }
        if (candidates.length === 0) {
            unmatched += 1;
            continue;
        }
        const wantSame = rng() < 1 - mu;
        const same = candidates.filter((j) => community[stubs[j]!] === community[u]);
        const other = candidates.filter((j) => community[stubs[j]!] !== community[u]);
        let pool = wantSame ? (same.length > 0 ? same : other) : other.length > 0 ? other : same;
        if (pool.length === 0) pool = candidates;
        const chosen = pool[Math.floor(rng() * pool.length)]!;
        used[chosen] = true;
        const v = stubs[chosen]!;
        edgeSet.add(pairKey(u, v));
        edgeList.push([Math.min(u, v), Math.max(u, v)]);
        degreeLeft[u] = (degreeLeft[u] ?? 1) - 1;
        degreeLeft[v] = (degreeLeft[v] ?? 1) - 1;
        if (community[u] === community[v]) internal += 1;
        else external += 1;

        const left = nodes[u];
        const right = nodes[v];
        if (left) left.state = "comparing";
        if (right) right.state = "comparing";
        yield {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edgeEntities(),
            description:
                community[u] === community[v]
                    ? `Paired ${labels[u]}–${labels[v]} inside community ${community[u]} (1−μ case).`
                    : `Paired ${labels[u]}–${labels[v]} across communities ${community[u]} and ${community[v]} (μ case).`,
            codeLineNumber: 4,
            layout: "graph",
            meta: {
                u: labels[u] ?? "",
                v: labels[v] ?? "",
                internal,
                external,
                edges: edgeList.length,
            },
        };
        step += 1;
        if (left) left.state = "visited";
        if (right) right.state = "visited";
    }

    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edgeEntities(),
        description: `Pairing pass finished: ${rejected} invalid candidate(s) rejected and retried.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: { rejected, internal, external },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edgeEntities(),
        description:
            unmatched === 0
                ? "Every stub found a partner; no stub remains pairable."
                : `${unmatched} stub(s) had no valid partner.`,
        codeLineNumber: 6,
        layout: "graph",
        meta: { unmatched, degreesLeft: [...degreeLeft] },
    };
    step += 1;

    for (const node of nodes) {
        const index = labels.indexOf(node.label);
        node.state = index >= 0 && community[index] !== undefined ? "sorted" : "unvisited";
        node.metadata.community = community[index] ?? -1;
    }
    const actualDegrees = new Array<number>(n).fill(0);
    for (const [a, b] of edgeList) {
        actualDegrees[a] = (actualDegrees[a] ?? 0) + 1;
        actualDegrees[b] = (actualDegrees[b] ?? 0) + 1;
    }
    const totalEdges = edgeList.length;
    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edgeEntities(),
        description: `Done: ${totalEdges} edges, external fraction ${totalEdges > 0 ? (external / totalEdges).toFixed(2) : "0.00"} (target μ=${mu}).`,
        codeLineNumber: 7,
        layout: "graph",
        meta: {
            edges: totalEdges,
            internal,
            external,
            externalFraction: totalEdges > 0 ? Number((external / totalEdges).toFixed(3)) : 0,
            mu,
            targetDegrees: [...degrees],
            actualDegrees,
            communities: [...community],
            communitySizes: [...sizes],
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Real networks have both skewed degrees and skewed community sizes. The LFR benchmark draws both from power laws, plants the communities, and then pairs half-edges so that a controllable fraction of edges crosses community borders. The mixing parameter μ is the dial between a clean community structure and a nearly random graph.",
        invariants: [
            "Every vertex keeps the degree drawn for it whenever matching succeeds.",
            "Each vertex belongs to exactly one planted community.",
            "The expected share of edges with endpoints in different communities is μ.",
        ],
        correctness:
            "Stubs are one copy of each vertex per unit of degree, so pairing all stubs realizes the degree sequence. A pair is accepted only when it joins distinct vertices without repeating an edge, so the result is simple. Choosing the same community with probability 1−μ makes each pair internal with that probability, hence the expected external fraction is μ. The fallback pools keep the pairing total whenever one side runs out.",
        complexityRationale:
            "There are 2E stubs. Each stub scans the remaining list once for candidates, at most O(n·dmax), so matching costs O(E·n·dmax) in this reference implementation. Degrees, communities, and stubs take O(n + E) space.",
        uses: [
            "Benchmarking community-detection algorithms against ground truth",
            "Studying how mixing affects detectability",
            "Generating realistic test graphs with heavy-tailed degrees",
        ],
        references: [
            "Lancichinetti, Fortunato, and Radicchi, Benchmark graphs for testing community detection algorithms, 2008",
            "Lancichinetti and Fortunato, Community detection algorithms: a comparative analysis, 2009",
        ],
        workedExample:
            "With n = 6, degrees [2,2,2,2,2,2], communities {A,B,C} and {D,E,F}, and μ = 0.3, roughly 70% of the twelve stubs are matched within a community and 30% across. A run might produce four internal edges and two external ones, giving an external fraction 2/6 ≈ 0.33, close to μ.",
    },
    id: "lfr-benchmark",
    name: "LFR Benchmark",
    category: "graph",
    complexity: { time: "O(E · n · dmax)", space: "O(n + E)" },
    defaultInput: {
        n: 12,
        averageDegree: 4,
        maxDegree: 8,
        gamma: 2.5,
        beta: 1.5,
        minCommunity: 3,
        maxCommunity: 6,
        mu: 0.3,
        seed: 1,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "draw degrees from a power law and community sizes from a power law",
        "assign each vertex to a community of the drawn sizes",
        "give every vertex d(v) stubs",
        "shuffle the stubs with a seeded generator",
        "pair a stub with probability 1−μ inside its community, else outside",
        "reject self-loops and duplicate edges, then retry",
        "stop when no stub can be paired",
        "done: graph plus ground-truth communities",
    ],
};

export default module;
