/**
 * vertex-arboricity.ts - Vertex Arboricity
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The vertex arboricity a(G) is the smallest number of colors needed to color
 * the vertices so that every color class induces a forest. Equivalently, it is
 * the minimum number of acyclic parts in a vertex partition. A greedy pass
 * gives an upper bound, and an exact backtracking search from a lower bound
 * proves the optimum. A triangle already forces two colors because one color
 * class cannot hold a cycle.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k^V * (V + E)) in the worst case for k colors and V vertices
 *   Space: O(V + E) for the adjacency and the color array
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices show their tentative color index as the label.
 *   - The vertex just assigned is PINK (highlight); rejected tries are RED.
 *   - The final frame shows the optimal forest partition.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface Input {
    edges?: Array<[string, string]>;
}

const FALLBACK: Array<[string, string]> = [
    ["A", "B"],
    ["A", "C"],
    ["A", "E"],
    ["A", "F"],
    ["B", "C"],
    ["B", "D"],
    ["B", "F"],
    ["C", "D"],
    ["C", "E"],
    ["D", "E"],
    ["D", "F"],
    ["E", "F"],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const rawEdges = Array.isArray(task.edges) && task.edges.length > 0 ? task.edges : FALLBACK;
    const pairs: Array<[string, string]> = [];
    const seen = new Set<string>();
    for (const entry of rawEdges) {
        if (!Array.isArray(entry) || typeof entry[0] !== "string" || typeof entry[1] !== "string")
            continue;
        const [a, b] = entry;
        if (a === b) continue;
        const key = [a, b].sort().join("|");
        if (seen.has(key)) continue;
        seen.add(key);
        pairs.push([a, b]);
    }
    const labels = [...new Set(pairs.flatMap(([a, b]) => [a, b]))].sort();
    if (labels.length === 0) labels.push("A");
    const index = new Map(labels.map((label, i) => [label, i]));
    const n = labels.length;
    const adjacency: number[][] = Array.from({ length: n }, () => []);
    for (const [a, b] of pairs) {
        const i = index.get(a) ?? 0;
        const j = index.get(b) ?? 0;
        adjacency[i]?.push(j);
        adjacency[j]?.push(i);
    }
    const simpleAdjacency: Record<string, string[]> = {};
    for (const label of labels) simpleAdjacency[label] = [];
    for (const [a, b] of pairs) {
        simpleAdjacency[a]?.push(b);
        simpleAdjacency[b]?.push(a);
    }
    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(simpleAdjacency);
    for (const edge of edges) edge.directed = false;
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    const clearStates = (): void => {
        for (const node of nodes) node.state = "unvisited";
        for (const edge of edges) edge.state = "idle";
    };
    const applyColors = (colors: number[]): void => {
        clearStates();
        for (let v = 0; v < n; v += 1) {
            const node = nodeById.get(`node-${labels[v]}`);
            const color = colors[v] ?? -1;
            if (node) {
                node.label = color >= 0 ? `c${color}` : "?";
                node.state = color >= 0 ? "visited" : "unvisited";
            }
        }
        for (const edge of edges) {
            const a = index.get(edge.sourceId.replace("node-", "")) ?? -1;
            const b = index.get(edge.targetId.replace("node-", "")) ?? -1;
            if (a >= 0 && b >= 0 && colors[a] === colors[b] && (colors[a] ?? -1) >= 0) {
                edge.state = "comparing";
            }
        }
    };

    let step = 0;
    const snap = (
        description: string,
        line: number,
        colors: number[],
        meta: Record<string, MetaValue>,
        flash: { vertex: number; state: EntityState } | null = null,
    ): VisualFrame => {
        applyColors(colors);
        if (flash) {
            const node = nodeById.get(`node-${labels[flash.vertex]}`);
            if (node) node.state = flash.state;
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    const empty = new Array<number>(n).fill(-1);
    yield snap(
        `Read ${pairs.length} edge(s) over ${n} vertex(s) and build the adjacency.`,
        0,
        empty,
        {
            vertices: n,
            edges: pairs.length,
        },
    );

    const isForest = (members: number[]): boolean => {
        if (members.length === 0) return true;
        const inSet = new Set(members);
        let edgeCount = 0;
        for (const v of members) {
            for (const w of adjacency[v] ?? []) {
                if (inSet.has(w) && v < w) edgeCount += 1;
            }
        }
        const visited = new Set<number>();
        let components = 0;
        for (const start of members) {
            if (visited.has(start)) continue;
            components += 1;
            const stack = [start];
            visited.add(start);
            while (stack.length > 0) {
                const v = stack.pop() as number;
                for (const w of adjacency[v] ?? []) {
                    if (inSet.has(w) && !visited.has(w)) {
                        visited.add(w);
                        stack.push(w);
                    }
                }
            }
        }
        return edgeCount === members.length - components;
    };

    const membersOf = (colors: number[], color: number, extra = -1): number[] => {
        const members: number[] = [];
        for (let v = 0; v < n; v += 1) {
            if (colors[v] === color || v === extra) members.push(v);
        }
        return members;
    };

    const forestNow = isForest(Array.from({ length: n }, (_, v) => v));
    const lower = forestNow ? 1 : 2;
    yield snap(
        forestNow
            ? "The whole graph is a forest, so one color already works."
            : "The graph contains a cycle, so one color is impossible; the lower bound is 2.",
        1,
        empty,
        { lower, forest: forestNow },
    );

    const greedy = new Array<number>(n).fill(-1);
    let greedyUsed = 0;
    for (let v = 0; v < n; v += 1) {
        let chosen = -1;
        for (let c = 0; c < greedyUsed; c += 1) {
            if (isForest(membersOf(greedy, c, v))) {
                chosen = c;
                break;
            }
        }
        if (chosen < 0) {
            chosen = greedyUsed;
            greedyUsed += 1;
        }
        greedy[v] = chosen;
        yield snap(
            `Greedy: vertex ${labels[v]} joins color ${chosen} without closing a cycle.`,
            2,
            greedy,
            { color: chosen, used: greedyUsed },
            { vertex: v, state: "highlight" },
        );
    }
    const upper = Math.max(1, greedyUsed);
    yield snap(
        `Greedy partition uses ${upper} forest color(s), giving an upper bound.`,
        2,
        greedy,
        {
            upper,
            used: upper,
        },
    );

    let tries = 0;
    // shortcut: the partition search is k^V, so cap the number of tries.
    const MAX_TRIES = 20000;
    let exhausted = false;
    const exactColors = new Array<number>(n).fill(-1);
    let solution: number[] | null = null;
    let provenK = upper;

    function* search(
        vertex: number,
        colors: number[],
        used: number,
        k: number,
    ): Generator<VisualFrame, number[] | null, unknown> {
        if (exhausted) return null;
        if (vertex === n) return colors.slice();
        const limit = Math.min(k, used + 1);
        for (let color = 0; color < limit; color += 1) {
            if (tries >= MAX_TRIES) {
                exhausted = true;
                return null;
            }
            colors[vertex] = color;
            tries += 1;
            if (isForest(membersOf(colors, color))) {
                yield snap(
                    `Try k=${k}: vertex ${labels[vertex]} in color ${color} keeps the class acyclic.`,
                    3,
                    colors,
                    { k, tries, vertex: labels[vertex] ?? "", color },
                    { vertex, state: "highlight" },
                );
                const result = yield* search(vertex + 1, colors, Math.max(used, color + 1), k);
                if (result) return result;
            } else {
                yield snap(
                    `Prune: putting ${labels[vertex]} in color ${color} closes a cycle.`,
                    4,
                    colors,
                    { k, tries, vertex: labels[vertex] ?? "", color },
                    { vertex, state: "error" },
                );
            }
            colors[vertex] = -1;
        }
        return null;
    }

    for (let k = lower; k <= upper; k += 1) {
        exactColors.fill(-1);
        yield snap(`Search with k=${k} colors.`, 3, exactColors, { k, tries });
        const found = yield* search(0, exactColors, 0, k);
        if (found) {
            solution = found;
            provenK = k;
            break;
        }
        if (exhausted) {
            yield snap(`Search budget exhausted while trying k=${k}.`, 4, exactColors, {
                k,
                tries,
            });
            break;
        }
        yield snap(`No valid partition with ${k} color(s); raise k.`, 4, exactColors, {
            k,
            tries,
            failed: true,
        });
    }

    const finalColors = solution ?? greedy;
    for (const node of nodes) node.state = "sorted";
    yield snap(
        `Done: ${exhausted && !solution ? "upper bound on the" : ""} vertex arboricity ${provenK}; partition ${finalColors.map((color, v) => `${labels[v]}=c${color}`).join(", ")}.`,
        5,
        finalColors,
        {
            arboricity: provenK,
            exact: !exhausted || solution !== null,
            colors: [...finalColors],
            tries,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A proper coloring forbids edges inside a color class, but a forest allows edges as long as they never close a cycle. Vertex arboricity therefore asks for the fewest pieces that are each cycle-free. Dense patches need more pieces, while a single triangle already rules out one piece.",
        invariants: [
            "Every color class is a forest, so its edge count equals its vertex count minus its number of components.",
            "A tentative assignment is rejected exactly when the new vertex joins two vertices already connected inside its color class.",
            "The search only considers colors up to one more than the colors already used, which removes symmetric duplicates.",
        ],
        correctness:
            "The greedy pass produces a valid partition, so the upper bound is feasible. The backtracking enumerates every partition with at most k colors up to color renaming, and it prunes only when a color class already contains a cycle, which can never be repaired by adding more vertices. Therefore the first k that admits a complete assignment is exactly the minimum, and the recorded partition witnesses it.",
        complexityRationale:
            "There are at most k to the V colorings, and each cycle check scans the vertices and edges of one color class, giving O(k^V (V + E)) worst-case time. The adjacency lists, the color array, and the recursion stack use O(V + E) space.",
        uses: [
            "Layered drawing where each layer must stay acyclic",
            "Partitioning a network into a few conflict-free forests",
            "Teaching the difference between chromatic number and acyclic partitions",
        ],
        references: [
            "Chartrand and Kronk, The Point-Arboricity of Planar Graphs, 1969",
            "Stein, Arboricity and Vertex Arboricity, 1974",
        ],
        workedExample:
            "On the octahedron, every vertex has four neighbors and a single color class can hold at most five edges. Two colors would need each class to absorb six edges while staying acyclic, which fails, and three colors succeed by pairing opposite vertices into three single-edge forests.",
    },
    id: "vertex-arboricity",
    name: "Vertex Arboricity",
    category: "graph",
    complexity: { time: "O(k^V (V + E))", space: "O(V + E)" },
    defaultInput: {
        edges: [
            ["A", "B"],
            ["A", "C"],
            ["A", "E"],
            ["A", "F"],
            ["B", "C"],
            ["B", "D"],
            ["B", "F"],
            ["C", "D"],
            ["C", "E"],
            ["D", "E"],
            ["D", "F"],
            ["E", "F"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and build its adjacency",
        "set the lower bound to 1 if the graph is a forest, otherwise 2",
        "greedily assign each vertex a color whose class stays acyclic to get an upper bound",
        "for k from the lower bound to the upper bound try to color all vertices with k colors",
        "prune a branch as soon as some color class contains a cycle",
        "done: report the smallest k and the forest partition",
    ],
};

export default module;
