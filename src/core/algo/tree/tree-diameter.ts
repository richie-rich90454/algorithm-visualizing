/**
 * tree-diameter.ts – Tree Diameter (two BFS/DFS passes)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The diameter of a tree is the length of the longest path between any two
 * vertices. There is a beautiful trick to find it in two passes:
 *
 *   1. From any vertex, find the farthest vertex A (a BFS/DFS).
 *   2. From A, find the farthest vertex B (another BFS/DFS).
 *
 * The path A→B is a diameter. This works for trees (not general graphs)
 * because of the tree's unique-path structure.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V) – two traversals
 *   Space: O(V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Pass 1 vertices are visited in ORANGE (visited).
 *   - The farthest vertex A is YELLOW (comparing).
 *   - Pass 2 marks the diameter path CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - One of the cleanest "two-pass trick" algorithms in graph theory.
 *   - The same trick appears in problems about tree centers and radii.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

/**
 * The Tree Diameter generator.
 *
 * @param input `{ parentMap, ids }` – child→parent map plus ordered ids.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { parentMap?: Record<string, string | null>; ids?: string[] } | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(
            task.parentMap ?? {
                B: "A",
                C: "A",
                D: "B",
                E: "B",
                F: "C",
                G: "E",
                H: "G",
            },
        ),
    );
    const ids = task.ids ?? ["A", "B", "C", "D", "E", "F", "G", "H"];

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const nodeById = new Map(nodes.map((n) => [n.id, n]));

    // Build the undirected adjacency for the traversals.
    const adjacency = new Map<string, string[]>();
    for (const id of ids) {
        adjacency.set(id, []);
    }
    for (const [child, parent] of parentMap) {
        if (parent) {
            adjacency.get(child)?.push(parent);
            adjacency.get(parent)?.push(child);
        }
    }

    let step = 0;
    const diameter: string[] = [];

    if (ids.length === 0) {
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "Empty tree – no diameter exists.",
            codeLineNumber: 0,
            layout: "tree",
            meta: { diameter: 0 },
        };
        return;
    }

    // Frame 0: the untouched tree.
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: "Tree diameter – pass 1: find the farthest vertex from an arbitrary start.",
        codeLineNumber: 0,
        layout: "tree",
        meta: { nodes: ids.length, start: ids[0] ?? "A" },
    };
    step += 1;

    const buildFrame = (message: string, line = 1): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: message,
        codeLineNumber: line,
        layout: "tree",
        meta: { step, nodes: ids.length },
    });

    // ------------------------------------------------------------------
    // Pass 1: BFS from an arbitrary vertex (use the first id).
    // ------------------------------------------------------------------
    const start = ids[0] ?? "A";

    const bfs = (root: string): { farthest: string; parent: Map<string, string | null> } => {
        const parent = new Map<string, string | null>([[root, null]]);
        const queue: string[] = [root];
        let farthest = root;
        while (queue.length > 0) {
            const current = queue.shift();
            if (!current) {
                continue;
            }
            farthest = current;
            for (const neighbor of adjacency.get(current) ?? []) {
                if (!parent.has(neighbor)) {
                    parent.set(neighbor, current);
                    queue.push(neighbor);
                }
            }
        }
        return { farthest, parent };
    };

    const pass1 = bfs(start);

    // Color everything visited in pass 1.
    for (const id of pass1.parent.keys()) {
        const node = nodeById.get(`node-${id}`);
        if (node) {
            node.state = "visited";
        }
    }
    const aNode = nodeById.get(`node-${pass1.farthest}`);
    if (aNode) {
        aNode.state = "comparing";
    }
    yield buildFrame(`Pass 1 complete – farthest vertex from ${start} is ${pass1.farthest}.`);
    step += 1;

    // ------------------------------------------------------------------
    // Pass 2: BFS from A; the farthest vertex B completes the diameter.
    // ------------------------------------------------------------------
    for (const node of nodes) {
        node.state = "unvisited";
    }

    const pass2 = bfs(pass1.farthest);
    yield buildFrame(`Pass 2 complete – farthest vertex from ${pass1.farthest} is ${pass2.farthest}.`, 2);
    step += 1;

    // Reconstruct the A→B path.
    let cursor: string | null = pass2.farthest;
    while (cursor !== null) {
        diameter.push(cursor);
        cursor = pass2.parent.get(cursor) ?? null;
    }
    yield buildFrame(`Parent chain from ${pass2.farthest} back to ${pass1.farthest} rebuilt.`, 3);
    step += 1;

    // Color the diameter path cyan.
    for (const node of nodes) {
        node.state = "visited";
    }
    for (let i = 0; i < diameter.length - 1; i += 1) {
        const edge = edges.find(
            (e) =>
                (e.sourceId === `node-${diameter[i]}` &&
                    e.targetId === `node-${diameter[i + 1]}`) ||
                (e.sourceId === `node-${diameter[i + 1]}` && e.targetId === `node-${diameter[i]}`),
        );
        if (edge) {
            edge.state = "path";
        }
    }
    for (const id of diameter) {
        const node = nodeById.get(`node-${id}`);
        if (node) {
            node.state = "path";
        }
    }

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Diameter is ${diameter.length - 1} edges along ${diameter.join(" → ")}.`,
        codeLineNumber: 4,
        layout: "tree",
        meta: {
            diameter: diameter.length - 1,
            path: [...diameter],
            endpoints: [diameter[0], diameter[diameter.length - 1]],
        },
    };
}

/** The Tree Diameter module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        "intuition": "The diameter of a tree is its longest path. A two-pass trick finds it with just two searches: from any start node find the farthest node A, then from A find the farthest node B; the path A to B is a diameter.",
        "invariants": [
            "The farthest vertex from any start is an endpoint of some diameter.",
            "After the second pass, the predecessor chain from B back to A is a longest path.",
            "Tree paths are unique, so depth from A equals path length from A."
        ],
        "correctness": "In a tree, a vertex farthest from an arbitrary start is guaranteed to be an endpoint of a diameter, because otherwise a longer path would extend beyond it. Running a search from that endpoint visits every vertex at its true path distance, so the farthest vertex B is at maximum distance from A and the unique path between them is a longest path. Hence A and B realize the diameter.",
        "complexityRationale": "Each breadth-first or depth-first search visits every vertex and edge once, so two passes cost O(n) time. The visited markers, parents, and distance arrays use O(n) space.",
        "uses": [
            "Finding the longest path in a network of pipelines or links",
            "Computing tree radius and centers via the diameter",
            "Estimating the height of a rooted tree"
        ],
        "references": [
            "CLRS, Introduction to Algorithms, Chapter 22 (BFS and DFS)",
            "Harary, Graph Theory, Chapter 4"
        ],
        "workedExample": "For a path A-B-C-D-E with an extra leaf F attached to B, a search from A reaches E at distance 4. A second search from E reaches A at distance 4, so the diameter is the path A-B-C-D-E of length 4."
    },

    id: "tree-diameter",
    name: "Tree Diameter",
    category: "tree",
    complexity: { time: "O(V)", space: "O(V)" },
    // A tree whose longest path runs D–B–E–G–H (4 edges).
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "E", H: "G" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "pick any start node s in the tree",
        "search from s to find farthest node A",
        "search from A to find farthest node B",
        "rebuild the parent chain from B back to A",
        "return path A to B as the diameter answer",
    ],
};

export default module;
