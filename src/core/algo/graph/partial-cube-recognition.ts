/**
 * partial-cube-recognition.ts - Recognize graphs that embed isometrically in a hypercube.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A partial cube is a graph that can be drawn as an induced subgraph of a
 * hypercube without distorting distances: every pair of vertices keeps its
 * graph distance as the Hamming distance of its bit vectors. Trees, grids,
 * hypercubes themselves, and even cycles are partial cubes; K(2,3) is not.
 *
 * The test uses the Djokovic relation on edges. Two edges e = uv and f = xy
 * are related when
 *
 *     d(u, x) + d(v, y)  !=  d(u, y) + d(v, x).
 *
 * For a bipartite graph this relation is symmetric and reflexive. Djokovic's
 * theorem says the graph is a partial cube exactly when the relation is also
 * transitive and every equivalence class is a cut that separates the graph
 * into two sides. Each class then becomes one coordinate: a vertex gets a 1
 * on that coordinate when it lies on one chosen side of the cut.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V(V + E) + E^2)
 *   Space: O(V^2 + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The source of a shortest-path search is YELLOW (comparing).
 *   - Vertices reached by that search are ORANGE (visited).
 *   - The two edges under a Djokovic test are BLUE (active).
 *   - Edges of one equivalence class are BLUE and its cut sides are GREEN /
 *     ORANGE.
 *   - An edge that breaks a cut or a distance is RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Partial cubes are bipartite, so a graph with an odd cycle is rejected.
 *   - The number of equivalence classes is the embedding dimension.
 *   - Each class is a convex cut: both sides are connected after deleting it.
 *   - The Hamming check is the final proof that the embedding is isometric.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const DEFAULT_ADJACENCY: Record<string, string[]> = {
    A: ["B", "D"],
    B: ["A", "C", "E"],
    C: ["B", "F"],
    D: ["A", "E", "G"],
    E: ["B", "D", "F", "H"],
    F: ["C", "E", "I"],
    G: ["D", "H"],
    H: ["E", "G", "I"],
    I: ["F", "H"],
};

interface UEdge {
    key: string;
    u: string;
    v: string;
}

function edgeKey(a: string, b: string): string {
    return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const provided = task.graph;
    const raw = provided && Object.keys(provided).length > 0 ? provided : DEFAULT_ADJACENCY;

    const labels = [
        ...new Set([
            ...Object.keys(raw),
            ...Object.values(raw)
                .flat()
                .filter((neighbor): neighbor is string => typeof neighbor === "string"),
        ]),
    ];
    const adjacency: Record<string, string[]> = {};
    for (const label of labels) adjacency[label] = [];
    for (const [vertex, neighbors] of Object.entries(raw)) {
        if (!Array.isArray(neighbors)) continue;
        for (const neighbor of neighbors) {
            if (typeof neighbor !== "string" || neighbor === vertex) continue;
            if (!adjacency[vertex] || !adjacency[neighbor]) continue;
            if (!adjacency[vertex].includes(neighbor)) adjacency[vertex].push(neighbor);
            if (!adjacency[neighbor].includes(vertex)) adjacency[neighbor].push(vertex);
        }
    }
    if (labels.length === 0) {
        labels.push("A");
        adjacency["A"] = [];
    }

    const nodes = makeGraphNodes(labels);
    const visualEdges = makeGraphEdges(adjacency);
    const nodeState = new Map<string, EntityState>(labels.map((label) => [label, "unvisited"]));
    const edgeState = new Map<string, EntityState>();
    const visualEdgeKey = (sourceId: string, targetId: string): string =>
        edgeKey(sourceId.replace("node-", ""), targetId.replace("node-", ""));

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({
            ...node,
            state: nodeState.get(node.label) ?? "unvisited",
            metadata: { ...node.metadata },
        })),
        edges: visualEdges.map((edge) => ({
            ...edge,
            state: edgeState.get(visualEdgeKey(edge.sourceId, edge.targetId)) ?? "idle",
        })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    const reset = (): void => {
        for (const label of labels) {
            nodeState.set(label, "unvisited");
        }
        edgeState.clear();
    };

    yield snap("Read the graph and list its vertices and edges.", 0, {
        vertices: labels.length,
        edges: visualEdges.length / 2,
    });
    step += 1;

    // ------------------------------------------------------------------
    // All-pairs shortest paths.
    // ------------------------------------------------------------------
    const distances = new Map<string, Map<string, number>>();
    let connected = true;
    for (const source of labels) {
        reset();
        nodeState.set(source, "comparing");
        const dist = new Map<string, number>([[source, 0]]);
        const queue: string[] = [source];
        for (let head = 0; head < queue.length; head += 1) {
            const current = queue[head] as string;
            for (const neighbor of adjacency[current] ?? []) {
                if (!dist.has(neighbor)) {
                    dist.set(neighbor, (dist.get(current) ?? 0) + 1);
                    queue.push(neighbor);
                    nodeState.set(neighbor, "visited");
                    edgeState.set(edgeKey(current, neighbor), "active");
                }
            }
        }
        if (dist.size !== labels.length) {
            connected = false;
        }
        distances.set(source, dist);
        yield snap(
            `Shortest-path distances from ${source}: ${[...dist.entries()]
                .map(([vertex, d]) => `${vertex}=${d}`)
                .join(", ")}.`,
            1,
            { source, reached: dist.size },
        );
        step += 1;
    }
    const d = (a: string, b: string): number =>
        distances.get(a)?.get(b) ?? Number.POSITIVE_INFINITY;

    // ------------------------------------------------------------------
    // Bipartite check (partial cubes cannot contain an odd cycle).
    // ------------------------------------------------------------------
    reset();
    const color = new Map<string, number>();
    let bipartite = true;
    let conflict: string | null = null;
    for (const start of labels) {
        if (color.has(start)) {
            continue;
        }
        color.set(start, 0);
        const queue: string[] = [start];
        for (let head = 0; head < queue.length; head += 1) {
            const current = queue[head] as string;
            for (const neighbor of adjacency[current] ?? []) {
                if (!color.has(neighbor)) {
                    color.set(neighbor, 1 - (color.get(current) ?? 0));
                    queue.push(neighbor);
                } else if (color.get(neighbor) === color.get(current)) {
                    bipartite = false;
                    conflict = edgeKey(current, neighbor);
                }
            }
        }
    }
    for (const [label, side] of color) {
        nodeState.set(label, side === 0 ? "sorted" : "visited");
    }
    if (conflict !== null) {
        nodeState.set(conflict.split("|")[0] as string, "error");
        nodeState.set(conflict.split("|")[1] as string, "error");
        edgeState.set(conflict, "error");
    }
    yield snap(
        bipartite
            ? "The graph is bipartite, so an isometric hypercube embedding is possible."
            : `The graph is not bipartite: edge ${conflict} joins two vertices of the same parity.`,
        2,
        { connected, bipartite },
    );
    step += 1;

    if (!connected || !bipartite) {
        yield snap("No partial cube embedding exists for this graph.", 7, {
            valid: false,
            reason: connected ? "not bipartite" : "not connected",
            dimension: 0,
        });
        return;
    }

    // ------------------------------------------------------------------
    // Unique undirected edges and the Djokovic relation.
    // ------------------------------------------------------------------
    const edges: UEdge[] = [];
    const seenEdges = new Set<string>();
    for (const [u, neighbors] of Object.entries(adjacency)) {
        for (const v of neighbors) {
            const key = edgeKey(u, v);
            if (!seenEdges.has(key)) {
                seenEdges.add(key);
                edges.push({ key, u, v });
            }
        }
    }

    const parent = edges.map((_, index) => index);
    const find = (x: number): number => {
        let root = x;
        while (parent[root] !== root) {
            root = parent[root] as number;
        }
        while (parent[x] !== root) {
            const next = parent[x] as number;
            parent[x] = root;
            x = next;
        }
        return root;
    };
    const union = (a: number, b: number): void => {
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) {
            parent[Math.max(ra, rb)] = Math.min(ra, rb);
        }
    };

    const related = (first: UEdge, second: UEdge): boolean =>
        d(first.u, second.u) + d(first.v, second.v) !== d(first.u, second.v) + d(first.v, second.u);

    for (let i = 0; i < edges.length; i += 1) {
        for (let j = i + 1; j < edges.length; j += 1) {
            const first = edges[i] as UEdge;
            const second = edges[j] as UEdge;
            const isRelated = related(first, second);
            reset();
            for (const endpoint of [first.u, first.v, second.u, second.v]) {
                nodeState.set(endpoint, "comparing");
            }
            edgeState.set(first.key, "active");
            edgeState.set(second.key, "active");
            if (isRelated) {
                union(i, j);
            }
            yield snap(
                `Compare ${first.key} with ${second.key}: ${
                    isRelated
                        ? "the distance sums differ, so they are related."
                        : "the distance sums agree, so they are not related."
                }`,
                3,
                { first: first.key, second: second.key, related: isRelated },
            );
            step += 1;
        }
    }

    // ------------------------------------------------------------------
    // Equivalence classes of the relation.
    // ------------------------------------------------------------------
    const classMembers = new Map<number, number[]>();
    for (let i = 0; i < edges.length; i += 1) {
        const root = find(i);
        const list = classMembers.get(root) ?? [];
        list.push(i);
        classMembers.set(root, list);
    }
    const classes = [...classMembers.values()].sort((a, b) => (a[0] as number) - (b[0] as number));

    let transitiveFailure = false;
    for (const members of classes) {
        reset();
        const transitive = members.every((i) =>
            members.every((j) => i === j || related(edges[i] as UEdge, edges[j] as UEdge)),
        );
        if (!transitive) transitiveFailure = true;
        for (const index of members) {
            const edge = edges[index] as UEdge;
            edgeState.set(edge.key, "active");
            nodeState.set(edge.u, "comparing");
            nodeState.set(edge.v, "comparing");
        }
        yield snap(
            `Theta class with ${members.length} edge(s): ${members
                .map((index) => (edges[index] as UEdge).key)
                .join(
                    ", ",
                )}. ${transitive ? "All pairs are related." : "The relation is not transitive here."}`,
            4,
            { size: members.length, transitive },
        );
        step += 1;
    }

    // ------------------------------------------------------------------
    // Each class must be a cut with exactly two sides.
    // ------------------------------------------------------------------
    interface ClassInfo {
        members: number[];
        components: number;
        validCut: boolean;
        side: Map<string, number>;
    }
    const classInfos: ClassInfo[] = [];

    for (const members of classes) {
        reset();
        const removed = new Set(members.map((index) => (edges[index] as UEdge).key));
        const side = new Map<string, number>();
        let components = 0;
        for (const start of labels) {
            if (side.has(start)) {
                continue;
            }
            side.set(start, components);
            const queue: string[] = [start];
            for (let head = 0; head < queue.length; head += 1) {
                const current = queue[head] as string;
                for (const neighbor of adjacency[current] ?? []) {
                    if (removed.has(edgeKey(current, neighbor)) || side.has(neighbor)) {
                        continue;
                    }
                    side.set(neighbor, components);
                    queue.push(neighbor);
                }
            }
            components += 1;
        }
        let validCut = components === 2;
        for (const index of members) {
            const edge = edges[index] as UEdge;
            if (side.get(edge.u) === side.get(edge.v)) {
                validCut = false;
            }
        }
        for (const [label, which] of side) {
            nodeState.set(label, which === 0 ? "sorted" : "visited");
        }
        for (const index of members) {
            const edge = edges[index] as UEdge;
            edgeState.set(edge.key, validCut ? "path" : "error");
        }
        classInfos.push({ members, components, validCut, side });
        yield snap(
            validCut
                ? `Delete this class: the graph splits into two sides, so the class is a cut.`
                : `Delete this class: the graph has ${components} component(s), so the class is not a two-sided cut.`,
            5,
            { components, validCut },
        );
        step += 1;
    }

    // ------------------------------------------------------------------
    // Coordinate assignment and the isometry check.
    // ------------------------------------------------------------------
    const coordinates = new Map<string, number[]>(labels.map((label) => [label, []]));
    for (let index = 0; index < classInfos.length; index += 1) {
        const info = classInfos[index] as ClassInfo;
        reset();
        for (const label of labels) {
            const bit = info.side.get(label) === 0 ? 0 : 1;
            coordinates.get(label)?.push(bit);
            nodeState.set(label, bit === 0 ? "sorted" : "visited");
        }
        for (const edgeIndex of info.members) {
            const edge = edges[edgeIndex] as UEdge;
            edgeState.set(edge.key, "path");
        }
        yield snap(`Assign coordinate ${index} from the two sides of this cut.`, 6, {
            coordinate: index,
            zeroSide: labels.filter((label) => info.side.get(label) === 0).join(","),
            oneSide: labels.filter((label) => info.side.get(label) === 1).join(","),
        });
        step += 1;
    }

    const bitStrings = new Map<string, string>(
        labels.map((label) => [label, (coordinates.get(label) ?? []).join("")]),
    );
    let mismatches = 0;
    for (let i = 0; i < labels.length; i += 1) {
        for (let j = i + 1; j < labels.length; j += 1) {
            const a = labels[i] as string;
            const b = labels[j] as string;
            const ca = coordinates.get(a) ?? [];
            const cb = coordinates.get(b) ?? [];
            let hamming = 0;
            for (let bit = 0; bit < ca.length; bit += 1) {
                if (ca[bit] !== cb[bit]) {
                    hamming += 1;
                }
            }
            if (hamming !== d(a, b)) {
                mismatches += 1;
            }
        }
    }

    const cutFailure = classInfos.some((info) => !info.validCut);
    const valid = mismatches === 0 && !cutFailure && !transitiveFailure;
    reset();
    for (const label of labels) {
        nodeState.set(label, valid ? "sorted" : "error");
    }
    yield snap(
        valid
            ? `Embedding verified: ${labels.length} vertices in dimension ${classInfos.length}, and Hamming distance equals graph distance everywhere.`
            : `No isometric embedding: ${cutFailure ? "a Theta class is not a two-sided cut" : transitiveFailure ? "the Djokovic relation is not transitive" : `${mismatches} vertex pair(s) change distance`}.`,
        7,
        {
            valid,
            dimension: valid ? classInfos.length : 0,
            mismatches,
            coordinates: Object.fromEntries(bitStrings),
        },
    );
}

const module: AlgorithmModule = {
    id: "partial-cube-recognition",
    name: "Partial Cube Recognition",
    category: "graph",
    complexity: { time: "O(V(V + E) + E^2)", space: "O(V^2 + E)" },
    defaultInput: { graph: DEFAULT_ADJACENCY },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and list its vertices and edges",
        "compute all-pairs shortest-path distances",
        "check that the graph is connected and bipartite",
        "for edges e = uv and f = xy, join them when d(u,x)+d(v,y) != d(u,y)+d(v,x)",
        "collect the equivalence classes of the Djokovic relation",
        "for each class, delete its edges and require exactly two components",
        "assign one coordinate per class and check Hamming distance against graph distance",
        "report the embedding dimension and coordinates, or that no partial cube exists",
    ],
    education: {
        intuition:
            "A partial cube is a graph whose vertices can be labeled with bit vectors so that graph distance becomes Hamming distance. The Djokovic relation finds those bits: two edges must differ on a coordinate exactly when their endpoints are arranged so that the two cross-distance sums disagree. Each resulting class of edges behaves like one bit of the label.",
        invariants: [
            "The graph must be connected and bipartite before the edge relation can be an equivalence relation.",
            "Every edge belongs to exactly one Djokovic class.",
            "Deleting all edges of one class must leave exactly two connected sides, and each edge of the class must cross between them.",
            "After assigning one bit per class, Hamming distance must equal the original shortest-path distance for every pair.",
        ],
        correctness:
            "Djokovic proved that a connected graph is a partial cube if and only if it is bipartite and the edge relation defined by d(u,x)+d(v,y) != d(u,y)+d(v,x) is transitive. When that holds, each equivalence class is a convex cut, and labeling a vertex by the side it occupies in every cut gives an isometric embedding into a hypercube. The algorithm checks transitivity class by class, checks that every class is a two-sided cut, and finally checks the isometry directly. A graph passing all three checks therefore has the claimed embedding, and a partial cube cannot fail any of them.",
        complexityRationale:
            "One breadth-first search per vertex costs O(V(V + E)). Testing every pair of edges costs O(E^2) distance lookups. The cut checks remove one class at a time and traverse the graph, for O(E(V + E)) in the worst case, and the final Hamming check costs O(V^2 * c) for c classes. The distance table dominates space at O(V^2).",
        uses: [
            "Recognizing median graphs and cube complexes in structural graph theory",
            "Modeling reconfiguration and phylogenetic character spaces",
            "Analyzing interconnection networks with hypercube-like addressing",
            "Testing whether a distance space admits a coordinate representation",
        ],
        references: [
            "D. Z. Djokovic, Distance-preserving subgraphs of hypercubes, Journal of Combinatorial Theory, Series B 14 (1973)",
            "P. M. Winkler, Isometric embedding in products of complete graphs, Discrete Applied Mathematics 7 (1984)",
            "R. L. Graham and H. O. Pollak, On the addressing problem for loop switching, Bell System Technical Journal 50 (1971)",
            "S. Ovchinnikov, Graphs and Cubes, Springer, 2011",
        ],
        workedExample:
            "For the 3x3 grid, the four Djokovic classes are the three edges between each pair of consecutive rows and columns. Each class is a cut, so a vertex gets four bits: two for its row and two for its column. Moving one grid step flips exactly one bit, and any path of length L flips L bits, so Hamming distance equals Manhattan distance. The graph K(2,3) is bipartite but one class fails the cut test, which is why it has no isometric hypercube embedding.",
    },
};

export default module;
