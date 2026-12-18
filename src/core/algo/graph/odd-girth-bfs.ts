/**
 * odd-girth-bfs.ts - Odd Girth by BFS on the Bipartite Double Cover
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The odd girth of a graph is the length of its shortest odd cycle, or
 * infinity when the graph is bipartite. Any odd closed walk contains an odd
 * cycle no longer than itself, so the odd girth equals the minimum, over all
 * start vertices s, of the shortest odd closed walk from s.
 *
 * To find that walk, run a BFS on states (vertex, parity): an edge always
 * flips the parity, so a state (s, odd) reached from (s, even) is exactly an
 * odd closed walk. The first time (s, odd) appears in the BFS it is shortest.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V * (V + E)) - one BFS per start vertex
 *   Space: O(V + E) for the graph and one BFS frontier
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current BFS frontier is YELLOW (comparing).
 *   - States already reached are BLUE (visited).
 *   - The best odd cycle found so far is GREEN (path).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface Task {
    edges?: Array<[string, string]>;
}

const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
    ["E", "A"],
    ["A", "F"],
];

const edgeKey = (a: string, b: string): string => (a < b ? `${a}-${b}` : `${b}-${a}`);

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const rawEdges =
        Array.isArray(task.edges) && task.edges.length > 0 ? task.edges : DEFAULT_EDGES;
    const edgesIn = rawEdges.filter(
        (pair) =>
            Array.isArray(pair) &&
            typeof pair[0] === "string" &&
            typeof pair[1] === "string" &&
            pair[0] !== pair[1],
    );
    const labels = [...new Set(edgesIn.flatMap(([a, b]) => [a, b]))].sort();
    const adjacency: Record<string, string[]> = {};
    for (const label of labels) {
        adjacency[label] = [];
    }
    const seenEdges = new Set<string>();
    for (const [a, b] of edgesIn) {
        adjacency[a]?.push(b);
        adjacency[b]?.push(a);
        seenEdges.add(edgeKey(a, b));
    }
    for (const label of labels) {
        adjacency[label] = [...new Set(adjacency[label] ?? [])].sort();
    }

    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = [...seenEdges].sort().map((key) => {
        const [a, b] = key.split("-") as [string, string];
        return {
            id: `edge-${key}`,
            sourceId: `node-${a}`,
            targetId: `node-${b}`,
            label: "",
            state: "idle" as const,
            directed: false,
        };
    });

    let step = 0;
    let best = Number.POSITIVE_INFINITY;
    let bestPath: string[] = [];

    const cycleEdges = (): Set<string> => {
        const set = new Set<string>();
        for (let i = 0; i + 1 < bestPath.length; i += 1) {
            set.add(edgeKey(bestPath[i] as string, bestPath[i + 1] as string));
        }
        return set;
    };

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: MetaValue,
        options: { frontier?: string[]; visited?: Set<string>; start?: string } = {},
    ): VisualFrame => {
        const frontier = new Set(options.frontier ?? []);
        const visited = options.visited ?? new Set<string>();
        const inBest = new Set(bestPath);
        const entities = nodes.map((node) => {
            let state: EntityState = "unvisited";
            if (visited.has(node.label)) state = "visited";
            if (inBest.has(node.label)) state = "path";
            if (frontier.has(node.label)) state = "comparing";
            if (node.label === options.start) state = "active";
            return { ...node, state };
        });
        const highlighted = cycleEdges();
        return {
            stepNumber: step++,
            entities,
            edges: edges.map((edge) => ({
                ...edge,
                state: highlighted.has(edge.id.replace("edge-", "")) ? "path" : "idle",
            })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                oddGirth: Number.isFinite(best) ? best : null,
                bestPath,
                ...((meta as Record<string, MetaValue>) ?? {}),
            },
        };
    };

    yield snapshot("Read the graph and set the best odd cycle length to infinity.", 0, {
        vertices: labels.length,
        edges: edgesIn.length,
    });

    for (const start of labels) {
        yield snapshot(
            `Search for the shortest odd closed walk from ${start}.`,
            1,
            { start },
            { start },
        );

        const dist = new Map<string, number>();
        const parent = new Map<string, string>();
        const begin = `${start}|0`;
        dist.set(begin, 0);
        let frontier: Array<[string, number]> = [[start, 0]];
        yield snapshot(
            `Place (${start}, even) in the queue at distance 0.`,
            2,
            { start, layer: 0 },
            {
                start,
                frontier: [start],
                visited: new Set([start]),
            },
        );

        let layer = 0;
        let found: string | null = null;
        while (frontier.length > 0 && found === null) {
            const frontierLabels = [...new Set(frontier.map(([vertex]) => vertex))].sort();
            yield snapshot(
                `Expand BFS layer ${layer}: ${frontierLabels.map((v) => `(${v}, ${layer % 2 === 0 ? "even" : "odd"})`).join(", ")}.`,
                3,
                { start, layer },
                {
                    start,
                    frontier: frontierLabels,
                    visited: new Set([...dist.keys()].map((key) => key.split("|")[0] as string)),
                },
            );
            const next: Array<[string, number]> = [];
            for (const [vertex, parity] of frontier) {
                for (const neighbor of adjacency[vertex] ?? []) {
                    const key = `${neighbor}|${1 - parity}`;
                    if (dist.has(key)) continue;
                    dist.set(key, layer + 1);
                    parent.set(key, `${vertex}|${parity}`);
                    next.push([neighbor, 1 - parity]);
                    if (neighbor === start && 1 - parity === 1) {
                        found = key;
                        break;
                    }
                }
                if (found !== null) break;
            }
            frontier = next;
            layer += 1;
        }

        if (found !== null) {
            const length = dist.get(found) ?? 0;
            yield snapshot(
                `(${start}, odd) was reached after ${length} edges, giving an odd closed walk.`,
                4,
                { start, length },
                {
                    start,
                    visited: new Set([...dist.keys()].map((key) => key.split("|")[0] as string)),
                },
            );
            if (length < best) {
                const path: string[] = [];
                let cursor: string | undefined = found;
                while (cursor !== undefined) {
                    path.push(cursor.split("|")[0] as string);
                    cursor = parent.get(cursor);
                }
                best = length;
                bestPath = path.reverse();
                yield snapshot(
                    `New shortest odd cycle of length ${best}: ${bestPath.join(" -> ")}.`,
                    5,
                    {
                        start,
                        length,
                    },
                );
            }
        }
    }

    const bipartite = !Number.isFinite(best);
    yield snapshot(
        bipartite
            ? "Done: no odd closed walk exists, so the graph is bipartite."
            : `Done: the odd girth is ${best}, witnessed by ${bestPath.join(" -> ")}.`,
        6,
        { bipartite },
    );
}

const module: AlgorithmModule = {
    id: "odd-girth-bfs",
    name: "Odd Girth (Shortest Odd Cycle)",
    category: "graph",
    complexity: { time: "O(V * (V + E))", space: "O(V + E)" },
    defaultInput: { edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and initialize the best odd cycle length to infinity",
        "for every start vertex s",
        "run a BFS on states (vertex, parity) beginning at (s, even)",
        "expand each state to (neighbor, flipped parity)",
        "when (s, odd) is first reached, an odd closed walk exists",
        "keep the shortest length and remember its vertex sequence",
        "done: report the odd girth, or none when the graph is bipartite",
    ],
    education: {
        intuition:
            "Walking one edge flips the parity of the number of edges used. A closed walk of odd length is therefore exactly a return to the start vertex with opposite parity. Lifting the graph into two copies, one per parity, turns the search for such a walk into an ordinary shortest-path problem, which BFS solves in linear time per source.",
        invariants: [
            "Every state in the queue at layer d has a walk of exactly d edges from the start state.",
            "The two copies of a vertex hold different parities, so an edge always changes the copy.",
            "The first time (s, odd) is discovered its distance is the shortest odd closed walk from s.",
        ],
        correctness:
            "A closed walk from s has odd length exactly when it ends at (s, odd) in the double cover. BFS explores the cover in nondecreasing distance, so the discovery distance of (s, odd) is the shortest such walk. Any odd closed walk contains a simple odd cycle no longer than itself, and choosing s on a shortest odd cycle recovers that cycle. Taking the minimum over all s therefore yields the odd girth.",
        complexityRationale:
            "The double cover has 2V states and 2E edges, so one BFS costs O(V + E). Repeating it for each of the V start vertices gives O(V * (V + E)). The graph, the cover distances, and the parent map each use O(V + E) space, and only one BFS runs at a time.",
        uses: [
            "Testing whether a network is bipartite while measuring how far it is from one",
            "Lower-bounding the length of the shortest inconsistent cycle in constraint graphs",
            "Detecting odd cycles in signed or conflict graphs during scheduling",
        ],
        references: [
            "Diestel, Graph Theory, Chapter 1 (bipartite graphs and odd cycles)",
            "Kleinberg and Tardos, Algorithm Design, Chapter 3 (BFS and graph structure)",
        ],
        workedExample:
            "On a 5-cycle A-B-C-D-E-A, the BFS from A in the double cover reaches (A, odd) after 5 edges, for example A, B, C, D, E, A. No shorter odd closed walk exists, so the odd girth is 5. Adding a triangle elsewhere would drop the answer to 3.",
    },
};

export default module;
