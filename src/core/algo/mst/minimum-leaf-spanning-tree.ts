/**
 * minimum-leaf-spanning-tree.ts – Minimum Leaf Spanning Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Among all spanning trees of a connected graph, find one with the fewest
 * leaves (vertices of degree 1). Fewer leaves means more internal branching
 * vertices, which is useful for broadcast backbones and for dominating-set
 * formulations: the internal vertices of a spanning tree form a connected
 * dominating set. The problem is NP-hard, so this module searches exactly with
 * branch and bound, pruning branches that cannot reach V-1 edges.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^E * V) in the worst case
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge under consideration is YELLOW (comparing).
 *   - Included edges are GREEN (sorted); skipped edges are RED (swapped).
 *   - The best complete tree so far is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A path has exactly two leaves; a star has V-1 leaves.
 *   - Minimizing leaves is equivalent to maximizing internal vertices.
 *   - The internal vertices of any spanning tree form a connected dominating set.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type EdgePair = [string, string];

interface Input {
    vertices?: string[];
    edges?: EdgePair[];
}

/** Union-find with rollback for branch-and-bound search. */
class RollbackDsu {
    private parent: number[];
    private size: number[];

    constructor(count: number) {
        this.parent = Array.from({ length: count }, (_, index) => index);
        this.size = Array.from({ length: count }, () => 1);
    }

    find(x: number): number {
        let root = x;
        while (this.parent[root] !== root) {
            root = this.parent[root] as number;
        }
        return root;
    }

    union(a: number, b: number): (() => void) | null {
        let ra = this.find(a);
        let rb = this.find(b);
        if (ra === rb) {
            return null;
        }
        if ((this.size[ra] as number) < (this.size[rb] as number)) {
            [ra, rb] = [rb, ra];
        }
        this.parent[rb] = ra;
        this.size[ra] = (this.size[ra] as number) + (this.size[rb] as number);
        return () => {
            this.parent[rb] = rb;
            this.size[ra] = (this.size[ra] as number) - (this.size[rb] as number);
        };
    }
}

/** Count leaves in a completed spanning tree, or Infinity if it is invalid. */
function leafCount(vertexCount: number, chosen: EdgePair[]): number {
    if (chosen.length !== vertexCount - 1) {
        return Infinity;
    }
    if (vertexCount === 1) {
        return 0;
    }
    const degree = new Map<string, number>();
    const adjacency = new Map<string, string[]>();
    for (const [u, v] of chosen) {
        degree.set(u, (degree.get(u) ?? 0) + 1);
        degree.set(v, (degree.get(v) ?? 0) + 1);
        const listU = adjacency.get(u) ?? [];
        listU.push(v);
        adjacency.set(u, listU);
        const listV = adjacency.get(v) ?? [];
        listV.push(u);
        adjacency.set(v, listV);
    }
    if (adjacency.size !== vertexCount) {
        return Infinity;
    }
    const seen = new Set<string>();
    const stack = [...adjacency.keys()].slice(0, 1);
    while (stack.length > 0) {
        const u = stack.pop() as string;
        if (seen.has(u)) {
            continue;
        }
        seen.add(u);
        for (const v of adjacency.get(u) ?? []) {
            stack.push(v);
        }
    }
    if (seen.size !== vertexCount) {
        return Infinity;
    }
    let leaves = 0;
    for (const value of degree.values()) {
        if (value === 1) {
            leaves += 1;
        }
    }
    return leaves;
}

/** The minimum leaf spanning tree generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
    const edgeList: EdgePair[] = task.edges ?? [
        ["A", "B"],
        ["B", "C"],
        ["C", "D"],
        ["D", "E"],
        ["A", "C"],
        ["B", "D"],
    ];

    const nodes: VisualEntity[] = vertices.map((label) => ({
        id: `node-${label}`,
        type: "node",
        label,
        value: label,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
    const visualEdges: VisualEdge[] = edgeList.map(([u, v], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const indexOf = new Map(vertices.map((label, index) => [label, index]));
    const dsu = new RollbackDsu(vertices.length);
    const chosen: number[] = [];
    let bestLeaves = Infinity;
    let bestEdges: number[] = [];
    let stepNumber = 0;

    const snapshot = (
        description: string,
        line: number,
        current: number,
        meta: Record<string, string | number | number[]> = {},
    ): VisualFrame => {
        const included = new Set(chosen);
        const best = new Set(bestEdges);
        const entities = nodes.map((node) => {
            const label = String(node.value);
            let state: EntityState = "unvisited";
            if (best.size > 0) {
                for (const index of bestEdges) {
                    const edge = edgeList[index];
                    if (edge && (edge[0] === label || edge[1] === label)) {
                        state = "sorted";
                    }
                }
            }
            if (included.size > 0) {
                for (const index of chosen) {
                    const edge = edgeList[index];
                    if (edge && (edge[0] === label || edge[1] === label)) {
                        state = "visited";
                    }
                }
            }
            const currentEdge = edgeList[current];
            if (currentEdge && (currentEdge[0] === label || currentEdge[1] === label)) {
                state = "comparing";
            }
            return { ...node, state };
        });
        const edges = visualEdges.map((edge, index) => {
            let state: EntityState = "idle";
            if (best.has(index) && !included.has(index)) {
                state = "path";
            }
            if (included.has(index)) {
                state = "sorted";
            }
            if (index === current) {
                state = "comparing";
            }
            return { ...edge, state };
        });
        return {
            stepNumber: stepNumber++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { chosen: chosen.length, best: bestLeaves, ...meta },
        };
    };

    yield snapshot("Start with the graph and an empty spanning tree.", 0, -1, { best: "inf" });

    function* search(index: number): Generator<VisualFrame, void, unknown> {
        if (chosen.length === vertices.length - 1) {
            const leaves = leafCount(
                vertices.length,
                chosen.map((i) => edgeList[i] as EdgePair),
            );
            yield snapshot(`Complete spanning tree has ${leaves} leaves.`, 4, -1, { leaves });
            if (leaves < bestLeaves) {
                bestLeaves = leaves;
                bestEdges = [...chosen];
                yield snapshot(`New best tree: ${bestLeaves} leaves.`, 5, -1, { leaves });
            }
            return;
        }
        if (index >= edgeList.length) {
            return;
        }
        if (chosen.length + (edgeList.length - index) < vertices.length - 1) {
            yield snapshot("Not enough edges remain to span the graph – prune.", 3, index);
            return;
        }

        const [u, v] = edgeList[index] as EdgePair;
        yield snapshot(`Consider edge ${u}-${v}.`, 1, index);

        const rollback = dsu.union(indexOf.get(u) as number, indexOf.get(v) as number);
        if (rollback) {
            chosen.push(index);
            yield snapshot(`Include ${u}-${v}: it joins two components.`, 2, index);
            yield* search(index + 1);
            chosen.pop();
            rollback();
        } else {
            yield snapshot(`Skip ${u}-${v}: it would close a cycle.`, 3, index);
        }

        yield snapshot(`Backtrack: explore without ${u}-${v}.`, 3, index);
        yield* search(index + 1);
    }

    yield* search(0);

    yield snapshot(
        `Done: minimum leaf count is ${bestLeaves} using edges ${bestEdges
            .map((index) => (edgeList[index] as EdgePair).join("-"))
            .join(", ")}.`,
        6,
        -1,
        { best: bestLeaves, edges: bestEdges },
    );
}

/** The minimum leaf spanning tree module. */
const module: AlgorithmModule = {
    id: "minimum-leaf-spanning-tree",
    name: "Minimum Leaf Spanning Tree",
    category: "mst",
    complexity: { time: "O(2^E * V)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B"],
            ["B", "C"],
            ["C", "D"],
            ["D", "E"],
            ["A", "C"],
            ["B", "D"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start with the graph and an empty spanning tree",
        "consider the next edge in a fixed order",
        "include it if it joins two different components",
        "skip it if it would close a cycle or cannot complete a tree",
        "when a tree is complete, count vertices of degree one",
        "keep the tree with the fewest leaves found so far",
        "done: report the minimum leaf count and its tree",
    ],
    education: {
        intuition:
            "Leaves are the dead ends of a tree. A path has two, while a star has almost as many leaves as vertices. Minimizing leaves pushes the tree toward a few long branching chains, which is exactly what a broadcast backbone or a connected dominating set wants: the internal vertices must dominate every leaf and stay connected.",
        invariants: [
            "The chosen edges always form a forest.",
            "A completed candidate has exactly V-1 edges and connects every vertex.",
            "The best leaf count never increases during the search.",
        ],
        correctness:
            "Every spanning tree is generated exactly once because each edge is included only when it joins two components and is otherwise excluded, and the pruning rule only discards branches that cannot reach V-1 edges. The leaf count of a complete candidate is computed directly from its degrees after a connectivity check, so the running minimum over all candidates is the true minimum.",
        complexityRationale:
            "There are at most 2^E edge subsets, and validating and scoring one complete tree costs O(V + E), giving O(2^E V) in the worst case. The recursion holds one DSU and one edge list, so space is O(V + E) beyond the emitted frames.",
        uses: [
            "Broadcast and multicast backbone design",
            "Connected dominating set construction in wireless networks",
            "Sparse routing trees that keep the number of dead ends small",
        ],
        references: [
            "Garey and Johnson, Computers and Intractability, problem ND2 (minimum leaf spanning tree)",
            "Guha and Khuller, Approximation algorithms for connected dominating sets, 1998",
        ],
        workedExample:
            "A path A-B-C-D-E has two leaves (A and E). Adding the chords A-C and B-D lets the tree A-B, B-C, C-D, D-E plus A-C, B-D choose a different spanning tree, for instance A-C, C-B, B-D, D-E, which has leaves A and E still, while a star centered at C has four leaves. The search keeps the two-leaf path-like tree.",
    },
};

export default module;
