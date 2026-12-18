/**
 * hull-number.ts - Hull Number in P3-Convexity
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In P3-convexity a set grows by adding every vertex that sits in the middle
 * of a path of length two whose two endpoints are already in the set. The
 * closure of S under this rule is its hull, and S is a hull set when the hull
 * is the whole vertex set. The hull number h(G) is the size of the smallest
 * hull set.
 *
 * The module tries candidate sets by increasing size. For each candidate it
 * iterates the closure rule until the hull stops growing, then keeps the first
 * size that reaches every vertex. Because the vertex set itself is always a
 * hull set, the search always terminates with an answer.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V * V * (V + E)) - every candidate is closed independently
 *   Space: O(V + E) for the graph plus O(V) for the hull
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The candidate seed vertices are PINK (highlight).
 *   - Vertices added during closure are ORANGE (visited).
 *   - A seed whose hull covers everything turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every hull set has at least 2 vertices unless the graph has one vertex.
 *   - A connected graph with at least two vertices always has hull number 2
 *     or more; the exact value depends on the graph.
 *   - The closure operation is monotone: growing the seed can only grow the hull.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

const MAX_VERTICES = 16;

const DEFAULT_GRAPH: Adjacency = {
    A: ["B"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D"],
};

function undirectedPairs(adjacency: Adjacency, vertices: string[]): Array<[string, string]> {
    const order = new Map(vertices.map((v, i) => [v, i]));
    const seen = new Set<string>();
    const pairs: Array<[string, string]> = [];
    for (const [from, targets] of Object.entries(adjacency)) {
        for (const to of targets) {
            if (from === to || !order.has(from) || !order.has(to)) continue;
            const a = order.get(from) as number;
            const b = order.get(to) as number;
            const key = a < b ? `${a}|${b}` : `${b}|${a}`;
            if (seen.has(key)) continue;
            seen.add(key);
            pairs.push(a < b ? [from, to] : [to, from]);
        }
    }
    return pairs;
}

function popcount(value: number): number {
    let count = 0;
    let x = value;
    while (x > 0) {
        count += x & 1;
        x >>= 1;
    }
    return count;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adjacency } | null) ?? {};
    const adjacency: Adjacency = task.graph ?? DEFAULT_GRAPH;
    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const labels = vertices.length > 0 ? vertices : ["A"];
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const nodes: VisualEntity[] = makeGraphNodes(labels);
    const pairs = undirectedPairs(adjacency, labels);
    const neighborSets: Array<Set<number>> = Array.from({ length: n }, () => new Set<number>());
    for (const [a, b] of pairs) {
        const i = index.get(a) as number;
        const j = index.get(b) as number;
        neighborSets[i]?.add(j);
        neighborSets[j]?.add(i);
    }
    const edges: VisualEdge[] = pairs.map(([a, b]) => ({
        id: `edge-${a}-${b}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const states: EntityState[] = labels.map(() => "idle");
    let step = 0;
    let hullNumber = 0;

    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node, i) => ({ ...node, state: states[i] ?? "idle" })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: { vertices: n, hullNumber, ...meta },
    });

    if (vertices.length === 0) {
        yield snap("Empty graph: the hull number is 0.", 4, { hullNumber: 0, done: true });
        return;
    }
    if (n > MAX_VERTICES) {
        yield snap(
            `Input has ${n} vertices; the exhaustive seed search is capped at ${MAX_VERTICES}.`,
            0,
            { hullNumber: "undecided", capped: true },
        );
        return;
    }

    for (let size = 1; size <= n && hullNumber === 0; size += 1) {
        for (let mask = 0; mask < 1 << n; mask += 1) {
            if (popcount(mask) !== size) continue;
            const seed: number[] = [];
            for (let v = 0; v < n; v += 1) if ((mask >> v) & 1) seed.push(v);
            const name = seed.map((v) => labels[v]).join(", ");
            const hull = new Set<number>(seed);
            for (let v = 0; v < n; v += 1) {
                states[v] = hull.has(v) ? "highlight" : "idle";
            }
            yield snap(`Try the seed {${name}} of size ${size}.`, 0, {
                subset: name,
                size,
                hullSize: hull.size,
                rounds: 0,
            });

            let round = 0;
            let changed = true;
            while (changed) {
                round += 1;
                yield snap(`Round ${round}: hull has ${hull.size} of ${n} vertices.`, 1, {
                    subset: name,
                    size,
                    hullSize: hull.size,
                    rounds: round,
                });
                yield snap("Scan every vertex outside the hull for two hull neighbors.", 2, {
                    subset: name,
                    size,
                    hullSize: hull.size,
                    rounds: round,
                });

                const added: number[] = [];
                for (let v = 0; v < n; v += 1) {
                    if (hull.has(v)) continue;
                    let count = 0;
                    for (const u of neighborSets[v] ?? []) if (hull.has(u)) count += 1;
                    if (count >= 2) added.push(v);
                }
                if (added.length > 0) {
                    for (const v of added) {
                        hull.add(v);
                        states[v] = "visited";
                    }
                    yield snap(
                        `Add {${added.map((v) => labels[v]).join(", ")}} as middles of new P3 paths.`,
                        2,
                        {
                            subset: name,
                            size,
                            hullSize: hull.size,
                            rounds: round,
                            added: added.length,
                        },
                    );
                }
                changed = added.length > 0;
                yield snap(
                    changed
                        ? `Round ${round} grew the hull to ${hull.size}.`
                        : `Round ${round} added nothing; the hull is closed.`,
                    3,
                    { subset: name, size, hullSize: hull.size, rounds: round },
                );
            }

            const full = hull.size === n;
            if (full) {
                hullNumber = size;
                for (let v = 0; v < n; v += 1) states[v] = "sorted";
            }
            yield snap(
                full
                    ? `{${name}} is a hull set, so the hull number is at most ${size}.`
                    : `The hull of {${name}} misses ${n - hull.size} vertex(s); this seed is not a hull set.`,
                3,
                { subset: name, size, hullSize: hull.size, rounds: round, hullSet: full },
            );
            if (full) break;
        }
    }

    if (hullNumber === 0) hullNumber = n;
    yield snap(`Smallest hull set has size ${hullNumber}; the hull number is ${hullNumber}.`, 4, {
        hullNumber,
        done: true,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of a P3 as a length-two bridge u - v - w. If both endpoints are already chosen, the middle v is forced into the hull. Repeat that rule and the chosen set spreads outward. The hull number asks how few starting vertices are needed to spread across the whole graph.",
        invariants: [
            "The hull always contains the seed set.",
            "Every added vertex has at least two neighbors already in the hull.",
            "The hull only grows, so the closure loop is monotone and finite.",
        ],
        correctness:
            "The closure loop applies the P3 rule until no vertex can be added, which is exactly the definition of the hull. A candidate is accepted only when its hull is the full vertex set, so it is a hull set. Trying candidates in increasing size means the first accepted size is the minimum. Since the full vertex set is always a hull set, the loop always finds an answer, and the fallback n matches that case.",
        complexityRationale:
            "There are 2^V subsets. Closing one subset runs at most V rounds, and each round scans V vertices and their neighbors, costing O(V + E) per round. The total is O(2^V * V * (V + E)) time and O(V + E) space for the graph plus O(V) for the hull set.",
        uses: [
            "Containment and spreading models in social and communication networks",
            "Structural graph theory of convexity parameters",
            "Comparing graph convexities such as geodesic, monophonic, and P3",
        ],
        references: [
            "Bresar, Klavzar, and Skrekovski, On the Hull Number of a Graph, 2010",
            "Dourado, Gimbel, Kratochvíl, Protti, and Szwarcfiter, On the Hull Number of Triangle-Free Graphs, 2010",
        ],
        workedExample:
            "On a path, a leaf has only one neighbor, so the P3 rule can never add it and every hull set must contain all leaves. For A-B-C-D the leaves A and D alone add nothing, but the seed {A, C, D} adds B (neighbors A and C) and covers the path, so the hull number is 3. For a star with four leaves, the center needs only two seeded leaves, but each remaining leaf has just the center as a neighbor and must be seeded too, so all four leaves are required.",
    },
    id: "hull-number",
    name: "Hull Number (P3-Convexity)",
    category: "graph",
    complexity: { time: "O(2^V * V * (V + E))", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "for every seed S in increasing size: hull <- S",
        "repeat the closure until the hull is stable",
        "  scan every vertex outside the hull; add v if it has two hull neighbors",
        "until no vertex was added: S is a hull set when the hull covers every vertex",
        "report the smallest hull-set size as the hull number",
    ],
};

export default module;
