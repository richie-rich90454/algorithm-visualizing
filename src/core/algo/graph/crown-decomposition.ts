/**
 * crown-decomposition.ts – Crown Decomposition for Vertex Cover
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A crown is a triple (C, H, R) that partitions the vertices of a graph such
 * that C is independent, H is exactly the neighborhood of C, there is no edge
 * between C and R, and H can be matched into C. Crowns are the engine behind
 * the classic kernelization of Vertex Cover: if (C, H, R) is a crown, then the
 * minimum vertex cover satisfies tau(G) = |H| + tau(G[R]), so C and H can be
 * deleted without changing the answer once |H| is charged.
 *
 * This module repeats a maximum-matching construction. It finds a maximal
 * matching of the current graph, takes the unmatched vertices as an
 * independent set C0, matches their neighborhood H0, and then grows a set C1
 * from unmatched C0 vertices along alternating paths. When C1 is nonempty,
 * (C1, N(C1)) is a crown and is removed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^2 * E) – one matching per round and at most V rounds
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices of the crown C are YELLOW (comparing).
 *   - Their matched neighborhood H is BLUE (active).
 *   - Vertices already removed from the graph are GREEN (sorted).
 *   - Edges inside the current crown are highlighted.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Unmatched vertices of a maximal matching are independent.
 *   - Every crown removes at least one vertex when H is nonempty.
 *   - A graph with a perfect matching can still have crowns elsewhere.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

const DEFAULT_GRAPH: Adjacency = {
    A: ["B", "C", "D", "E", "F"],
    B: ["A", "C"],
    C: ["A", "B"],
    D: ["A"],
    E: ["A"],
    F: ["A"],
};

const MAX_VERTICES = 16;
const MAX_FRAMES = 700;

function normalize(input: unknown): Adjacency {
    const task = (input as { graph?: Adjacency } | null) ?? {};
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
    const adjacency: Adjacency = {};
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    return adjacency;
}

function edgeKey(a: string, b: string): string {
    return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);
    const nodes = makeGraphNodes(labels);
    const baseEdges = makeGraphEdges(adjacency);
    const remaining = new Set(labels);
    let removedH = 0;
    let iteration = 0;
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        stateOf: Map<string, EntityState>,
        activeEdges: Set<string>,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({
            ...node,
            metadata: { ...node.metadata },
            state: stateOf.get(node.label) ?? (remaining.has(node.label) ? "unvisited" : "sorted"),
        })),
        edges: baseEdges.map((edge) => {
            const a = String(edge.sourceId).replace("node-", "");
            const b = String(edge.targetId).replace("node-", "");
            let state: EntityState = "idle";
            if (activeEdges.has(edgeKey(a, b))) state = "active";
            else if (!remaining.has(a) || !remaining.has(b)) state = "unvisited";
            return { ...edge, state };
        }),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    const neighborsIn = (v: string): string[] =>
        (adjacency[v] ?? []).filter((w) => remaining.has(w));

    const stateMap = (): Map<string, EntityState> =>
        new Map(labels.map((label) => [label, remaining.has(label) ? "unvisited" : "sorted"]));

    if (labels.length > MAX_VERTICES) {
        yield snap(
            `Input has ${labels.length} vertices; the exact kernelization is capped at ${MAX_VERTICES}.`,
            0,
            stateMap(),
            new Set(),
        );
        return;
    }

    yield snap(
        "Start with G: repeatedly pull out crowns to shrink the Vertex Cover instance.",
        0,
        stateMap(),
        new Set(),
        { vertices: labels.length, kernelSize: labels.length, removedH: 0 },
    );

    while (remaining.size > 0 && step < MAX_FRAMES) {
        iteration += 1;
        const current = [...remaining].sort();

        // Line 1: maximal matching of the current graph.
        const matched = new Set<string>();
        const matching: Array<[string, string]> = [];
        for (const u of current) {
            if (matched.has(u)) continue;
            for (const v of neighborsIn(u)) {
                if (u < v && !matched.has(v)) {
                    matching.push([u, v]);
                    matched.add(u);
                    matched.add(v);
                    break;
                }
            }
        }
        const matchingEdges = new Set(matching.map(([u, v]) => edgeKey(u, v)));
        let states = stateMap();
        for (const v of matched) states.set(v, "visited");
        yield snap(
            `Maximal matching has ${matching.length} edge(s); ${remaining.size - matched.size} vertices stay unmatched.`,
            1,
            states,
            matchingEdges,
            { iteration, matching: matching.map(([u, v]) => `${u}-${v}`) },
        );

        // Line 2: unmatched vertices and their neighborhood.
        const unmatched = current.filter((v) => !matched.has(v));
        const h0 = new Set<string>();
        for (const v of unmatched) for (const w of neighborsIn(v)) h0.add(w);
        const h0Sorted = [...h0].sort();
        states = stateMap();
        for (const v of unmatched) states.set(v, "comparing");
        for (const v of h0Sorted) states.set(v, "active");
        yield snap(
            `Unmatched set C0 = [${unmatched.join(", ")}] is independent; its neighborhood H0 = [${h0Sorted.join(", ")}].`,
            2,
            states,
            matchingEdges,
            { iteration, c0: unmatched, h0: h0Sorted },
        );

        // Line 3: bipartite graph between C0 and H0.
        yield snap(
            `Build the bipartite graph on C0 and H0 using the edges of G.`,
            3,
            states,
            matchingEdges,
            { iteration, left: unmatched.length, right: h0Sorted.length },
        );

        // Line 4: maximum matching of the bipartite graph.
        const matchRight = new Map<string, string>();
        const tryAssign = (u: string, seen: Set<string>): boolean => {
            for (const v of neighborsIn(u)) {
                if (!h0.has(v) || seen.has(v)) continue;
                seen.add(v);
                const previous = matchRight.get(v);
                if (previous === undefined || tryAssign(previous, seen)) {
                    matchRight.set(v, u);
                    return true;
                }
            }
            return false;
        };
        for (const u of unmatched) tryAssign(u, new Set());
        const matchLeft = new Map<string, string>();
        for (const [v, u] of matchRight) matchLeft.set(u, v);
        const bipartiteEdges = new Set([...matchRight].map(([v, u]) => edgeKey(u, v)));
        states = stateMap();
        for (const [u, v] of matchLeft) {
            states.set(u, "visited");
            states.set(v, "active");
        }
        yield snap(
            `Maximum bipartite matching M' saturates ${matchRight.size} vertex/vertices of H0.`,
            4,
            states,
            bipartiteEdges,
            { iteration, matchedPairs: matchRight.size },
        );

        // Line 5: alternating reachability from unmatched C0 vertices.
        const reachLeft = new Set<string>();
        const reachRight = new Set<string>();
        const queue: Array<[string, string]> = [];
        for (const u of unmatched) {
            if (!matchLeft.has(u)) {
                reachLeft.add(u);
                queue.push(["L", u]);
            }
        }
        while (queue.length > 0) {
            const [side, v] = queue.shift() as [string, string];
            if (side === "L") {
                for (const w of neighborsIn(v)) {
                    if (!h0.has(w) || reachRight.has(w)) continue;
                    reachRight.add(w);
                    queue.push(["R", w]);
                }
            } else {
                const u = matchRight.get(v);
                if (u !== undefined && !reachLeft.has(u)) {
                    reachLeft.add(u);
                    queue.push(["L", u]);
                }
            }
        }
        const c1 = [...reachLeft].sort();
        const h1 = [...reachRight].sort();
        states = stateMap();
        for (const v of c1) states.set(v, "comparing");
        for (const v of h1) states.set(v, "active");
        yield snap(
            `Alternating paths reach C' = [${c1.join(", ")}] with neighbors [${h1.join(", ")}].`,
            5,
            states,
            bipartiteEdges,
            { iteration, c1, h1 },
        );

        if (c1.length === 0) {
            yield snap(
                "No alternating path reaches a new vertex, so no crown remains; stop reducing.",
                6,
                stateMap(),
                new Set(),
                { iteration, kernelSize: remaining.size, removedH },
            );
            break;
        }

        // Line 7: the crown.
        const crownEdges = new Set([...h1].map((h) => edgeKey(matchRight.get(h) as string, h)));
        states = stateMap();
        for (const v of c1) states.set(v, "comparing");
        for (const v of h1) states.set(v, "active");
        yield snap(
            `Crown found: C = [${c1.join(", ")}], H = [${h1.join(", ")}], and H is matched into C.`,
            7,
            states,
            crownEdges,
            { iteration, crownC: c1, crownH: h1 },
        );

        // Line 8: remove the crown and repeat.
        for (const v of c1) remaining.delete(v);
        for (const v of h1) remaining.delete(v);
        removedH += h1.length;
        yield snap(
            `Remove C and H (${c1.length + h1.length} vertices); charge |H| = ${h1.length} to the cover.`,
            8,
            stateMap(),
            new Set(),
            { iteration, removedH, kernelSize: remaining.size },
        );
    }

    const kernel = [...remaining].sort();
    yield snap(
        `Done: the kernel has ${kernel.length} vertices [${kernel.join(", ")}] and ${removedH} charged cover vertices.`,
        9,
        stateMap(),
        new Set(),
        { kernel, kernelSize: kernel.length, removedH, iterations: iteration },
    );
}

const module: AlgorithmModule = {
    id: "crown-decomposition",
    name: "Crown Decomposition",
    category: "graph",
    complexity: { time: "O(V^2 · E)", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "start with the current graph G",
        "find a maximal matching M of G",
        "let C0 be the unmatched vertices and H0 their neighbors",
        "build the bipartite graph between C0 and H0",
        "compute a maximum matching M' of that bipartite graph",
        "grow C' from unmatched C0 vertices by alternating paths",
        "if C' is empty, stop reducing",
        "the crown is (C', N(C')); remove it from G",
        "repeat the search on the smaller graph",
        "done: the remaining vertices form the kernel",
    ],
    education: {
        intuition:
            "A crown separates a set of independent vertices from the rest of the graph through a neighborhood that is no larger than the set itself. Because that neighborhood can be matched into the independent set, any vertex cover must either pay for the whole neighborhood or pay at least as much inside the independent set, so the neighborhood can be charged and the crown deleted. Unmatched vertices of a maximal matching are independent, and alternating paths from them expose exactly such a structure.",
        invariants: [
            "C0 is independent because a maximal matching leaves no edge between two unmatched vertices.",
            "The set C' stays independent and its neighborhood is exactly the reached set H'.",
            "Every matched vertex of H' is paired with a distinct vertex of C'.",
            "The quantity |H removed so far| + tau(kernel) equals tau of the original graph.",
        ],
        correctness:
            "Let (C, H) be the crown produced by the alternating search, with H matched into C. Since C is independent and has no edge to R = V - C - H, any vertex cover must cover every edge between H and R. If it contains a vertex of C instead of its matched partner in H, swapping that vertex for the partner covers at least as many edges, so some minimum cover contains all of H. Removing H and C therefore leaves a graph whose cover needs exactly tau(G) - |H| vertices. The alternating search returns a nonempty C only when a matching saturates N(C), so every returned crown is valid, and repeating the reduction preserves tau until no crown is found.",
        complexityRationale:
            "Each round runs a greedy maximal matching in O(E), builds the bipartite graph in O(E), and runs Kuhn's augmenting-path matching in O(V E). Alternating reachability is O(V + E). At most V rounds remove at least one vertex each, giving O(V^2 E) time. The adjacency, matching maps, and reachability sets each use O(V + E) space.",
        uses: [
            "Kernelization for the Vertex Cover parameterized problem",
            "Preprocessing large sparse graphs before exact covering",
            "Explaining the structure behind 2k vertex-cover kernels",
        ],
        references: [
            "Chor, Fellows, and Juedes, Linear kernels for vertex cover (2004)",
            "Abu-Khzam, Collins, Fellows, Langston, Suters, and Symons, Kernelization algorithms for the Vertex Cover problem (2004)",
            "Cygan et al., Parameterized Algorithms, Chapter 2 (kernelization)",
        ],
        workedExample:
            "Take a triangle A, B, C with three leaves D, E, F attached to A. A maximal matching is A-D plus B-C. The unmatched leaves E and F have neighborhood {A}, and the bipartite matching pairs A with E. Alternating from F reaches F, then A, then E, so C' = {E, F} and H' = {A}. Removing the crown leaves {B, C, D}; the charged vertex A plus a cover of the triangle B, C gives tau = 1 + 2 = 3.",
    },
};

export default module;
