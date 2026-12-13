/**
 * parallel-dfs.ts - Parallel Depth-First Search With a Shared Stack
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Depth-first search explores one branch as far as possible before backing up.
 * To run it in parallel, several workers share one stack of pending vertices:
 * a worker atomically pops the top vertex, and if nobody has visited it yet it
 * marks it and pushes its neighbors. Visited marks make the work idempotent,
 * so duplicated vertices on the stack are simply dropped. The set of visited
 * vertices does not depend on the interleaving, even though the visit order
 * does.
 *
 * This is a deterministic interleaving simulation with an explicit round-robin
 * worker schedule. It does not model memory contention, cache effects, or a
 * work-stealing scheduler.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) total work
 *   Space: O(V + E) for the stack and visited marks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row zero shows each vertex and whether it has been visited.
 *   - Row one shows each worker and the vertex it is handling.
 *   - Row two shows the shared stack from the bottom up.
 *   - The active worker and vertex are yellow; visited vertices are green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface DfsInput {
    vertices?: number;
    edges?: number[][];
    workers?: number;
    source?: number;
}

function makeCells(
    visited: boolean[],
    order: number[],
    stack: number[],
    workers: number[],
    activeWorker: number,
    activeVertex: number,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const cols = Math.max(visited.length, workers.length, stack.length, 1);
    for (let v = 0; v < visited.length; v += 1) {
        const position = order.indexOf(v);
        const state: EntityState = v === activeVertex ? "comparing" : visited[v] ? "sorted" : "idle";
        entities.push({
            id: `cell-0-${v}`,
            type: "cell",
            label: `v${v}:${visited[v] ? (position >= 0 ? position : 1) : 0}`,
            value: visited[v] ? 1 : 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: v, vertex: v, visited: visited[v] ? 1 : 0 },
        });
    }
    for (let w = 0; w < workers.length; w += 1) {
        const current = workers[w] ?? -1;
        entities.push({
            id: `cell-1-${w}`,
            type: "cell",
            label: `W${w}:${current >= 0 ? current : "idle"}`,
            value: current,
            state: w === activeWorker ? "comparing" : current >= 0 ? "active" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: w, worker: w, current },
        });
    }
    for (let i = 0; i < cols; i += 1) {
        const value = stack[i];
        entities.push({
            id: `cell-2-${i}`,
            type: "cell",
            label: value === undefined ? "st:-" : `st:${value}`,
            value: value ?? -1,
            state: value === undefined ? "idle" : i === stack.length - 1 ? "active" : "visited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 2, col: i, stackIndex: i, value: value ?? -1 },
        });
    }
    return entities;
}

/** The parallel depth-first search generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as DfsInput | null) ?? {};
    const vertices = Math.max(2, Math.min(10, Math.floor(Number(task.vertices ?? 6)) || 6));
    const workers = Math.max(1, Math.min(4, Math.floor(Number(task.workers ?? 2)) || 2));
    const source = Math.max(0, Math.min(vertices - 1, Math.floor(Number(task.source ?? 0)) || 0));
    const adjacency: number[][] = Array.from({ length: vertices }, () => []);
    const rawEdges = Array.isArray(task.edges)
        ? task.edges
        : [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [4, 5]];
    for (const edge of rawEdges) {
        if (!Array.isArray(edge) || edge.length < 2) continue;
        const u = Math.floor(Number(edge[0]));
        const v = Math.floor(Number(edge[1]));
        if (!Number.isInteger(u) || !Number.isInteger(v)) continue;
        if (u < 0 || v < 0 || u >= vertices || v >= vertices || u === v) continue;
        adjacency[u]!.push(v);
        adjacency[v]!.push(u);
    }
    for (const neighbors of adjacency) {
        neighbors.sort((a, b) => a - b);
    }

    const visited = new Array<boolean>(vertices).fill(false);
    const order: number[] = [];
    const stack: number[] = [source];
    const workerCurrent = new Array<number>(workers).fill(-1);
    let step = 0;

    const emit = (
        description: string,
        codeLine: number,
        activeWorker: number,
        activeVertex: number,
    ) => ({
        stepNumber: step++,
        entities: makeCells(visited, order, stack, workerCurrent, activeWorker, activeVertex),
        edges: [],
        description,
        codeLineNumber: codeLine,
        layout: "grid" as const,
        meta: {
            rows: 3,
            cols: Math.max(vertices, workers, stack.length, 1),
            vertices,
            workers,
            stack: [...stack],
            visited: visited.map((value) => (value ? 1 : 0)),
            order: [...order],
            source,
            activeWorker,
            activeVertex,
        },
    });

    yield emit(
        `Build the adjacency list for ${vertices} vertices and push the source ${source}.`,
        0,
        -1,
        -1,
    );
    yield emit("Every vertex starts unvisited; the shared stack holds only the source.", 1, -1, -1);

    let worker = 0;
    while (stack.length > 0) {
        const vertex = stack.pop() as number;
        workerCurrent[worker] = vertex;
        yield emit(`Worker ${worker} pops vertex ${vertex} from the shared stack.`, 3, worker, vertex);

        if (visited[vertex]) {
            yield emit(`Vertex ${vertex} was already visited, so worker ${worker} drops it.`, 4, worker, vertex);
        } else {
            visited[vertex] = true;
            order.push(vertex);
            for (let i = (adjacency[vertex]?.length ?? 0) - 1; i >= 0; i -= 1) {
                const neighbor = adjacency[vertex]![i]!;
                if (!visited[neighbor]) {
                    stack.push(neighbor);
                }
            }
            yield emit(
                `Worker ${worker} marks ${vertex} visited and pushes its unvisited neighbors.`,
                5,
                worker,
                vertex,
            );
        }
        workerCurrent[worker] = -1;
        worker = (worker + 1) % workers;
    }

    yield emit("The shared stack is empty, so the while loop ends.", 2, -1, -1);
    yield emit("All reachable work has been drained.", 6, -1, -1);
    yield emit(
        `Visit order [${order.join(", ")}] covers ${order.length} of ${vertices} vertices.`,
        7,
        -1,
        -1,
    );
}

/** The parallel depth-first search module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Give every worker the same pile of pending vertices and let them take from the top. A worker that grabs a vertex already visited has lost a harmless race and throws it away; otherwise it claims the vertex and adds its neighbors to the pile. The pile is shared, so one worker's discoveries immediately become another worker's work, and the final visited set is the whole reachable component no matter who runs first.",
        invariants: [
            "A vertex is marked visited exactly once, at the moment a worker claims it.",
            "Every vertex pushed onto the stack is a neighbor of a visited vertex.",
            "When the stack is empty every reachable vertex has been visited.",
        ],
        correctness:
            "The stack starts with the source. Whenever a vertex is marked, all of its unvisited neighbors are pushed, so any path out of the visited set eventually appears on the stack. Duplicates are harmless because the visited test is done after the pop. If some reachable vertex were never visited, take the first unvisited vertex on a path from the source; its predecessor is visited, so it was pushed and could only leave the stack by being popped, at which point it would have been marked. Hence the stack emptying means every reachable vertex is visited.",
        complexityRationale:
            "Each vertex is marked once and each adjacency entry is scanned once when its vertex is marked, so the total work is O(V + E) regardless of the interleaving. The stack can hold at most O(E) duplicate entries and the visited array is O(V), giving O(V + E) space.",
        uses: [
            "Parallel graph traversal on shared-memory machines",
            "Cycle detection and reachability in build graphs",
            "A teaching model for idempotent parallel work with a shared stack",
        ],
        references: [
            "Reif, Depth-First Search is Inherently Sequential, 1985",
            "Herlihy and Shavit, The Art of Multiprocessor Programming, Chapter 16",
            "Aggarwal and Anderson, A Random NC Algorithm for Depth First Search, 1988",
        ],
        workedExample:
            "On a path 0-1-2 with two workers, the stack starts as [0]. Worker 0 pops 0, marks it, and pushes 1. Worker 1 pops 1, marks it, and pushes 2. Worker 0 pops 2 and marks it. The order depends on the schedule, but the visited set is always {0, 1, 2}.",
    },
    id: "parallel-dfs",
    name: "Parallel Depth-First Search",
    category: "parallel-distributed",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: {
        vertices: 6,
        edges: [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [4, 5]],
        workers: 2,
        source: 0,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "build the adjacency list and push the source onto a shared stack",
        "mark every vertex unvisited",
        "while the shared stack is not empty",
        "a worker atomically pops the top vertex",
        "if it is already visited, drop it",
        "otherwise mark it visited and push its unvisited neighbors",
        "stop when the stack is empty",
        "done: the visit order is a valid depth-first order of the component",
    ],
};

export default module;
