/**
 * color-coding-simple-path.ts - Color-Coding Search for a Simple Path
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Finding a simple path with a fixed number of edges is hard in general, but
 * coloring the vertices with k + 1 colors makes it easy: a path is *colorful*
 * when its vertices all have different colors, and a colorful path is simple
 * by construction. For one coloring, a subset DP over (end vertex, color set)
 * finds the longest colorful path. Repeating with fresh random colorings makes
 * the chance of success high; a seeded generator keeps the run deterministic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(attempts * 2^k * k * (V + E)) for the subset DP per attempt
 *   Space: O(2^k * V) for the DP table and predecessors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertex color classes map onto a rotating palette of entity states.
 *   - The current DP layer is highlighted; a found path glows CYAN (path).
 *   - meta tracks the attempt, the layer, and the best path length.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Any colorful path is automatically a simple path.
 *   - A path of k + 1 vertices uses exactly k + 1 distinct colors.
 *   - More attempts trade runtime for a higher success probability.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adj = Record<string, string[]>;

const PALETTE: EntityState[] = ["active", "comparing", "visited", "highlight", "pivot", "sorted"];

// Color sets are 32-bit masks, so the DP is only exact on small vertex sets.
const MAX_VERTICES = 20;

function rng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function popcount(x: number): number {
    let count = 0;
    let value = x;
    while (value > 0) {
        count += value & 1;
        value >>>= 1;
    }
    return count;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { graph?: Adj; k?: number; seed?: number; iterations?: number } | null) ?? {};
    const graph: Adj = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "D", "E"],
        C: ["A", "D"],
        D: ["B", "C", "E"],
        E: ["B", "D"],
    };
    const vertices = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const requestedK = Math.max(1, Math.floor(task.k ?? 3));
    const k = vertices.length > 1 ? Math.min(requestedK, vertices.length - 1) : 0;
    const colors = k + 1;
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 7;
    const iterations = Math.max(1, Math.floor(task.iterations ?? 12));

    const adjacency = new Map<string, string[]>(
        vertices.map((v) => [v, (graph[v] ?? []).map(String).filter((w) => vertices.includes(w))]),
    );
    const nodes = makeGraphNodes(vertices);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const edgeSeen = new Set<string>();
    const edges: Array<{
        id: string;
        sourceId: string;
        targetId: string;
        label: string;
        state: EntityState;
        directed: boolean;
    }> = [];
    for (const a of vertices) {
        for (const b of adjacency.get(a) ?? []) {
            const key = [a, b].sort().join("|");
            if (edgeSeen.has(key)) continue;
            edgeSeen.add(key);
            edges.push({
                id: `edge-${key.replace("|", "-")}`,
                sourceId: `node-${a}`,
                targetId: `node-${b}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    }

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    if (vertices.length === 0) {
        yield snap("Empty graph - no simple path exists.", 0);
        return;
    }

    if (vertices.length > MAX_VERTICES) {
        yield snap(
            `Input has ${vertices.length} vertices; the subset DP is capped at ${MAX_VERTICES}, so the search is undecided.`,
            0,
            { capped: true, vertices: vertices.length },
        );
        return;
    }

    yield snap(
        `Look for a simple path with ${k} edge(s) using ${colors} colors over ${vertices.length} vertices.`,
        0,
        { k, colors, vertices: vertices.length },
    );
    step += 1;

    const random = rng(seed);
    const fullMask = (1 << colors) - 1;
    let bestPath: string[] = [];
    let attempts = 0;

    for (let attempt = 0; attempt < iterations && bestPath.length < k + 1; attempt += 1) {
        attempts += 1;
        const color = new Map<string, number>();
        for (const v of vertices) {
            color.set(v, Math.floor(random() * colors));
        }
        for (const node of nodes) {
            const c = color.get(String(node.value)) ?? 0;
            node.state = PALETTE[c % PALETTE.length] as EntityState;
            node.metadata.color = c;
        }
        yield snap(
            `Attempt ${attempt + 1}: ${vertices.map((v) => `${v}:${color.get(v)}`).join(", ")}.`,
            1,
            { attempt: attempt + 1 },
        );
        step += 1;

        // reachable[mask] = end vertices of a colorful path using exactly mask.
        const reachable = new Map<number, Set<string>>();
        const parent = new Map<string, { prev: string; prevMask: number } | null>();
        for (const v of vertices) {
            const mask = 1 << (color.get(v) as number);
            if (!reachable.has(mask)) reachable.set(mask, new Set());
            reachable.get(mask)?.add(v);
            parent.set(`${v}|${mask}`, null);
        }

        let foundEnd: string | null = null;
        for (let layer = 1; layer <= k; layer += 1) {
            const entries = [...reachable.entries()];
            for (const [mask, ends] of entries) {
                if (popcount(mask) !== layer) continue;
                for (const u of [...ends]) {
                    for (const w of adjacency.get(u) ?? []) {
                        const bit = 1 << (color.get(w) as number);
                        if ((mask & bit) !== 0) continue;
                        const nextMask = mask | bit;
                        if (!reachable.has(nextMask)) reachable.set(nextMask, new Set());
                        const bucket = reachable.get(nextMask) as Set<string>;
                        if (!bucket.has(w)) {
                            bucket.add(w);
                            parent.set(`${w}|${nextMask}`, { prev: u, prevMask: mask });
                        }
                    }
                }
            }
            const ends = reachable.get(fullMask);
            const reached = ends && ends.size > 0 ? [...ends][0] : null;
            yield snap(
                `Layer ${layer}: ${[...reachable.values()].reduce((acc, s) => acc + s.size, 0)} path state(s); ${reached ? "full color set" : "no full color set yet"}.`,
                2,
                { layer, attempt: attempt + 1 },
            );
            step += 1;
            if (reached) {
                foundEnd = reached;
                break;
            }
        }

        if (foundEnd) {
            yield snap(
                `Full color set reached at ${foundEnd}; the predecessor chain is complete.`,
                3,
                { end: foundEnd },
            );
            step += 1;
            const path: string[] = [];
            let cur: string | null = foundEnd;
            let mask = fullMask;
            while (cur) {
                path.push(cur);
                const p = parent.get(`${cur}|${mask}`);
                if (!p) break;
                cur = p.prev;
                mask = p.prevMask;
            }
            path.reverse();
            bestPath = path;
            for (let i = 0; i + 1 < path.length; i += 1) {
                const key = [path[i], path[i + 1]].sort().join("|");
                const edge = edges.find((e) => e.id === `edge-${key.replace("|", "-")}`);
                if (edge) edge.state = "path";
            }
            const node = byId.get(`node-${foundEnd}`);
            if (node) node.state = "sorted";
            yield snap(`Rebuilt colorful simple path: ${path.join(" -> ")}.`, 4, {
                path: path.join(","),
                length: path.length - 1,
            });
            step += 1;
        } else {
            yield snap(`No colorful path with ${k} edge(s) in this coloring; retry.`, 5, {
                attempt: attempt + 1,
            });
            step += 1;
        }
    }

    yield snap(`Stopped after ${attempts} coloring(s).`, 6, { attempts });
    step += 1;

    yield snap(
        bestPath.length > 0
            ? `Best simple path: ${bestPath.join(" -> ")} (${bestPath.length - 1} edge(s)).`
            : `No simple path with ${k} edge(s) was found in ${attempts} attempt(s).`,
        7,
        {
            path: bestPath.join(","),
            pathLength: Math.max(0, bestPath.length - 1),
            found: bestPath.length > 0,
            attempts,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Randomly paint the vertices with k + 1 colors. If the path you want happens to get all different colors, a small subset DP can find it, because a path with distinct colors cannot repeat a vertex. Retry with new colorings until one succeeds.",
        invariants: [
            "Every DP state stores a colorful, hence simple, path.",
            "A state with mask M ends at a vertex whose color is in M.",
            "Extending only by a new color preserves simplicity.",
        ],
        correctness:
            "A colorful path has pairwise distinct colors, so its vertices are pairwise distinct and it is simple. The DP enumerates every colorful path by its color set and endpoint, adding one new color at a time, so it finds a path using all k + 1 colors exactly when one exists for that coloring. Repeating colorings turns a rare event into a likely one, and any reported path can be checked directly against the graph.",
        complexityRationale:
            "For one coloring there are 2^(k+1) color sets and at most V endpoints, and each state scans its neighbors, giving O(2^k * (V + E)). With a fixed number of attempts the total multiplies by the attempt count, and the DP table plus predecessor entries use O(2^k * V) space.",
        uses: [
            "Detecting simple paths and cycles of bounded length",
            "Motif discovery where repeated vertices are forbidden",
            "A building block for randomized parameterized algorithms",
        ],
        references: [
            "Alon, Yuster and Zwick, Color-Coding, 1995",
            "Cygan et al., Parameterized Algorithms, chapter on color coding",
        ],
        workedExample:
            "On a square A-B-C-D-A with k = 3, coloring A and C one color and B and D another can never give a colorful 4-vertex path, but a coloring that assigns four distinct colors does. The DP then extends the one-vertex states through three layers and reports A-B-C-D.",
    },
    id: "color-coding-simple-path",
    name: "Color-Coding Simple Path",
    category: "graph",
    complexity: { time: "O(attempts * 2^k * k * (V + E))", space: "O(2^k * V)" },
    defaultInput: {
        graph: {
            A: ["B", "C"],
            B: ["A", "D", "E"],
            C: ["A", "D"],
            D: ["B", "C", "E"],
            E: ["B", "D"],
        },
        k: 3,
        seed: 7,
        iterations: 12,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "repeat a random coloring of the vertices with k plus one colors",
        "seed the DP with one-color paths at each vertex",
        "extend each colorful path by a neighbor with a new color",
        "record the predecessor whenever a longer colorful path appears",
        "if the full color set is reached, rebuild the path from predecessors",
        "otherwise retry with a fresh coloring",
        "stop after a fixed number of tries or on success",
        "report the longest simple path found",
    ],
};

export default module;
