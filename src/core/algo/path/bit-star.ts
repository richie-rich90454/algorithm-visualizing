/**
 * bit-star.ts - Batch Informed Trees (BIT*)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * BIT* is a sampling-based optimal planner that treats a growing random
 * geometric graph as a shortest-path problem. Samples arrive in batches. The
 * planner keeps a tree rooted at the start, an edge queue ordered by
 * g(parent) + cost(edge) + h(child), and a vertex queue ordered by g + h. It
 * always expands the cheaper of the two queues, prunes anything that cannot
 * beat the current solution, and starts a new batch when both queues empty.
 * The heuristic is Euclidean distance to the goal, which is admissible for
 * the planar instance, so the final solution is optimal over the samples.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E log V) over the edges actually examined
 *   Space: O(V + E) for the samples, tree, and queues
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Samples are nodes; tree edges are GREEN (sorted).
 *   - The edge under expansion is YELLOW (comparing).
 *   - The final path is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The heuristic is consistent, so a vertex is expanded with its final g
 *     once no better edge remains in the queue.
 *   - Batches trade memory for iterations; the solution is monotone.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = { id: number; x: number; y: number };

/** A binary min-heap with a deterministic tie-break. */
class MinHeap<T> {
    private items: Array<{ key: number; tie: number; value: T }> = [];

    push(key: number, tie: number, value: T): void {
        this.items.push({ key, tie, value });
        let index = this.items.length - 1;
        while (index > 0) {
            const parent = (index - 1) >> 1;
            if (this.less(parent, index)) {
                break;
            }
            this.swap(parent, index);
            index = parent;
        }
    }

    pop(): T | undefined {
        const top = this.items[0]?.value;
        const last = this.items.pop();
        if (this.items.length > 0 && last) {
            this.items[0] = last;
            let index = 0;
            for (;;) {
                const left = 2 * index + 1;
                const right = left + 1;
                let smallest = index;
                if (left < this.items.length && this.less(left, smallest)) {
                    smallest = left;
                }
                if (right < this.items.length && this.less(right, smallest)) {
                    smallest = right;
                }
                if (smallest === index) {
                    break;
                }
                this.swap(smallest, index);
                index = smallest;
            }
        }
        return top;
    }

    peekKey(): number {
        return this.items[0]?.key ?? Infinity;
    }

    get size(): number {
        return this.items.length;
    }

    private less(a: number, b: number): boolean {
        const left = this.items[a];
        const right = this.items[b];
        if (!left || !right) {
            return false;
        }
        return left.key < right.key || (left.key === right.key && left.tie < right.tie);
    }

    private swap(a: number, b: number): void {
        const temp = this.items[a];
        if (temp && this.items[b]) {
            this.items[a] = this.items[b] as { key: number; tie: number; value: T };
            this.items[b] = temp;
        }
    }
}

/**
 * The BIT* generator.
 *
 * @param input `{ points, start, goal, radius }` - the sample set and geometry.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            points?: Array<[number, number]>;
            start?: [number, number];
            goal?: [number, number];
            radius?: number;
        } | null) ?? {};
    const rawPoints = task.points ?? [
        [2, 1],
        [3, 2],
        [4, 1],
        [5, 3],
        [6, 2],
        [7, 4],
        [8, 3],
        [9, 5],
        [6, 6],
        [4, 5],
        [2, 4],
        [3, 6],
        [7, 7],
        [8, 8],
    ];
    const start = task.start ?? [0, 0];
    const goal = task.goal ?? [10, 10];
    const radius = task.radius ?? 3.5;

    const points: Point[] = [
        ...rawPoints.map(([x, y], id) => ({ id, x, y })),
        { id: rawPoints.length, x: start[0], y: start[1] },
        { id: rawPoints.length + 1, x: goal[0], y: goal[1] },
    ];
    const startId = rawPoints.length;
    const goalId = rawPoints.length + 1;
    const sampleCount = rawPoints.length;
    const batchSize = 4;

    const distance = (a: number, b: number): number => {
        const p = points[a];
        const q = points[b];
        if (!p || !q) {
            return Infinity;
        }
        return Math.hypot(p.x - q.x, p.y - q.y);
    };

    const neighbors: number[][] = points.map((p) =>
        points
            .filter((q) => q.id !== p.id && Math.hypot(p.x - q.x, p.y - q.y) <= radius)
            .map((q) => q.id)
            .sort((a, b) => a - b),
    );

    const heuristic = (id: number): number => distance(id, goalId);

    const g = new Array<number>(points.length).fill(Infinity);
    const parent = new Array<number>(points.length).fill(-1);
    const inTree = new Array<boolean>(points.length).fill(false);
    g[startId] = 0;
    inTree[startId] = true;

    const edgeQueue = new MinHeap<{ v: number; u: number }>();
    const vertexQueue = new MinHeap<number>();
    let serial = 0;

    let batchEnd = Math.min(batchSize, sampleCount);
    const available = (id: number): boolean =>
        id === startId || id === goalId || id < batchEnd;

    let solution = Infinity;
    let expanded = 0;
    let pruned = 0;
    let current: { v: number; u: number } | null = null;
    let step = 0;

    const pushEdges = (v: number): void => {
        for (const u of neighbors[v] ?? []) {
            if (!available(u)) {
                continue;
            }
            const cand = (g[v] ?? Infinity) + distance(v, u);
            if (cand + heuristic(u) >= solution) {
                continue;
            }
            if (!inTree[u] || cand < (g[u] ?? Infinity)) {
                edgeQueue.push(cand + heuristic(u), serial, { v, u });
                serial += 1;
            }
        }
    };

    const pushVertex = (v: number): void => {
        vertexQueue.push((g[v] ?? Infinity) + heuristic(v), serial, v);
        serial += 1;
    };

    const treeEdges = (): VisualEdge[] => {
        const edges: VisualEdge[] = [];
        for (let id = 0; id < points.length; id += 1) {
            const p = parent[id];
            if (inTree[id] && p !== undefined && p >= 0) {
                edges.push({
                    id: `e-${p}-${id}`,
                    sourceId: `p-${p}`,
                    targetId: `p-${id}`,
                    label: "",
                    state: "sorted",
                    directed: false,
                });
            }
        }
        if (current && !edges.some((edge) => edge.id === `e-${current?.v}-${current?.u}`)) {
            edges.push({
                id: `e-${current.v}-${current.u}`,
                sourceId: `p-${current.v}`,
                targetId: `p-${current.u}`,
                label: "",
                state: "comparing",
                directed: false,
            });
        }
        return edges;
    };

    const frame = (line: number, description: string): VisualFrame => {
        const entities: VisualEntity[] = points.map((point) => ({
            id: `p-${point.id}`,
            type: "node" as const,
            label: String(point.id),
            value: `${point.x},${point.y}`,
            state:
                current && (current.v === point.id || current.u === point.id)
                    ? ("comparing" as const)
                    : inTree[point.id]
                      ? ("visited" as const)
                      : available(point.id)
                        ? ("unvisited" as const)
                        : ("idle" as const),
            x: point.x,
            y: point.y,
            width: 0,
            height: 0,
            metadata: { sample: point.id, x: point.x, y: point.y },
        }));
        return {
            stepNumber: step,
            entities,
            edges: treeEdges(),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                solution: Number.isFinite(solution) ? solution : -1,
                expanded,
                pruned,
                batch: batchEnd,
            },
        };
    };

    // Frame 0: the start is the whole tree.
    yield frame(0, `BIT* starts with only the start point in the tree (g = 0).`);
    step += 1;

    yield frame(1, `First batch of ${batchEnd} sample(s) becomes available.`);
    step += 1;

    pushEdges(startId);
    pushVertex(startId);

    yield frame(2, "Enter the search loop: edges and vertices are both queued.");
    step += 1;

    for (;;) {
        // Prune entries that cannot improve the current solution.
        let prunedNow = 0;
        while (edgeQueue.size > 0 && edgeQueue.peekKey() >= solution) {
            edgeQueue.pop();
            prunedNow += 1;
        }
        while (vertexQueue.size > 0 && vertexQueue.peekKey() >= solution) {
            vertexQueue.pop();
            prunedNow += 1;
        }
        if (prunedNow > 0) {
            pruned += prunedNow;
            yield frame(6, `Pruned ${prunedNow} entr(ies) that cannot beat ${solution.toFixed(3)}.`);
            step += 1;
        }

        if (edgeQueue.size === 0 && vertexQueue.size === 0) {
            if (batchEnd < sampleCount) {
                batchEnd = Math.min(batchEnd + batchSize, sampleCount);
                yield frame(7, `Queues empty - next batch makes ${batchEnd} sample(s) available.`);
                step += 1;
                for (let id = 0; id < points.length; id += 1) {
                    if (inTree[id]) {
                        pushVertex(id);
                        pushEdges(id);
                    }
                }
                continue;
            }
            yield frame(8, "No batches remain and both queues are empty - stopping.");
            step += 1;
            break;
        }

        const useEdge =
            edgeQueue.size > 0 &&
            (vertexQueue.size === 0 || edgeQueue.peekKey() <= vertexQueue.peekKey());

        if (useEdge) {
            const entry = edgeQueue.pop();
            if (!entry) {
                continue;
            }
            const { v, u } = entry;
            current = { v, u };
            yield frame(3, `Best edge is ${v} -> ${u}; it is cheaper than the best vertex.`);
            step += 1;

            const cand = (g[v] ?? Infinity) + distance(v, u);
            if (cand + heuristic(u) < solution && (!inTree[u] || cand < (g[u] ?? Infinity))) {
                g[u] = cand;
                parent[u] = v;
                if (!inTree[u]) {
                    inTree[u] = true;
                }
                expanded += 1;
                yield frame(4, `Relax ${v} -> ${u}: g(${u}) improves to ${cand.toFixed(3)}.`);
                step += 1;
                pushVertex(u);
                pushEdges(u);
                if (u === goalId && cand < solution) {
                    solution = cand;
                    yield frame(4, `Goal reached - current solution ${solution.toFixed(3)}.`);
                    step += 1;
                }
            }
        } else {
            const v = vertexQueue.pop();
            if (v === undefined) {
                continue;
            }
            current = null;
            yield frame(5, `Expanding vertex ${v} (g + h = ${((g[v] ?? Infinity) + heuristic(v)).toFixed(3)}).`);
            step += 1;
            pushEdges(v);
        }
    }

    current = null;
    const path: number[] = [];
    if (Number.isFinite(solution)) {
        let cursor = goalId;
        while (cursor !== -1 && cursor !== startId) {
            path.push(cursor);
            cursor = parent[cursor] ?? -1;
        }
        path.push(startId);
        path.reverse();
    }

    yield {
        ...frame(
            9,
            Number.isFinite(solution)
                ? `Best path ${path.join(" -> ")} with cost ${solution.toFixed(3)}.`
                : "The goal is unreachable in the sampled graph.",
        ),
        edges: [
            ...treeEdges(),
            ...path.slice(0, -1).map((from, index) => ({
                id: `path-${from}-${path[index + 1]}`,
                sourceId: `p-${from}`,
                targetId: `p-${path[index + 1]}`,
                label: "",
                state: "path" as const,
                directed: false,
            })),
        ],
        meta: {
            solution: Number.isFinite(solution) ? solution : -1,
            expanded,
            pruned,
            batch: batchEnd,
            path: path.join("→"),
        },
    };
}

/** The BIT* module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Grow a random geometric graph in batches and run a lazy A* over it. A tree rooted at the start holds the best distances found so far. Edges are queued with g(parent) + length + h(child), vertices with g + h. Always taking the cheaper entry focuses work where a solution could still improve, and pruning with the current best solution discards hopeless work. When a batch is exhausted, more samples arrive and the search continues on a denser graph.",
        invariants: [
            "g(v) is the cost of a path in the tree from the start to v.",
            "Every queued edge key is a lower bound on the cost of any path through that edge.",
            "The heuristic is the Euclidean distance to the goal, so h is admissible and consistent.",
            "The reported solution never increases.",
        ],
        correctness:
            "For any edge (v, u), g(v) + c(v, u) + h(u) is a lower bound on the cost of a path from the start through that edge, because g is an actual path cost and h never overestimates the remaining distance. Pruning entries at or above the best solution therefore cannot discard an improving path. Relaxation keeps the smallest tree distance, and when all entries are exhausted no cheaper path exists in the sampled graph, so the solution is optimal for that graph.",
        complexityRationale:
            "Each sample contributes edges only within the connection radius, and each edge is pushed a bounded number of times as g improves, so the work is O(E log V) on the examined part of the graph. The tree, queues, and sample arrays take O(V + E) space. More batches increase V, trading memory and time for a denser, better solution.",
        uses: [
            "Optimal motion planning in robotics",
            "Any-angle and high-dimensional path planning with sampling",
            "A bridge between A* and asymptotically optimal sampling planners",
        ],
        references: [
            "Gammell, Srinivasa, and Barfoot, \"Batch Informed Trees (BIT*): Sampling-based Optimal Planning via the Heuristically Guided Search of Implicit Random Geometric Graphs\", ICRA 2015",
            "Karaman and Frazzoli, \"Sampling-based Algorithms for Optimal Motion Planning\", IJRR 2011",
        ],
        workedExample:
            "On a 10 by 10 square with a connection radius of 3.5, the start at (0,0) connects first to nearby samples such as (2,1) and (3,2). Their g values are their path lengths, and the goal heuristic is the remaining Euclidean distance. An edge to (6,6) may look cheap for the parent but have a large h, so it waits behind a vertex expansion that is closer to the goal. After the last batch, no queued entry can beat the best solution and the path is the shortest one in the sampled graph.",
    },
    id: "bit-star",
    name: "Batch Informed Trees (BIT*)",
    category: "shortest-path",
    complexity: { time: "O(E log V)", space: "O(V + E)" },
    defaultInput: {
        points: [
            [2, 1],
            [3, 2],
            [4, 1],
            [5, 3],
            [6, 2],
            [7, 4],
            [8, 3],
            [9, 5],
            [6, 6],
            [4, 5],
            [2, 4],
            [3, 6],
            [7, 7],
            [8, 8],
        ],
        start: [0, 0],
        goal: [10, 10],
        radius: 3.5,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize the tree with the start and g(start) = 0",
        "make the first batch of samples available",
        "while an edge or vertex entry remains in the queues",
        "if the best edge is cheaper than the best vertex, take that edge",
        "relax it: if it improves g of its child, update parent and g",
        "otherwise take the best vertex and queue edges to its neighbors",
        "discard entries whose bound cannot beat the current solution",
        "when the queues empty, make the next batch available",
        "stop when no batch remains",
        "done: report the best path found to the goal",
    ],
};

export default module;
