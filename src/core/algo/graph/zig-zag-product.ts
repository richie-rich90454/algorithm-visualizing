/**
 * zig-zag-product.ts - Zig-Zag Product of Graphs
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The zig-zag product combines a D-regular graph G on N vertices with a
 * d-regular graph H on D vertices. Its vertices are pairs (v, a): a vertex of
 * G together with a "cloud" vertex a of H. Each product edge is a three-step
 * walk described by a rotation map:
 *
 *   zig: (a, i) -> (a', i') in H
 *   zag: (v, a') -> (w, b') in G
 *   zig: (b', j) -> (b, j') in H
 *
 * The pair (i, j) ranges over d * d choices, so the product is d^2-regular.
 * Rotation maps record both endpoints' local edge labels, which is exactly
 * what the three steps need to stay consistent.
 *
 * The construction is the engine behind the first combinatorial proof that
 * undirected connectivity is solvable in logarithmic space: if G and H are
 * good expanders, the product stays a good expander while its size multiplies
 * and its degree shrinks from D to d^2.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N * D * d^2) to enumerate every product edge
 *   Space: O(N * D * d^2) for the product graph
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The product vertex being expanded is YELLOW (comparing).
 *   - The endpoint of the three-step walk is PURPLE (highlight).
 *   - The product edge just added is BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Vertex count is |V(G)| * |V(H)| = N * D.
 *   - Degree is d^2, independent of D.
 *   - The product of expanders is an expander with a comparable gap.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface ZigZagInput {
    g?: Record<string, string[]>;
    h?: Record<string, string[]>;
}

interface RotationStep {
    to: number;
    label: number;
}

const DEFAULT_G: Record<string, string[]> = {
    A: ["B", "C", "D"],
    B: ["A", "C", "D"],
    C: ["A", "B", "D"],
    D: ["A", "B", "C"],
};

const DEFAULT_H: Record<string, string[]> = {
    "0": ["1", "2"],
    "1": ["0", "2"],
    "2": ["0", "1"],
};

const degrees = (adj: Record<string, string[]>): number[] =>
    Object.keys(adj).map(
        (vertex) => new Set((adj[vertex] ?? []).filter((next) => next !== vertex)).size,
    );

const isRegular = (adj: Record<string, string[]>): boolean => {
    const list = degrees(adj);
    return list.length > 0 && list.every((value) => value === list[0] && value > 0);
};

/**
 * Build a rotation map: rot[v][i] is the neighbor reached from v along the
 * edge with local label i, plus that edge's label at the neighbor.
 */
function buildRotation(adj: Record<string, string[]>): { labels: string[]; rot: RotationStep[][] } {
    const labels = Object.keys(adj).sort();
    const index = new Map(labels.map((label, i) => [label, i]));
    const neighbors = labels.map((label) =>
        [...new Set(adj[label] ?? [])].filter((next) => index.has(next) && next !== label),
    );
    const localLabel = new Map<string, Map<string, number>>();
    labels.forEach((label, i) => {
        const map = new Map<string, number>();
        [...neighbors[i]!].sort().forEach((next, j) => map.set(next, j));
        localLabel.set(label, map);
    });
    const rot: RotationStep[][] = labels.map((label, i) => {
        const steps: RotationStep[] = [];
        const ordered = [...neighbors[i]!].sort();
        ordered.forEach((next, j) => {
            steps[j] = { to: index.get(next) ?? 0, label: localLabel.get(next)?.get(label) ?? 0 };
        });
        return steps;
    });
    return { labels, rot };
}

const pairKey = (a: string, b: string): string => (a < b ? `${a}--${b}` : `${b}--${a}`);

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ZigZagInput | null) ?? {};
    const rawG = task.g ?? DEFAULT_G;
    const rawH = task.h ?? DEFAULT_H;

    const gData = buildRotation(rawG);
    const hData = buildRotation(rawH);
    const gDegree = gData.labels.length > 0 ? new Set(rawG[gData.labels[0]!] ?? []).size : 0;
    const hDegree = hData.labels.length > 0 ? new Set(rawH[hData.labels[0]!] ?? []).size : 0;
    const valid =
        isRegular(rawG) && isRegular(rawH) && gDegree === hData.labels.length && hDegree > 0;

    const G = valid ? gData : buildRotation(DEFAULT_G);
    const H = valid ? hData : buildRotation(DEFAULT_H);
    const dFinal = valid ? hDegree : 2;
    const DFinal = valid ? gDegree : 3;
    const cloud = H.labels.slice(0, DFinal);

    const productLabels: string[] = [];
    for (const v of G.labels) {
        for (const a of cloud) {
            productLabels.push(`${v}-${a}`);
        }
    }
    const productSet = new Set(productLabels);
    const edgeSet = new Set<string>();

    let stepNumber = 0;

    const buildNodes = (hot: string | null, target: string | null): VisualFrame["entities"] => {
        const touched = new Set<string>();
        for (const pair of edgeSet) {
            const [a, b] = pair.split("--") as [string, string];
            touched.add(a);
            touched.add(b);
        }
        return makeGraphNodes(productLabels).map((node) => {
            const label = String(node.metadata["label"]);
            let state: EntityState = touched.has(label) ? "visited" : "unvisited";
            if (label === hot) {
                state = "comparing";
            } else if (label === target) {
                state = "highlight";
            }
            return { ...node, state };
        });
    };

    const buildEdges = (active: string | null): VisualFrame["edges"] =>
        [...edgeSet].sort().map((pair) => {
            const [a, b] = pair.split("--") as [string, string];
            return {
                id: `edge-${pair}`,
                sourceId: `node-${a}`,
                targetId: `node-${b}`,
                label: "",
                state: (pair === active ? "active" : "idle") as EntityState,
                directed: false,
            };
        });

    const meta = (extra: Record<string, number | string | boolean> = {}) => {
        const degreeCounts = new Map<string, number>();
        for (const pair of edgeSet) {
            const [a, b] = pair.split("--") as [string, string];
            degreeCounts.set(a, (degreeCounts.get(a) ?? 0) + 1);
            degreeCounts.set(b, (degreeCounts.get(b) ?? 0) + 1);
        }
        const values = [...degreeCounts.values()];
        return {
            D: DFinal,
            d: dFinal,
            gVertices: G.labels.length,
            hVertices: cloud.length,
            productVertices: productLabels.length,
            productEdges: edgeSet.size,
            expectedDegree: dFinal * dFinal,
            maxDegree: values.length > 0 ? Math.max(...values) : 0,
            ...extra,
        };
    };

    const snap = (
        description: string,
        line: number,
        hot: string | null = null,
        target: string | null = null,
        active: string | null = null,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: stepNumber++,
        entities: buildNodes(hot, target),
        edges: buildEdges(active),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: meta(extra),
    });

    yield snap(
        `Label the ${DFinal} edges at every vertex of G and the ${dFinal} edges at every vertex of H.`,
        0,
        null,
        null,
        null,
        { gLabels: G.labels.join(","), hLabels: cloud.join(",") },
    );
    yield snap(`Create ${productLabels.length} product vertices (v, a), one per pair.`, 1);

    for (let vi = 0; vi < G.labels.length; vi += 1) {
        const v = G.labels[vi]!;
        for (let ai = 0; ai < cloud.length; ai += 1) {
            const a = cloud[ai]!;
            const source = `${v}-${a}`;
            for (let i = 0; i < dFinal; i += 1) {
                for (let j = 0; j < dFinal; j += 1) {
                    yield snap(`Expand ${source} with the label pair (${i}, ${j}).`, 2, source);

                    const h1 = H.rot[ai]?.[i] ?? { to: ai, label: i };
                    yield snap(
                        `Zig in H: (${a}, ${i}) leads to (${cloud[h1.to]}, ${h1.label}).`,
                        3,
                        source,
                    );

                    const gStep = G.rot[vi]?.[h1.to] ?? { to: vi, label: 0 };
                    yield snap(
                        `Zag in G: (${v}, ${h1.to}) leads to (${G.labels[gStep.to]}, ${gStep.label}).`,
                        4,
                        source,
                    );

                    const h2 = H.rot[gStep.label]?.[j] ?? { to: gStep.label, label: j };
                    yield snap(
                        `Zig in H: (${cloud[gStep.label] ?? gStep.label}, ${j}) leads to (${cloud[h2.to]}, ${h2.label}).`,
                        5,
                        source,
                    );

                    const target = `${G.labels[gStep.to]}-${cloud[h2.to]}`;
                    if (source === target) {
                        yield snap(`The walk returns to ${source}; skip the self-loop.`, 5, source);
                        continue;
                    }
                    if (!productSet.has(source) || !productSet.has(target)) {
                        continue;
                    }
                    const key = pairKey(source, target);
                    const already = edgeSet.has(key);
                    edgeSet.add(key);
                    yield snap(
                        already
                            ? `Product edge ${key} is already present; skip the duplicate.`
                            : `Add product edge ${key}.`,
                        5,
                        source,
                        target,
                        key,
                    );
                }
            }
        }
    }

    yield snap(
        `Done: the zig-zag product has ${productLabels.length} vertices and is ${dFinal * dFinal}-regular.`,
        6,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of a product vertex as standing at position v in G and cloud position a in H. One zig-zag step walks inside the cloud, uses the label it just found to take a matching edge in G, then walks inside the destination cloud. The cloud walks keep the pair synchronized while the G walk changes the coarse position. If both graphs mix quickly, so does the product, even though it is built from very few edges per vertex.",
        invariants: [
            "Every product vertex has exactly d^2 incident edges, one per pair of H labels.",
            "The vertex set is V(G) times V(H).",
            "The product of connected graphs is connected.",
        ],
        correctness:
            "The rotation map of H returns both the neighbor and the label at that neighbor, so the G step can use the same edge label the walk arrived with. For fixed (v, a) and fixed (i, j), the three steps are uniquely determined, and distinct pairs (i, j) give distinct edges because the rotation map at each vertex is a permutation of its incident labels. Enumerating all pairs therefore lists every incident edge exactly once, and deduplicating the undirected pairs gives the d^2-regular product.",
        complexityRationale:
            "There are N * D product vertices and d^2 label pairs at each, so exactly N * D * d^2 walks are enumerated in constant time each. The product has N * D * d^2 / 2 edges, which is also the space bound.",
        uses: [
            "Constructing explicit expander families in theoretical computer science",
            "The combinatorial proof that undirected connectivity is in log-space",
            "Derandomization and PCP constructions",
            "Building sparse test networks with a guaranteed spectral gap",
        ],
        references: [
            "O. Reingold, S. Vadhan, and A. Wigderson, Entropy waves, the zig-zag graph product, and new constant-degree expanders, Annals of Mathematics 155 (2002)",
            "O. Reingold, Undirected connectivity in log-space, Journal of the ACM 55 (2008)",
            "S. Hoory, N. Linial, and A. Wigderson, Expander graphs and their applications, Bulletin of the AMS 43 (2006)",
        ],
        workedExample:
            "Take G = K4 with D = 3 and H = triangle with d = 2. The product has 12 vertices and degree 4. At (A, 0), label pair (0, 0) might zig 0 to 1 in H, zag A to B in G, and zig 0 to 2 in H, reaching (B, 2). The pair (1, 1) reaches a different vertex, and all four pairs give the four incident edges of (A, 0).",
    },
    id: "zig-zag-product",
    name: "Zig-Zag Product",
    category: "graph",
    complexity: { time: "O(N * D * d^2)", space: "O(N * D * d^2)" },
    defaultInput: { g: DEFAULT_G, h: DEFAULT_H },
    visualType: "graph",
    run,
    pseudocode: [
        "label the edges at every vertex of G and H",
        "create a product vertex (v, a) for each v and cloud index a",
        "for each product vertex and each pair (i, j)",
        "zig in H: follow label i to get (a', i')",
        "zag in G: follow label a' to get (w, b')",
        "zig in H: follow label j from b' to get (b, j') and add the product edge from (v, a) to (w, b)",
        "done: the product is d²-regular",
    ],
};

export default module;
