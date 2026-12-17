/**
 * star-graph-routing.ts – Shortest routing in a star graph interconnection network.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The star graph S_n has one vertex per permutation of n symbols. Two
 * permutations are adjacent when one is obtained from the other by swapping
 * the symbol in position 1 with the symbol in position i (i ≥ 2). It is a
 * bounded-degree alternative to the hypercube with n! vertices and degree
 * n − 1. Routing a permutation to another is a shortest-path problem, solved
 * here with breadth-first search from the source; the parent pointers give the
 * route.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n! · n)
 *   Space: O(n!)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The source is YELLOW (active) and the target BLUE (highlight).
 *   - Vertices discovered so far are ORANGE (visited).
 *   - The final route is GREEN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The star graph is connected, so every target is reachable.
 *   - BFS explores by distance, so the reconstructed route is shortest.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface StarInput {
    size?: number;
    source?: string;
    target?: string;
}

function permutations(n: number): string[] {
    const symbols = Array.from({ length: n }, (_, index) => String(index + 1));
    const result: string[] = [];
    const build = (prefix: string, rest: string[]): void => {
        if (rest.length === 0) {
            result.push(prefix);
            return;
        }
        for (let index = 0; index < rest.length; index += 1) {
            build(prefix + rest[index], [...rest.slice(0, index), ...rest.slice(index + 1)]);
        }
    };
    build("", symbols);
    return result;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as StarInput | null) ?? {};
    const size = Math.max(2, Math.min(5, Math.trunc(task.size ?? 4)));
    const labels = permutations(size);
    const known = new Set(labels);

    const source =
        typeof task.source === "string" && known.has(task.source) ? task.source : labels[0];
    const target =
        typeof task.target === "string" && known.has(task.target)
            ? task.target
            : labels[labels.length - 1];

    const nodes: VisualEntity[] = labels.map((label) => ({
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

    const adjacency = new Map<string, string[]>(labels.map((label) => [label, []]));
    const edges: VisualEdge[] = [];
    for (const label of labels) {
        const neighbors = adjacency.get(label) as string[];
        for (let position = 1; position < size; position += 1) {
            const symbols = label.split("");
            [symbols[0], symbols[position]] = [symbols[position], symbols[0]];
            const neighbor = symbols.join("");
            neighbors.push(neighbor);
            if (label < neighbor) {
                edges.push({
                    id: `edge-${label}-${neighbor}`,
                    sourceId: `node-${label}`,
                    targetId: `node-${neighbor}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
            }
        }
    }

    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    let step = 0;
    const frame = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    yield frame(
        `Star graph S_${size}: ${labels.length} permutations, degree ${size - 1}. Route ${source} to ${target}.`,
        0,
        { vertices: labels.length, degree: size - 1 },
    );

    const distance = new Map<string, number>([[source, 0]]);
    const parent = new Map<string, string>();
    const queue: string[] = [source];
    const sourceNode = nodeById.get(`node-${source}`);
    if (sourceNode) {
        sourceNode.state = "active";
    }
    const targetNode = nodeById.get(`node-${target}`);
    if (targetNode) {
        targetNode.state = "highlight";
    }

    yield frame(`Mark ${source} visited and enqueue it at distance 0.`, 1, {
        source,
        target,
        queue: [source],
    });

    let layer = 0;
    let found = source === target;

    while (queue.length > 0 && !found) {
        const frontier = [...queue];
        yield frame(`Layer ${layer}: the queue holds ${frontier.length} vertex(es).`, 2, {
            layer,
            queue: frontier,
        });

        const discovered: string[] = [];
        for (const current of frontier) {
            queue.shift();
            const currentNode = nodeById.get(`node-${current}`);
            if (currentNode && current !== source) {
                currentNode.state = "active";
            }
            for (const neighbor of adjacency.get(current) ?? []) {
                if (distance.has(neighbor)) {
                    continue;
                }
                distance.set(neighbor, layer + 1);
                parent.set(neighbor, current);
                queue.push(neighbor);
                discovered.push(neighbor);
                const neighborNode = nodeById.get(`node-${neighbor}`);
                if (neighborNode && neighbor !== target) {
                    neighborNode.state = "visited";
                }
                if (neighbor === target) {
                    found = true;
                }
            }
        }

        yield frame(`Scan every vertex of layer ${layer} and look at its ${size - 1} swaps.`, 3, {
            layer,
            scanned: frontier.length,
        });

        for (const current of frontier) {
            const currentNode = nodeById.get(`node-${current}`);
            if (currentNode && current !== source && current !== target) {
                currentNode.state = "visited";
            }
        }

        yield frame(
            `Discovered ${discovered.length} new vertex(es) at distance ${layer + 1}${found ? "; target reached" : ""}.`,
            4,
            { layer: layer + 1, discovered },
        );
        layer += 1;
    }

    if (found) {
        const targetFrameNode = nodeById.get(`node-${target}`);
        if (targetFrameNode) {
            targetFrameNode.state = "highlight";
        }
        yield frame(
            `Target ${target} discovered at distance ${distance.get(target)}; stop the search.`,
            5,
            {
                target,
                distance: distance.get(target) ?? 0,
            },
        );
    }

    const route: string[] = [];
    let cursor = target;
    route.push(cursor);
    while (parent.has(cursor)) {
        cursor = parent.get(cursor) as string;
        route.push(cursor);
    }
    route.reverse();

    for (let index = 0; index < route.length - 1; index += 1) {
        const a = route[index];
        const b = route[index + 1];
        const key = a < b ? `edge-${a}-${b}` : `edge-${b}-${a}`;
        const edge = edges.find((candidate) => candidate.id === key);
        if (edge) {
            edge.state = "path";
        }
        const node = nodeById.get(`node-${b}`);
        if (node && b !== target) {
            node.state = "path";
        }
    }

    yield frame(`Follow parent pointers from ${target} back to ${source}.`, 6, {
        route: [...route],
    });

    yield frame(`Done: the reversed walk is a shortest route of length ${route.length - 1}.`, 7, {
        source,
        target,
        length: route.length - 1,
        route: [...route],
    });
}

const module: AlgorithmModule = {
    id: "star-graph-routing",
    name: "Star Graph Routing",
    category: "graph",
    complexity: { time: "O(n! · n)", space: "O(n!)" },
    defaultInput: { size: 4, source: "1234", target: "4321" },
    visualType: "graph",
    run,
    pseudocode: [
        "build the star graph: vertices are permutations, edges swap position 1 with position i",
        "mark the source visited and enqueue it",
        "while the queue is not empty",
        "dequeue u and scan its neighbors",
        "if a neighbor is unvisited, record parent and enqueue it",
        "stop when the target is discovered",
        "walk parent pointers from the target back to the source",
        "done: the reversed walk is a shortest route",
    ],
    education: {
        intuition:
            "Think of a permutation as a seating arrangement. One move swaps whoever sits in the first seat with someone in seat i. The star graph collects all arrangements and all such moves; routing is finding the fewest swaps between two arrangements.",
        invariants: [
            "BFS discovers vertices in nondecreasing distance from the source.",
            "Each parent pointer points to a vertex one layer closer to the source.",
            "The queue always contains the next layer while the current layer is scanned.",
        ],
        correctness:
            "Breadth-first search explores all vertices at distance d before any at distance d+1. When the target is dequeued or discovered, no shorter path can exist, and following parent pointers yields a path of exactly that distance.",
        complexityRationale:
            "S_n has n! vertices and n!·(n−1)/2 edges. Building and searching them costs O(n!·n) time and O(n!) space for distances and parents.",
        uses: [
            "Interconnection networks for parallel machines",
            "Modeling token swapping and permutation puzzles",
            "Teaching Cayley graphs and BFS on implicit graphs",
        ],
        references: [
            "Akers and Krishnamurthy, A Group-Theoretic Model for Symmetric Interconnection Networks, 1989",
            "Heydemann, Opatrny and Sotteau, Star Graphs and Interconnection Networks, 1995",
        ],
        workedExample:
            "In S_3 route 123 to 321. Swap positions 1 and 2: 213. Swap positions 1 and 3: 312. Swap positions 1 and 2: 321. Three swaps, which is the BFS distance.",
    },
};

export default module;
