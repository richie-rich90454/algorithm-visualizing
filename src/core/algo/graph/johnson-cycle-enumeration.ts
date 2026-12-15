/**
 * johnson-cycle-enumeration.ts – Johnson's Elementary Cycle Enumeration
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Johnson's algorithm lists every simple directed cycle of a digraph exactly
 * once. It fixes a start vertex s and explores only vertices numbered at least
 * s, so every cycle found is rooted at its smallest vertex. A blocked set and
 * a per-vertex blocked list cut off dead branches: when a vertex cannot reach
 * s, it is recorded in the lists of its successors so they are not retried
 * uselessly. Strongly connected components tell the search which vertices can
 * still participate, keeping the total work proportional to the output size.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((n + m)(c + 1)) – n vertices, m edges, c elementary cycles
 *   Space: O(n + m) for the stack, blocked lists, and adjacency
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices on the current search stack are ORANGE (path).
 *   - The vertex being entered or examined is YELLOW (comparing).
 *   - The edge under examination is BLUE (active); a reported cycle closes the
 *     stack back to the start.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface Task {
    graph?: Record<string, string[]>;
}

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B"],
    B: ["C", "E"],
    C: ["A", "D"],
    D: ["B"],
    E: ["A"],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const raw = task.graph ?? DEFAULT_GRAPH;

    const vertices: string[] = [];
    const seen = new Set<string>();
    for (const [source, neighbors] of Object.entries(raw)) {
        if (!seen.has(source)) {
            seen.add(source);
            vertices.push(source);
        }
        for (const target of Array.isArray(neighbors) ? neighbors : []) {
            if (typeof target === "string" && !seen.has(target)) {
                seen.add(target);
                vertices.push(target);
            }
        }
    }
    const present = new Set(vertices);
    const adjacency: Record<string, string[]> = {};
    for (const vertex of vertices) {
        adjacency[vertex] = (raw[vertex] ?? []).filter((target) => present.has(target));
    }
    const position = new Map(vertices.map((vertex, index) => [vertex, index]));

    const nodes = makeGraphNodes(vertices);
    const baseEdges = makeGraphEdges(adjacency);

    let step = 0;
    let cycles = 0;
    let start = "";
    let component = new Set<string>();
    const stack: string[] = [];
    const blocked = new Map<string, boolean>();
    const blockList = new Map<string, string[]>();

    const snap = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
        focus = "",
        focusEdge: [string, string] | null = null,
    ): VisualFrame => {
        const onStack = new Set(stack);
        const stackEdges = new Set<string>();
        for (let i = 0; i + 1 < stack.length; i += 1) {
            const a = stack[i] as string;
            const b = stack[i + 1] as string;
            stackEdges.add(`${a}|${b}`);
            stackEdges.add(`${b}|${a}`);
        }
        const entities = nodes.map((node) => {
            let state: EntityState = "unvisited";
            if (onStack.has(node.label)) {
                state = "path";
            }
            if (node.label === focus) {
                state = "comparing";
            }
            return { ...node, state, metadata: { ...node.metadata } };
        });
        const edges = baseEdges.map((edge) => {
            const a = edge.sourceId.slice(5);
            const b = edge.targetId.slice(5);
            let state: EntityState = "idle";
            if (stackEdges.has(`${a}|${b}`)) {
                state = "active";
            }
            if (focusEdge && ((focusEdge[0] === a && focusEdge[1] === b) || (focusEdge[0] === b && focusEdge[1] === a))) {
                state = "comparing";
            }
            return { ...edge, state };
        });
        const frame: VisualFrame = {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { cycles, ...meta },
        };
        return frame;
    };

    const sccs = (allowed: Set<string>): string[][] => {
        const index = new Map<string, number>();
        const low = new Map<string, number>();
        const onStack = new Set<string>();
        const localStack: string[] = [];
        const result: string[][] = [];
        let counter = 0;
        const connect = (v: string): void => {
            index.set(v, counter);
            low.set(v, counter);
            counter += 1;
            localStack.push(v);
            onStack.add(v);
            for (const w of adjacency[v] ?? []) {
                if (!allowed.has(w)) {
                    continue;
                }
                if (!index.has(w)) {
                    connect(w);
                    low.set(v, Math.min(low.get(v) ?? 0, low.get(w) ?? 0));
                } else if (onStack.has(w)) {
                    low.set(v, Math.min(low.get(v) ?? 0, index.get(w) ?? 0));
                }
            }
            if (low.get(v) === index.get(v)) {
                const members: string[] = [];
                let w = "";
                do {
                    w = localStack.pop() as string;
                    onStack.delete(w);
                    members.push(w);
                } while (w !== v);
                result.push(members);
            }
        };
        for (const v of [...allowed]) {
            if (!index.has(v)) {
                connect(v);
            }
        }
        return result;
    };

    const unblock = (u: string): void => {
        blocked.set(u, false);
        const list = blockList.get(u) ?? [];
        while (list.length > 0) {
            const w = list.pop() as string;
            if (blocked.get(w)) {
                unblock(w);
            }
        }
    };

    function* circuit(v: string): Generator<VisualFrame, boolean, unknown> {
        let reported = false;
        stack.push(v);
        blocked.set(v, true);
        yield snap(`Enter ${v}: push it on the stack and mark it blocked.`, 5, { stack: [...stack] }, v);

        for (const w of adjacency[v] ?? []) {
            if (!component.has(w)) {
                continue;
            }
            yield snap(`Examine edge ${v} -> ${w}.`, 6, { stack: [...stack] }, v, [v, w]);
            if (w === start) {
                cycles += 1;
                yield snap(
                    `The edge back to ${start} closes cycle ${[...stack, start].join(" -> ")}.`,
                    7,
                    { cycle: [...stack, start] },
                    v,
                    [v, w],
                );
                reported = true;
            } else if (!blocked.get(w)) {
                yield snap(`${w} is not blocked: recurse into it.`, 7, { stack: [...stack] }, w, [v, w]);
                const found = yield* circuit(w);
                if (found) {
                    reported = true;
                }
            }
        }

        if (reported) {
            unblock(v);
            yield snap(`A cycle was reported below ${v}: unblock ${v} and its blocked list.`, 8, { stack: [...stack] }, v);
        } else {
            for (const w of adjacency[v] ?? []) {
                if (!component.has(w)) {
                    continue;
                }
                const list = blockList.get(w);
                if (list && !list.includes(v)) {
                    list.push(v);
                }
            }
            yield snap(`No cycle below ${v}: add it to the blocked lists of its successors.`, 9, { stack: [...stack] }, v);
        }

        stack.pop();
        yield snap(`Pop ${v} and return ${reported}.`, 10, { stack: [...stack] }, v);
        return reported;
    }

    yield snap("Read the directed graph and its adjacency lists.", 0, { vertices: vertices.length });
    if (vertices.length === 0) {
        yield snap("The graph is empty: there are no cycles to report.", 11, { cycles: 0 });
        return;
    }

    let s = 0;
    while (s < vertices.length) {
        yield snap(`Outer iteration with s = ${s}.`, 1, { s, vertex: vertices[s] ?? "" });
        const allowed = new Set(vertices.filter((_vertex, index) => index >= s));
        const components = sccs(allowed);
        yield snap(
            `${components.length} strongly connected component(s) among ${allowed.size} vertex(es).`,
            2,
            { s, components: components.map((members) => members.join(",")) },
        );
        let best: string[] | null = null;
        let bestMin = Number.POSITIVE_INFINITY;
        for (const members of components) {
            const minimum = Math.min(...members.map((vertex) => position.get(vertex) ?? 0));
            if (minimum < bestMin) {
                bestMin = minimum;
                best = members;
            }
        }
        if (!best) {
            break;
        }
        s = bestMin;
        start = vertices[s] ?? "";
        component = new Set(best);
        yield snap(
            `Work on the component whose smallest vertex is ${start}.`,
            3,
            { s, start, component: [...component].join(",") },
            start,
        );
        blocked.clear();
        blockList.clear();
        for (const vertex of vertices) {
            blocked.set(vertex, false);
            blockList.set(vertex, []);
        }
        stack.length = 0;
        yield snap(`Run CIRCUIT(${start}) with every vertex unblocked.`, 4, { s, start }, start);
        yield* circuit(start);
        s += 1;
    }

    yield snap(
        `Every elementary cycle was reported once: ${cycles} cycle(s) in total.`,
        11,
        { cycles },
    );
}

const module: AlgorithmModule = {
    id: "johnson-cycle-enumeration",
    name: "Johnson's Elementary Cycles",
    category: "graph",
    complexity: { time: "O((n + m)(c + 1))", space: "O(n + m)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "read the directed graph G",
        "for s = 0 to n-1 in order:",
        "  restrict to vertices >= s and find strongly connected components",
        "  move s to the smallest vertex of the component with the smallest vertex",
        "  CIRCUIT(s) lists every elementary cycle whose smallest vertex is s",
        "CIRCUIT(v): push v and mark it blocked",
        "  for each neighbor w of v with w >= s:",
        "    w = s: report the stack; w not blocked: recurse on CIRCUIT(w)",
        "  if a cycle was reported below v: unblock v and its blocked list",
        "  else: add v to the blocked list of each neighbor",
        "  pop v and return whether a cycle was reported",
        "done: every elementary cycle was reported exactly once",
    ],
    education: {
        intuition:
            "Every cycle has a unique smallest vertex, so the search can root each cycle at that vertex and explore only larger vertices. A depth-first stack then represents a simple path from the root. The blocked mechanism is the key trick: once a vertex is known to be unable to close a cycle back to the root, it is remembered in the blocked lists of its successors, so later visits skip it instead of repeating the same dead exploration.",
        invariants: [
            "The stack holds a simple path starting at s, the smallest vertex of the current component.",
            "A vertex stays blocked only while it might still lead back to s.",
            "Every reported cycle starts and ends at s and is simple.",
        ],
        correctness:
            "Within one iteration, CIRCUIT(s) performs a depth-first search over the component and reports exactly the simple cycles through s. Blocking prunes a vertex only after every path from it back to s has been explored without success, and unblocking re-enables it as soon as one of its descendants closes a cycle, so no cycle is missed. Because the component is chosen to contain the smallest remaining vertex and the search never uses smaller vertices, each cycle is reported at the iteration where its smallest vertex is s, exactly once. Incrementing s afterward preserves that argument by induction over vertices.",
        complexityRationale:
            "Each vertex is blocked and unblocked a number of times bounded by its incident edges, and the blocked-list bookkeeping costs O(n + m) per phase; the standard amortized analysis gives O((n + m)(c + 1)) over all cycles c. The stack, blocked flags, and lists hold O(n + m) items.",
        uses: [
            "Feedback set and deadlock analysis in concurrent systems",
            "Enumerating circuits in network and biological interaction graphs",
            "Basis selection for cycle spaces in algebraic graph theory",
        ],
        references: [
            "Johnson, Finding all the elementary circuits of a directed graph, SIAM Journal on Computing, 1975",
            "Tiernan, An efficient search algorithm to find the elementary circuits of a graph, Communications of the ACM, 1970",
            "Tarjan, Depth-first search and linear graph algorithms, SIAM Journal on Computing, 1972",
        ],
        workedExample:
            "On A -> B -> C -> A with B -> D -> B, the first phase has s = A and reports A-B-C-A. The second phase restarts with s = B and reports B-D-B. If B could also reach A but never return to B, the blocked lists would stop the search from retrying those edges.",
    },
};

export default module;
