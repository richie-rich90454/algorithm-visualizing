/**
 * branch-vertices-spanning-tree.ts – Minimum Branch Vertices Spanning Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A branch vertex of a spanning tree is a vertex of degree at least three.
 * The Minimum Branch Vertices Spanning Tree (MBVST) problem asks for a
 * spanning tree with as few branch vertices as possible. This exact solver
 * enumerates every spanning tree of a small graph, counts its branch vertices,
 * and keeps the best tree. Ties are broken by total edge weight and then by
 * edge order, so the reported answer is deterministic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(C(E, V-1) · (V + E)) – exponential enumeration
 *   Space: O(V + E) per candidate plus the stored best tree
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The best tree found so far is GREEN (sorted).
 *   - The candidate tree being scored is CYAN (path).
 *   - Branch vertices of the candidate are PURPLE (highlight).
 *   - A candidate that improves the ordering is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A path has no branch vertices, so long spanning paths are attractive.
 *   - A star on n vertices has exactly one branch vertex.
 *   - The problem is NP-hard in general; exact enumeration is for small graphs.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

interface Task {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
}

/** A tiny union-find used only to recognize spanning trees. */
class UnionFind {
    private parent = new Map<string, string>();

    find(x: string): string {
        if (!this.parent.has(x)) {
            this.parent.set(x, x);
        }
        let root = x;
        while ((this.parent.get(root) as string) !== root) {
            root = this.parent.get(root) as string;
        }
        while ((this.parent.get(x) as string) !== root) {
            const next = this.parent.get(x) as string;
            this.parent.set(x, root);
            x = next;
        }
        return root;
    }

    union(a: string, b: string): boolean {
        const ra = this.find(a);
        const rb = this.find(b);
        if (ra === rb) {
            return false;
        }
        this.parent.set(ra, rb);
        return true;
    }
}

function compareTrees(a: number[], b: number[]): number {
    for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
        const diff = (a[i] as number) - (b[i] as number);
        if (diff !== 0) {
            return diff;
        }
    }
    return a.length - b.length;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 1],
        ["A", "C", 1],
        ["A", "D", 1],
        ["B", "C", 2],
        ["B", "D", 2],
        ["C", "D", 2],
    ];

    const nodes = makeGraphNodes(vertices);
    const edges: VisualEdge[] = edgeList.map(([u, v, weight], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(weight),
        state: "idle",
        directed: false,
    }));

    let step = 0;
    let bestTree: number[] = [];
    let bestBranch = Infinity;
    let bestWeight = Infinity;

    const degreesOf = (tree: number[]): Map<string, number> => {
        const degree = new Map<string, number>(vertices.map((vertex) => [vertex, 0]));
        for (const index of tree) {
            const edge = edgeList[index];
            if (!edge) {
                continue;
            }
            const [u, v] = edge;
            degree.set(u, (degree.get(u) ?? 0) + 1);
            degree.set(v, (degree.get(v) ?? 0) + 1);
        }
        return degree;
    };

    const branchCount = (degree: Map<string, number>): number =>
        vertices.reduce((count, vertex) => count + ((degree.get(vertex) ?? 0) >= 3 ? 1 : 0), 0);

    const treeWeight = (tree: number[]): number =>
        tree.reduce((sum, index) => sum + (edgeList[index]?.[2] ?? 0), 0);

    const frame = (
        line: number,
        description: string,
        candidate: number[],
        branch: number,
        weight: number,
        extra: Record<string, MetaValue> = {},
        nodeStates: Map<string, EntityState> = new Map(),
        edgeStates: Map<number, EntityState> = new Map(),
    ): VisualFrame => {
        const bestSet = new Set(bestTree);
        const candidateSet = new Set(candidate);
        const visibleEdges = edges.map((edge, index) => {
            let state: EntityState = "idle";
            if (bestSet.has(index)) {
                state = "sorted";
            }
            if (candidateSet.has(index)) {
                state = "path";
            }
            if (edgeStates.has(index)) {
                state = edgeStates.get(index) as EntityState;
            }
            return { ...edge, state };
        });
        const visibleNodes = nodes.map((node) => {
            const label = String(node.value);
            return { ...node, state: nodeStates.get(label) ?? "unvisited" };
        });
        return {
            stepNumber: step++,
            entities: visibleNodes,
            edges: visibleEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                branch,
                weight,
                candidate: candidate.join(","),
                bestBranch: Number.isFinite(bestBranch) ? bestBranch : -1,
                bestWeight: Number.isFinite(bestWeight) ? bestWeight : -1,
                bestTree: bestTree.join(","),
                ...extra,
            },
        };
    };

    yield frame(
        0,
        `Graph with ${vertices.length} vertices and ${edgeList.length} edges; enumerate spanning trees.`,
        [],
        -1,
        0,
    );

    // Enumerate every (V-1)-edge subset and keep the connected ones.
    const trees: number[][] = [];
    const chosen: number[] = [];
    const need = vertices.length - 1;
    const search = (start: number): void => {
        if (chosen.length === need) {
            const uf = new UnionFind();
            for (const index of chosen) {
                const edge = edgeList[index];
                if (!edge) {
                    return;
                }
                uf.union(edge[0], edge[1]);
            }
            const root = uf.find(vertices[0] as string);
            if (vertices.every((vertex) => uf.find(vertex) === root)) {
                trees.push([...chosen]);
            }
            return;
        }
        for (let index = start; index < edgeList.length; index += 1) {
            chosen.push(index);
            search(index + 1);
            chosen.pop();
        }
    };
    search(0);

    for (const tree of trees) {
        const degree = degreesOf(tree);
        const branch = branchCount(degree);
        const weight = treeWeight(tree);
        const branchNodes = new Map<string, EntityState>(
            vertices
                .filter((vertex) => (degree.get(vertex) ?? 0) >= 3)
                .map((vertex) => [vertex, "highlight" as EntityState]),
        );

        yield frame(
            1,
            `Candidate ${tree.join(",")}: degrees ${vertices
                .map((vertex) => `${vertex}=${degree.get(vertex) ?? 0}`)
                .join(", ")}.`,
            tree,
            branch,
            weight,
            { degree: vertices.map((vertex) => `${vertex}:${degree.get(vertex) ?? 0}`).join(" ") },
            branchNodes,
        );

        yield frame(
            2,
            `Candidate ${tree.join(",")} has ${branch} branch vertex(es).`,
            tree,
            branch,
            weight,
            { branchVertices: vertices.filter((vertex) => (degree.get(vertex) ?? 0) >= 3).join(",") },
            branchNodes,
        );

        const betterBranch = branch < bestBranch;
        const tieBranch = branch === bestBranch;
        const betterWeight = weight < bestWeight;
        const tieWeight = weight === bestWeight;
        const betterOrder = compareTrees(tree, bestTree) < 0;

        yield frame(
            3,
            `Compare ${branch} against best ${Number.isFinite(bestBranch) ? bestBranch : "none"}.`,
            tree,
            branch,
            weight,
            { betterBranch },
            branchNodes,
        );

        if (tieBranch) {
            yield frame(
                4,
                `Equal branch count ${branch}; tie-break by weight ${weight} against ${bestWeight}.`,
                tree,
                branch,
                weight,
                { tie: true },
                branchNodes,
            );
        }

        if (betterBranch || (tieBranch && (betterWeight || (tieWeight && betterOrder)))) {
            bestTree = [...tree];
            bestBranch = branch;
            bestWeight = weight;
            yield frame(
                5,
                `New best tree ${tree.join(",")}: ${branch} branch vertex(es), weight ${weight}.`,
                tree,
                branch,
                weight,
                { improved: true },
                branchNodes,
                new Map(tree.map((index) => [index, "comparing" as EntityState])),
            );
        }
    }

    const finalDegree = degreesOf(bestTree);
    const finalBranchNodes = new Map<string, EntityState>(
        vertices
            .filter((vertex) => (finalDegree.get(vertex) ?? 0) >= 3)
            .map((vertex) => [vertex, "highlight" as EntityState]),
    );
    yield frame(
        6,
        `Done: best spanning tree ${bestTree.join(",")} has ${bestBranch} branch vertex(es) and weight ${bestWeight}.`,
        bestTree,
        bestBranch,
        bestWeight,
        { branchVertices: vertices.filter((vertex) => (finalDegree.get(vertex) ?? 0) >= 3).join(",") },
        finalBranchNodes,
    );
}

const module: AlgorithmModule = {
    id: "branch-vertices-spanning-tree",
    name: "Minimum Branch Vertices Spanning Tree",
    category: "mst",
    complexity: { time: "O(C(E, V-1)·(V+E))", space: "O(V+E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D"],
        edges: [
            ["A", "B", 1],
            ["A", "C", 1],
            ["A", "D", 1],
            ["B", "C", 2],
            ["B", "D", 2],
            ["C", "D", 2],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "enumerate every spanning tree of the graph",
        "compute the degree of every vertex in the candidate tree",
        "count vertices whose degree is at least three",
        "compare the count with the best found so far",
        "on a tie, compare total weight and then edge order",
        "remember the tree when it improves the ordering",
        "done: report the best tree and its branch vertices",
    ],
    education: {
        intuition:
            "A branch vertex is a junction where three or more tree edges meet. Long paths avoid junctions, while stars concentrate them. The problem balances the shape of the tree: a minimum-weight tree may be a star, but a path of similar weight has no branch vertices at all. Enumerating trees exposes that trade-off on small graphs.",
        invariants: [
            "Every candidate has exactly V-1 edges and connects all vertices.",
            "The degree sequence of a tree sums to 2(V-1).",
            "The stored best tree is the smallest under branch count, then weight, then edge order.",
        ],
        correctness:
            "The enumeration visits every (V-1)-edge subset and keeps exactly those that are connected, which are precisely the spanning trees. For each tree the degree count identifies branch vertices by definition, and the ordering compares them exactly. Taking the minimum over a finite complete list therefore returns an optimal tree, and the tie-break makes it unique.",
        complexityRationale:
            "There are C(E, V-1) edge subsets to inspect, and each takes O(V+E) time for the union-find test, degree count, and weight. Only one best tree and the current candidate are stored, so the working space is O(V+E) plus the frame payloads.",
        uses: [
            "Designing tree-shaped networks with few junctions",
            "Studying degree-dependent costs in communication trees",
            "Benchmarking heuristics for a hard spanning-tree objective",
        ],
        references: [
            "Gargano, Hell, Stacho, and Vaccaro, Spanning Trees with Bounded Number of Branch Vertices, ICALP 2002",
            "Marín, Exact and heuristic solutions for the Minimum Number of Branch Vertices Spanning Tree Problem, EJOR 2015",
            "Garey and Johnson, Computers and Intractability, 1979",
        ],
        workedExample:
            "On K4 with weights 1,1,1,2,2,2 the star A-B,A-C,A-D has weight 3 but one branch vertex at A. The path A-B,A-C,B-D has weight 4 and zero branch vertices, so it wins the branch count despite the larger weight.",
    },
};

export default module;
