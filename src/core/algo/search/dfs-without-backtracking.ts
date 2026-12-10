/**
 * dfs-without-backtracking.ts - Depth-First Search Without Backtracking
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * This is depth-first search with one rule removed: once it moves to a
 * neighbor it never returns to the previous vertex. It keeps walking down the
 * first unvisited neighbor it sees, and when it reaches a dead end it simply
 * stops. That is enough to walk a single root-to-leaf path, but it is not
 * enough to search a graph: the goal may sit in a branch the walk abandoned.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) worst case, but only one path is ever explored
 *   Space: O(V + E) for the visited set, the path, and the drawn graph
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices on the committed path are BLUE (path).
 *   - The current vertex is YELLOW (comparing).
 *   - A dead end turns RED (error) because the walk cannot leave it.
 *   - Vertices that were never entered stay GRAY (unvisited).
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "../graph/graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, string[]>;
            start?: string;
            goal?: string;
        } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "C"],
        B: ["D"],
        C: ["E"],
        D: [],
        E: [],
    };
    const labels = [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])];
    const start = task.start && labels.includes(task.start) ? task.start : (labels[0] ?? "A");
    const goal =
        task.goal && labels.includes(task.goal) ? task.goal : (labels[labels.length - 1] ?? start);

    const nodes = makeGraphNodes(labels.length > 0 ? labels : [start]);
    const edges = makeGraphEdges(adjacency);
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const setNode = (label: string, state: EntityState): void => {
        const node = byId.get(`node-${label}`);
        if (node) node.state = state;
    };
    const setEdge = (from: string, to: string, state: EntityState): void => {
        const edge = edges.find(
            (e) => e.sourceId === `node-${from}` && e.targetId === `node-${to}`,
        );
        if (edge) edge.state = state;
    };
    const reset = (): void => {
        for (const node of nodes) node.state = "unvisited";
        for (const edge of edges) edge.state = "idle";
    };

    let step = 0;
    const snap = (
        line: number,
        description: string,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph" as const,
        meta,
    });

    const visited = new Set<string>([start]);
    const path: string[] = [start];

    reset();
    setNode(start, "comparing");
    yield snap(0, `Committed DFS from ${start} toward ${goal}: enter ${start}, never back up.`, {
        path: path.join("->"),
    });
    step += 1;

    while (path.length > 0) {
        const top = path[path.length - 1] as string;
        if (top === goal) break;

        reset();
        for (const vertex of path) setNode(vertex, vertex === top ? "comparing" : "path");
        for (let i = 0; i + 1 < path.length; i += 1) {
            setEdge(path[i] as string, path[i + 1] as string, "path");
        }
        yield snap(1, `At ${top}; the committed path is ${path.join("->")}.`, {
            path: path.join("->"),
        });
        step += 1;

        const next = (adjacency[top] ?? []).find((neighbor) => !visited.has(neighbor));
        if (next === undefined) {
            reset();
            for (const vertex of path) setNode(vertex, "path");
            setNode(top, "error");
            yield snap(
                3,
                `${top} has no unvisited neighbor, so the search stops instead of backing up.`,
                {
                    path: path.join("->"),
                    stuckAt: top,
                },
            );
            step += 1;
            break;
        }

        reset();
        for (const vertex of path) setNode(vertex, vertex === top ? "comparing" : "path");
        setNode(next, "highlight");
        yield snap(2, `The first unvisited neighbor of ${top} is ${next}; commit to it.`, {
            from: top,
            to: next,
        });
        step += 1;

        visited.add(next);
        path.push(next);
        reset();
        for (let i = 0; i < path.length; i += 1) {
            const vertex = path[i] as string;
            setNode(vertex, i === path.length - 1 ? "comparing" : "path");
            if (i > 0) setEdge(path[i - 1] as string, vertex, "path");
        }
        yield snap(4, `Moved to ${next}; the path is now ${path.join("->")}.`, {
            path: path.join("->"),
            visited: visited.size,
        });
        step += 1;
    }

    const reached = path[path.length - 1] === goal;
    reset();
    for (const vertex of path) setNode(vertex, "path");
    if (reached) setNode(goal, "sorted");
    yield snap(
        5,
        reached
            ? `Done: the goal ${goal} happened to lie on the committed path ${path.join("->")}.`
            : `Done: the walk ended at ${path[path.length - 1]} and never reached ${goal}; a complete search needs backtracking.`,
        { path: path.join("->"), reached, visited: visited.size },
    );
}

const module: AlgorithmModule = {
    id: "dfs-without-backtracking",
    name: "DFS Without Backtracking",
    category: "searching",
    complexity: { time: "O(V + E) worst, one path explored", space: "O(V + E)" },
    defaultInput: {
        graph: { A: ["B", "C"], B: ["D"], C: ["E"], D: [], E: [] },
        start: "A",
        goal: "E",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "mark start visited and push it on the path",
        "while the path is nonempty and its top is not the goal",
        "pick the first unvisited neighbor of the top",
        "if there is no such neighbor, stop: there is no backtracking",
        "mark the neighbor visited and push it",
        "done: report whether the goal lies on the committed path",
    ],
    education: {
        intuition:
            "Ordinary depth-first search dives down one branch, then returns to the last vertex with unexplored neighbors. Removing that return makes the walk a one-way commit: it follows the first available edge until it hits a dead end and then has nowhere to go. The goal is found only if it happens to sit on that single path.",
        invariants: [
            "The path holds distinct vertices, each visited exactly once.",
            "Vertices never leave the path, because the algorithm never backtracks.",
            "The visited set only grows, so the walk terminates even on a graph with cycles.",
        ],
        correctness:
            "Each move follows a real edge to a vertex that was not visited before, so the path is a valid simple walk. If the goal is on the path, the final check reports it. If the goal is elsewhere, the walk cannot return to the junction it skipped, so it reports failure even though a path may exist: the algorithm is sound for the path it commits to but incomplete for the graph.",
        complexityRationale:
            "Each vertex enters the path at most once and each adjacency list is scanned at most once per path vertex, so the total work is bounded by O(V + E). The path, visited set, and drawn graph each use O(V + E) space. The worst case is not reached in practice because only one branch is explored.",
        uses: [
            "Showing why backtracking is required for complete search",
            "Walking a single chain such as a dependency or file directory",
            "A cautionary baseline when comparing against full DFS",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 22",
            "Moore and Mertens, The Nature of Computation, on search completeness",
        ],
        workedExample:
            "On A to B, C and B to D and C to E with goal E, the walk starts at A, commits to B, then D, and stops at the dead end D. It never reaches E even though A to C to E exists. With backtracking, the search would return to A and find E.",
    },
};

export default module;
