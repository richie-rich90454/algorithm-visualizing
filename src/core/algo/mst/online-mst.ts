/**
 * online-mst.ts – Online Minimum Spanning Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Edges arrive one at a time and the tree must stay a minimum spanning tree of
 * everything seen so far. The cycle property makes this local: when an edge
 * (u, v, w) arrives and u and v are already connected, compare w with the
 * heaviest edge on the u-v path. If w is lighter, swap it in; otherwise discard
 * it. When u and v are in different components the edge is always safe. Each
 * arrival costs one path query, which a link-cut tree can serve in O(log n).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E · V) with a plain path search, O(E log V) with a link-cut tree
 *   Space: O(V + E) for the forest and its adjacency
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices are NODE entities and forest edges are GREEN (sorted).
 *   - The arriving edge is YELLOW (comparing).
 *   - The heaviest edge on the u-v path is RED (error) when it is replaced.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - After every arrival the forest is an MST of the prefix.
 *   - Exactly V - 1 edges are kept once the graph is connected.
 *   - An arriving edge is discarded only when it closes a cycle with no gain.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface OnlineInput {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
}

/**
 * The online MST generator.
 *
 * @param input `{ vertices, edges }` where edges arrive in the listed order.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as OnlineInput | null) ?? {};
    const arrivals: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 4],
        ["B", "C", 8],
        ["A", "C", 2],
        ["C", "D", 7],
        ["B", "D", 1],
        ["D", "E", 5],
        ["C", "E", 3],
        ["A", "E", 20],
    ];
    const vertices =
        task.vertices ??
        [...new Set(arrivals.flatMap(([u, v]) => [u, v]))];

    const forest = new Map<number, { u: string; v: string; w: number }>();
    const adjacency = new Map<string, Set<number>>();
    for (const vertex of vertices) {
        adjacency.set(vertex, new Set());
    }
    const addForestEdge = (id: number, u: string, v: string, w: number): void => {
        forest.set(id, { u, v, w });
        adjacency.get(u)?.add(id);
        adjacency.get(v)?.add(id);
    };
    const removeForestEdge = (id: number): void => {
        const edge = forest.get(id);
        if (!edge) {
            return;
        }
        adjacency.get(edge.u)?.delete(id);
        adjacency.get(edge.v)?.delete(id);
        forest.delete(id);
    };
    const totalWeight = (): number => [...forest.values()].reduce((sum, edge) => sum + edge.w, 0);

    /** Return the edge ids on the u-v path, or null when v is unreachable. */
    const findPath = (source: string, target: string): number[] | null => {
        const parentEdge = new Map<string, number>();
        const seen = new Set<string>([source]);
        const queue: string[] = [source];
        while (queue.length > 0 && !seen.has(target)) {
            const current = queue.shift() as string;
            for (const id of adjacency.get(current) ?? []) {
                const edge = forest.get(id);
                if (!edge) {
                    continue;
                }
                const other = edge.u === current ? edge.v : edge.u;
                if (!seen.has(other)) {
                    seen.add(other);
                    parentEdge.set(other, id);
                    queue.push(other);
                }
            }
        }
        if (!seen.has(target)) {
            return null;
        }
        const path: number[] = [];
        let cursor = target;
        while (cursor !== source) {
            const id = parentEdge.get(cursor);
            if (id === undefined) {
                break;
            }
            path.push(id);
            const edge = forest.get(id);
            if (!edge) {
                break;
            }
            cursor = edge.u === cursor ? edge.v : edge.u;
        }
        return path;
    };

    const nodeEntities: VisualEntity[] = vertices.map((label) => ({
        id: `node-${label}`,
        type: "node" as const,
        label,
        value: label,
        state: "unvisited" as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));

    const treeEdges = (): VisualEdge[] =>
        [...forest.entries()].map(([id, edge]) => ({
            id: `tree-${id}`,
            sourceId: `node-${edge.u}`,
            targetId: `node-${edge.v}`,
            label: String(edge.w),
            state: "sorted" as EntityState,
            directed: false,
        }));

    const candidateEdge = (u: string, v: string, w: number): VisualEdge => ({
        id: "candidate",
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(w),
        state: "comparing" as EntityState,
        directed: false,
    });

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | number[]> = {},
        candidate: VisualEdge | null = null,
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodeEntities.map((node) => ({ ...node })),
        edges: [...treeEdges(), ...(candidate ? [candidate] : [])],
        description,
        codeLineNumber,
        layout: "graph",
        meta: { totalWeight: totalWeight(), treeSize: forest.size, ...extra },
    });

    yield snap("Empty forest – every vertex is its own component.", 0);
    step += 1;

    for (let index = 0; index < arrivals.length; index += 1) {
        const [u, v, w] = arrivals[index] as [string, string, number];
        const candidate = candidateEdge(u, v, w);
        yield snap(
            `Edge ${index + 1} arrives: ${u}–${v} with weight ${w}.`,
            1,
            { arrival: index, prefix: index + 1 },
            candidate,
        );
        step += 1;

        const path = findPath(u, v);
        if (path === null) {
            addForestEdge(index, u, v, w);
            yield snap(`Added ${u}–${v}: the endpoints were in different components.`, 2, {
                arrival: index,
                prefix: index + 1,
                accepted: true,
            });
            step += 1;
            continue;
        }

        let heaviest = -1;
        let heaviestWeight = -Infinity;
        for (const id of path) {
            const edge = forest.get(id);
            if (edge && edge.w > heaviestWeight) {
                heaviestWeight = edge.w;
                heaviest = id;
            }
        }
        yield snap(
            `Path ${u}…${v} already exists; its heaviest edge weighs ${heaviestWeight}.`,
            3,
            { arrival: index, prefix: index + 1, heaviest: heaviestWeight },
            candidate,
        );
        step += 1;

        if (w < heaviestWeight && heaviest >= 0) {
            removeForestEdge(heaviest);
            addForestEdge(index, u, v, w);
            yield snap(
                `Swapped: removed weight ${heaviestWeight} and added ${w}.`,
                4,
                { arrival: index, prefix: index + 1, accepted: true },
            );
        } else {
            yield snap(
                `Discarded ${u}–${v} (${w}): it cannot beat ${heaviestWeight} on the cycle.`,
                5,
                { arrival: index, prefix: index + 1, accepted: false },
            );
        }
        step += 1;
    }

    yield snap(
        `Done – ${forest.size} edges with total weight ${totalWeight()}.`,
        6,
    );
}

/** The online MST module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Keep the current MST and handle edges as they arrive. Adding an edge between different components is always safe. If it closes a cycle, the cycle property says the heaviest edge on that cycle can be dropped, so keep whichever of the two is lighter.",
        invariants: [
            "The kept edges form an acyclic spanning forest of the arrivals so far.",
            "The forest is a minimum spanning tree of every prefix.",
            "Every discarded edge is the heaviest on the cycle it closed.",
        ],
        correctness:
            "For a new edge inside one component, the cycle formed with the existing path has a unique heaviest edge in any MST of the prefix, and the cut property lets us exchange it for a lighter arrival without losing optimality. When the endpoints are disconnected, the edge is the only connection between two components in this prefix and is safe. Induction over arrivals proves the invariant at every step.",
        complexityRationale:
            "A path search visits O(V) vertices and edges, so E arrivals cost O(E·V). A link-cut tree maintains the dynamic forest and answers the path maximum in amortized O(log V), giving O(E log V). The forest holds V - 1 edges and its adjacency O(V).",
        uses: [
            "Incremental network design as links are added",
            "Maintaining a spanning structure under streaming edge data",
            "Teaching the cycle property behind Kruskal's and dynamic MST",
        ],
        references: [
            "Sleator and Tarjan, A Data Structure for Dynamic Trees, 1983",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 23",
        ],
        workedExample:
            "Arrivals A–B 4, B–C 8, A–C 2. The first two build a path with max 8; A–C 2 closes the cycle, so 8 is removed and 2 added. Total weight drops from 12 to 6. A later B–D 1 attaches D directly because the components differ.",
    },
    id: "online-mst",
    name: "Online MST",
    category: "mst",
    complexity: { time: "O(E log V) with link-cut", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B", 4],
            ["B", "C", 8],
            ["A", "C", 2],
            ["C", "D", 7],
            ["B", "D", 1],
            ["D", "E", 5],
            ["C", "E", 3],
            ["A", "E", 20],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize an empty forest over all vertices",
        "for each arriving edge (u, v, w):",
        "    if u and v are in different components: add the edge",
        "    else find the heaviest edge on the u-v path in the forest",
        "    if w is lighter: remove that edge and add the new one",
        "    otherwise discard the arriving edge",
        "done: the forest is a minimum spanning tree of the edges seen",
    ],
};

export default module;
