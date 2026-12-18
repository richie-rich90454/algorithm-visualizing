/**
 * color-coding-k-path.ts – Color Coding for k-Path Detection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Finding a simple path with k vertices is hard in general, but a *colorful*
 * path is easy: if every vertex of the path has a different color, a subset
 * DP over (color set, end vertex) finds it in O(2^k m) time. Color coding
 * repeats this with random k-colorings: a fixed k-path is colorful with
 * probability k!/k^k, so a bounded number of rounds succeeds with high
 * probability, and any path the DP returns is verified to be simple because
 * its colors are all distinct.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds * 2^k * (n + m))
 *   Space: O(2^k * n) for the predecessor table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each vertex is tinted by its random color for the round (state cycles
 *     through the palette) and its label shows the color index.
 *   - Vertices of the recovered path turn GREEN (sorted) at the end.
 *   - DP extensions flash the new endpoint BLUE (active).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface Task {
    graph?: Record<string, string[]>;
    k?: number;
    seed?: number;
}

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["A", "D"],
    C: ["A", "D", "E"],
    D: ["B", "C", "F"],
    E: ["C", "F"],
    F: ["D", "E"],
};

const MAX_ROUNDS = 12;
const COLOR_STATES: EntityState[] = ["visited", "comparing", "highlight", "pivot"];

/** A small linear congruential generator: deterministic across runs. */
function makeRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const raw = task.graph ?? DEFAULT_GRAPH;
    const vertices: string[] = [];
    const seen = new Set<string>();
    for (const [source, neighbors] of Object.entries(raw)) {
        if (!seen.has(source)) {
            seen.add(source);
            vertices.push(source);
        }
        for (const target of Array.isArray(neighbors) ? neighbors : []) {
            if (typeof target === "string" && !seen.has(target)) {
                seen.add(target);
                vertices.push(target);
            }
        }
    }
    const present = new Set(vertices);
    const adjacency: Record<string, string[]> = {};
    for (const vertex of vertices) {
        adjacency[vertex] = (raw[vertex] ?? []).filter((target) => present.has(target));
    }

    const requested =
        typeof task.k === "number" && Number.isFinite(task.k) ? Math.floor(task.k) : 4;
    const k = Math.max(2, Math.min(6, requested, Math.max(2, vertices.length)));
    const seed = typeof task.seed === "number" && Number.isFinite(task.seed) ? task.seed : 20240607;

    const nodes = makeGraphNodes(vertices);
    const edges = makeGraphEdges(adjacency);
    const random = makeRandom(seed);

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
        states: Map<string, EntityState> = new Map(),
        colors: Map<string, number> = new Map(),
        edgeStates: Map<string, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({
            ...node,
            label: colors.has(node.label) ? `${node.label}:${colors.get(node.label)}` : node.label,
            state: states.get(node.label) ?? "unvisited",
            metadata: { ...node.metadata },
        })),
        edges: edges.map((edge) => ({
            ...edge,
            state:
                edgeStates.get(`${edge.sourceId.slice(5)}|${edge.targetId.slice(5)}`) ??
                edgeStates.get(`${edge.targetId.slice(5)}|${edge.sourceId.slice(5)}`) ??
                "idle",
        })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    yield snap(`Read ${vertices.length} vertices and look for a path with k = ${k} vertices.`, 0, {
        vertices: vertices.length,
        k,
    });
    step += 1;

    let found: string[] = [];
    for (let round = 0; round < MAX_ROUNDS && found.length === 0; round += 1) {
        const colors = new Map<string, number>();
        for (const vertex of vertices) {
            colors.set(vertex, Math.floor(random() * k) % k);
        }
        const tint = new Map<string, EntityState>();
        for (const vertex of vertices) {
            tint.set(
                vertex,
                COLOR_STATES[(colors.get(vertex) ?? 0) % COLOR_STATES.length] ?? "visited",
            );
        }

        yield snap(
            `Round ${round + 1}: begin a fresh random coloring.`,
            1,
            { round: round + 1 },
            tint,
        );
        step += 1;
        yield snap(
            `Coloring: ${vertices.map((vertex) => `${vertex}=${colors.get(vertex)}`).join(", ")}.`,
            2,
            { round: round + 1 },
            tint,
            colors,
        );
        step += 1;

        const full = (1 << k) - 1;
        const dp: Array<Map<string, string | null>> = Array.from(
            { length: 1 << k },
            () => new Map(),
        );
        yield snap(`Start the subset table with ${1 << k} color sets.`, 3, { round: round + 1 });
        step += 1;

        for (const vertex of vertices) {
            const color = colors.get(vertex) ?? 0;
            dp[1 << color]?.set(vertex, null);
            yield snap(
                `Seed dp[{${color}}][${vertex}] = ${vertex}.`,
                4,
                { round: round + 1, vertex, color },
                tint,
                colors,
            );
            step += 1;
        }

        for (let mask = 1; mask <= full; mask += 1) {
            const endings = dp[mask];
            if (!endings || endings.size === 0) {
                continue;
            }
            yield snap(
                `Color set ${mask.toString(2).padStart(k, "0")} has ${endings.size} ending vertex(es).`,
                5,
                { round: round + 1, mask: mask.toString(2).padStart(k, "0") },
                tint,
                colors,
            );
            step += 1;
            for (const vertex of vertices) {
                if (!endings.has(vertex)) {
                    continue;
                }
                for (const neighbor of adjacency[vertex] ?? []) {
                    const color = colors.get(neighbor) ?? 0;
                    if ((mask & (1 << color)) !== 0) {
                        continue;
                    }
                    const next = mask | (1 << color);
                    const target = dp[next];
                    if (!target || target.has(neighbor)) {
                        continue;
                    }
                    target.set(neighbor, vertex);
                    const nextTint = new Map(tint);
                    nextTint.set(neighbor, "active");
                    yield snap(
                        `Extend ${vertex} -> ${neighbor}: color set ${next.toString(2).padStart(k, "0")} now ends at ${neighbor}.`,
                        5,
                        { round: round + 1, from: vertex, to: neighbor },
                        nextTint,
                        colors,
                    );
                    step += 1;
                }
            }
        }

        const finalEndings = dp[full];
        if (finalEndings && finalEndings.size > 0) {
            let end: string | undefined = vertices.find((vertex) => finalEndings.has(vertex));
            const path: string[] = [];
            let mask = full;
            while (end !== undefined) {
                path.push(end);
                const predecessor = dp[mask]?.get(end) ?? null;
                mask ^= 1 << (colors.get(end) ?? 0);
                end = predecessor ?? undefined;
            }
            path.reverse();
            found = path;
            const pathTint = new Map<string, EntityState>();
            for (const vertex of vertices) {
                pathTint.set(vertex, path.includes(vertex) ? "sorted" : "unvisited");
            }
            yield snap(
                `All ${k} colors are used: the colorful path is ${path.join(" -> ")}.`,
                6,
                { round: round + 1, path },
                pathTint,
                colors,
            );
            step += 1;
        }
    }

    const finalStates = new Map<string, EntityState>();
    for (const vertex of vertices) {
        finalStates.set(vertex, found.includes(vertex) ? "sorted" : "unvisited");
    }
    yield snap(
        found.length > 0
            ? `Found a simple path of ${found.length} vertices: ${found.join(" -> ")}.`
            : `No colorful k-path appeared in ${MAX_ROUNDS} rounds; a longer run would raise the success probability.`,
        7,
        { found: found.length > 0, path: found },
        finalStates,
    );
}

const module: AlgorithmModule = {
    id: "color-coding-k-path",
    name: "Color Coding (k-Path)",
    category: "graph",
    complexity: { time: "O(rounds * 2^k * (n + m))", space: "O(2^k * n)" },
    defaultInput: { graph: DEFAULT_GRAPH, k: 4, seed: 20240607 },
    visualType: "graph",
    run,
    pseudocode: [
        "read graph G, target length k, and a fixed seed",
        "repeat for a bounded number of rounds:",
        "  color every vertex randomly with one of k colors",
        "  start a DP table over color subsets and end vertices",
        "  for each vertex v: dp[{color(v)}][v] = v",
        "  for each color subset S, extend every dp[S][v] to a neighbor u whose color is not in S",
        "  if some dp[all colors][v] exists, rebuild the path and return it",
        "done: report the colorful path, or that the round limit was reached",
    ],
    education: {
        intuition:
            "A path is hard to find because it must avoid repeats. If every vertex on the path has a different color, the color set itself records which vertices were used, so a subset DP can extend paths safely. Random colorings turn the hard problem into many easy ones: each coloring either contains a colorful k-path or does not, and a real k-path is colorful often enough that a few rounds succeed with high probability.",
        invariants: [
            "dp[S][v] is set only when a simple path using exactly the colors in S ends at v.",
            "Every extension adds a color not in S, so a path never revisits a vertex.",
            "The reconstructed path has exactly k vertices, one per color.",
        ],
        correctness:
            "The DP is exact for a fixed coloring: by induction on |S|, dp[S][v] is reachable if and only if some simple path with color set S ends at v. If a k-path is colorful under the coloring, the DP finds it and the reconstruction returns it. Because colors are distinct on the returned path, the path is simple. The randomized outer loop only affects how often a colorful coloring appears; a returned path is always valid, and the probability of missing an existing k-path after r rounds is at most (1 - k!/k^k)^r.",
        complexityRationale:
            "For one coloring there are 2^k color subsets and each is extended along at most m edges, so a round costs O(2^k (n + m)); the predecessor table stores up to n entries per subset. Repeating r rounds multiplies the time by r while the space stays O(2^k n).",
        uses: [
            "Detecting short paths and motifs in biological networks",
            "Finding simple cycles of bounded length in large graphs",
            "A canonical example of derandomization via perfect hash families",
        ],
        references: [
            "Alon, Yuster, and Zwick, Color-coding, Journal of the ACM, 1995",
            "Naor, Schulman, and Srinivasan, Splitters and near-optimal derandomization, FOCS 1995",
            "Cygan et al., Parameterized Algorithms, Springer 2015",
        ],
        workedExample:
            "On the path A-B-C-D with a second route A-C, let k = 4 and suppose the coloring is A=1, B=2, C=3, D=0. The table seeds each singleton, extends A to B with set {1,2}, A to C with {1,3}, then B to C with {1,2,3}, and finally C to D with all four colors, reconstructing A-B-C-D. If instead B and C shared a color, that path would be invisible and another round would be needed.",
    },
};

export default module;
