/**
 * tremaux-traversal.ts - Tremaux Maze Traversal
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Tremaux's algorithm explores a maze by marking passages. A passage taken for
 * the first time is marked once; a passage walked in both directions is marked
 * twice. At each junction the walker takes an unmarked passage if one exists,
 * otherwise follows a once-marked passage back, and never enters a passage
 * marked twice. The process is a depth-first search with an explicit record of
 * how often each corridor was used, and it always escapes a finite maze.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) - every passage is taken at most twice
 *   Space: O(V + E) for the stack, visited set, and edge marks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current junction is YELLOW (active).
 *   - Passages marked once are BLUE (comparing).
 *   - Passages marked twice are GREEN (path) and are never entered again.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every edge is examined at most twice in each direction.
 *   - The walk visits every vertex reachable from the entrance.
 *   - Backtracking always follows the edge that led to the current vertex.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Task {
    vertices?: Array<string | number>;
    edges?: Array<[string | number, string | number]>;
    start?: string | number;
}

const DEFAULT_VERTICES = [0, 1, 2, 3, 4, 5];
const DEFAULT_EDGES: Array<[number, number]> = [
    [0, 1],
    [1, 2],
    [2, 0],
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 3],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const vertices = [
        ...new Set((task.vertices ?? DEFAULT_VERTICES).map((value) => String(value))),
    ];
    const present = new Set(vertices);
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const [a, b] of task.edges ?? DEFAULT_EDGES) {
        const u = String(a);
        const v = String(b);
        if (u === v || !present.has(u) || !present.has(v)) {
            continue;
        }
        const key = u < v ? `${u}|${v}` : `${v}|${u}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        edges.push([u, v]);
    }

    const adjacency = new Map<string, string[]>(vertices.map((vertex) => [vertex, []]));
    const displayId = new Map<string, string>();
    for (const [u, v] of edges) {
        adjacency.get(u)?.push(v);
        adjacency.get(v)?.push(u);
        displayId.set(u < v ? `${u}|${v}` : `${v}|${u}`, `edge-${u}-${v}`);
    }

    const start = present.has(String(task.start)) ? String(task.start) : (vertices[0] ?? "0");
    const marks = new Map<string, number>();
    for (const [u, v] of edges) {
        marks.set(u < v ? `${u}|${v}` : `${v}|${u}`, 0);
    }
    const visited = new Set<string>([start]);
    const parent = new Map<string, string | null>([[start, null]]);
    const stack: Array<{ vertex: string; next: number }> = [{ vertex: start, next: 0 }];
    let step = 0;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        const current =
            stack.length > 0 ? (stack[stack.length - 1] as { vertex: string }).vertex : start;
        const entities: VisualEntity[] = vertices.map((vertex) => {
            let state: EntityState = "unvisited";
            if (vertex === current) {
                state = "active";
            } else if (visited.has(vertex)) {
                state = "visited";
            }
            return {
                id: `node-${vertex}`,
                type: "node" as const,
                label: vertex,
                value: vertex,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { label: vertex },
            };
        });
        const visualEdges: VisualEdge[] = edges.map(([u, v]) => {
            const mark = marks.get(u < v ? `${u}|${v}` : `${v}|${u}`) ?? 0;
            return {
                id: `edge-${u}-${v}`,
                sourceId: `node-${u}`,
                targetId: `node-${v}`,
                label: mark === 0 ? "" : String(mark),
                state: mark === 2 ? "path" : mark === 1 ? "comparing" : "idle",
                directed: false,
            };
        });
        const markTable: Record<string, number> = {};
        for (const [key, value] of marks) {
            markTable[displayId.get(key) ?? key] = value;
        }
        return {
            stepNumber: step++,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: { ...meta, current, visited: [...visited], marks: markTable },
        };
    };

    yield snapshot(`Enter the maze at ${start} and mark it visited.`, 0, { start });

    while (stack.length > 0) {
        const top = stack[stack.length - 1] as { vertex: string; next: number };
        const u = top.vertex;
        const neighbors = adjacency.get(u) ?? [];
        if (top.next === 0) {
            yield snapshot(`At junction ${u}, scan its passages for an unmarked one.`, 1, {
                vertex: u,
            });
        }
        if (top.next >= neighbors.length) {
            stack.pop();
            const p = parent.get(u) ?? null;
            if (p !== null) {
                const key = u < p ? `${u}|${p}` : `${p}|${u}`;
                marks.set(key, 2);
                yield snapshot(
                    `No way forward from ${u}; return to ${p} and mark ${u}-${p} twice.`,
                    4,
                    {
                        from: u,
                        to: p,
                    },
                );
            }
            continue;
        }

        const v = neighbors[top.next] as string;
        top.next += 1;
        const key = u < v ? `${u}|${v}` : `${v}|${u}`;
        const mark = marks.get(key) ?? 0;

        if (mark === 2) {
            yield snapshot(`Passage ${u}-${v} is marked twice; never take it again.`, 5, {
                from: u,
                to: v,
            });
            continue;
        }
        if (!visited.has(v)) {
            marks.set(key, 1);
            yield snapshot(`Take the unmarked passage ${u}-${v} and mark it once.`, 2, {
                from: u,
                to: v,
            });
            visited.add(v);
            parent.set(v, u);
            stack.push({ vertex: v, next: 0 });
            yield snapshot(`Arrive at ${v}, a new junction; mark it visited.`, 3, { vertex: v });
        } else if (v !== (parent.get(u) ?? null)) {
            marks.set(key, 2);
            yield snapshot(
                `${u}-${v} leads back to a visited junction; mark it twice and skip it.`,
                5,
                {
                    from: u,
                    to: v,
                },
            );
        }
    }

    yield snapshot(`The maze is exhausted; ${visited.size} junction(s) were reached.`, 6, {
        reached: visited.size,
    });
}

const module: AlgorithmModule = {
    id: "tremaux-traversal",
    name: "Tremaux Maze Traversal",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES, start: 0 },
    visualType: "graph",
    run,
    pseudocode: [
        "enter the maze, mark the entrance visited",
        "at the current junction, scan for an unmarked passage",
        "if one exists, take it and mark it once",
        "if it reaches a new junction, move there and mark it visited",
        "if no passage remains, go back and mark that passage twice",
        "never take a passage that is already marked twice",
        "done: the traced route reaches every junction",
    ],
    education: {
        intuition:
            "Imagine walking a hedge maze with chalk. You chalk a corridor the first time you use it, and chalk it again when you come back the other way. A corridor with two marks is useless, a corridor with one mark is the way home, and an unmarked corridor is unexplored. Always preferring the unexplored corridor pushes you as deep as possible, and the double marks guarantee that you never waste time on the same dead end twice.",
        invariants: [
            "Every vertex on the stack is reachable from the entrance through once-marked edges.",
            "A passage is marked twice only after both directions have been walked.",
            "The stack holds exactly the current route from the entrance to the walker.",
        ],
        correctness:
            "The walker only moves to an unvisited vertex through an unmarked edge, so it never revisits a vertex through a fresh path. When it is stuck, every incident passage is either the parent edge or marked twice, so popping returns along the parent edge and that edge is retired. Since each edge is retired after being walked both ways and each vertex is pushed at most once, the process terminates. Every vertex reachable from the entrance is eventually pushed because the walker only stops exploring a branch when all of its passages are exhausted.",
        complexityRationale:
            "Each vertex is pushed once and popped once, and each edge is inspected at most twice from each endpoint before it is marked twice. The stack, visited set, and mark table therefore hold O(V + E) total work and space.",
        uses: [
            "Teaching graph search with explicit edge marking",
            "Maze solving on a grid or a graph of corridors",
            "A concrete model of depth-first search used in robotics",
        ],
        references: [
            "E. Lucas, Recreations Mathematiques, Volume I, Gauthier-Villars, 1891 (Tremaux's maze method)",
            "R. Sedgewick and K. Wayne, Algorithms, 4th edition, Addison-Wesley, 2011 (depth-first search)",
            "T. H. Cormen, C. E. Leiserson, R. L. Rivest, and C. Stein, Introduction to Algorithms, 4th edition, MIT Press, 2022",
        ],
        workedExample:
            "In a square 0-1-2-3-0 with a diagonal 0-2, starting at 0 the walker takes 0-1, then 1-2, then tries 2-0. Since 0 is visited and is not 2's parent, 2-0 is marked twice. Back at 2 the walker takes 2-3, then 3-0 is also a back edge and is marked twice. With nothing left, it backs out marking 2-3, 1-2, and 0-1 twice, ending with every passage retired.",
    },
};

export default module;
