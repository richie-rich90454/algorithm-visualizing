/**
 * dorogovtsev-mendes-model.ts - Dorogovtsev-Mendes Growth Model
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Dorogovtsev-Mendes model grows a scale-free network by inserting a new
 * vertex into a randomly chosen edge: the newcomer connects to both endpoints,
 * so every step adds one vertex and two edges. Because old edges keep being
 * selected, well-connected regions attract even more triangles and a power-law
 * degree distribution emerges without any explicit preferential-attachment
 * rule. The result is a planar 2-tree, the skeleton behind Apollonian networks.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(S * E) to pick an edge uniformly at each of S steps
 *   Space: O(V + E) for the edge list and adjacency
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The chosen edge is YELLOW (comparing).
 *   - The new vertex and its two edges are BLUE (active).
 *   - The final network is GREEN (sorted), with meta reporting vertex, edge,
 *     and average-degree counts.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface GrowthInput {
    steps?: number;
    seed?: number;
}

function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

const key = (a: number, b: number): string => (a < b ? `${a}-${b}` : `${b}-${a}`);

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GrowthInput | null) ?? {};
    const steps = Math.max(0, Math.min(18, Math.floor(Number(task.steps ?? 8)) || 8));
    const seed = Math.floor(Number(task.seed ?? 2)) || 2;
    const rng = makeRng(seed);

    const name = (i: number): string =>
        String.fromCharCode(65 + (i % 26)) + (i >= 26 ? String(Math.floor(i / 26)) : "");
    const vertices: number[] = [0, 1, 2];
    const edges: Array<[number, number]> = [
        [0, 1],
        [1, 2],
        [0, 2],
    ];
    const nodes = makeGraphNodes(vertices.map(name));

    let step = 0;
    const frame = (
        description: string,
        line: number,
        highlightEdge: [number, number] | null,
        newVertex: number | null,
        added: Array<[number, number]>,
    ): VisualFrame => {
        const degree = new Map<number, number>();
        for (const v of vertices) {
            degree.set(v, 0);
        }
        for (const [a, b] of edges) {
            degree.set(a, (degree.get(a) ?? 0) + 1);
            degree.set(b, (degree.get(b) ?? 0) + 1);
        }
        const entities = nodes.map((node, i) => {
            let state: EntityState = "unvisited";
            if (newVertex === i) state = "active";
            else if (highlightEdge && (highlightEdge[0] === i || highlightEdge[1] === i))
                state = "comparing";
            else if (line === 5) state = "sorted";
            else if (degree.get(i) ?? 0 > 0) state = "visited";
            return {
                ...node,
                state,
                metadata: { ...node.metadata, degree: degree.get(i) ?? 0 },
            };
        });
        const highlighted = new Set(
            highlightEdge ? [key(highlightEdge[0], highlightEdge[1])] : [],
        );
        const addedKeys = new Set(added.map(([a, b]) => key(a, b)));
        const visualEdges = edges.map(([a, b]) => {
            const kk = key(a, b);
            return {
                id: `edge-${name(a)}-${name(b)}`,
                sourceId: `node-${name(a)}`,
                targetId: `node-${name(b)}`,
                label: "",
                state: (addedKeys.has(kk)
                    ? "active"
                    : highlighted.has(kk)
                      ? "comparing"
                      : "idle") as EntityState,
                directed: false,
            };
        });
        return {
            stepNumber: step,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                vertices: vertices.length,
                edgeCount: edges.length,
                averageDegree:
                    vertices.length === 0 ? 0 : (2 * edges.length) / vertices.length,
                newVertex: newVertex === null ? -1 : newVertex,
                newEdges: added.map(([a, b]) => `${name(a)}-${name(b)}`) as MetaValue[],
            },
        };
    };

    yield frame(
        "Start from a triangle of three vertices and three edges.",
        0,
        null,
        null,
        [],
    );
    step += 1;

    for (let s = 0; s < steps; s += 1) {
        yield frame(`Step ${s + 1} of ${steps}: grow the network.`, 1, null, null, []);
        step += 1;

        const chosen = edges[Math.floor(rng() * edges.length)] as [number, number];
        yield frame(
            `Choose edge ${name(chosen[0])}-${name(chosen[1])} uniformly at random.`,
            2,
            chosen,
            null,
            [],
        );
        step += 1;

        const fresh = vertices.length;
        vertices.push(fresh);
        nodes.push(...makeGraphNodes([name(fresh)]));
        const added: Array<[number, number]> = [
            [fresh, chosen[0]],
            [fresh, chosen[1]],
        ];
        edges.push(...added);
        yield frame(
            `Add vertex ${name(fresh)} joined to both ends of the chosen edge.`,
            3,
            chosen,
            fresh,
            added,
        );
        step += 1;

        yield frame(
            `Now ${vertices.length} vertices and ${edges.length} edges; average degree ${((2 * edges.length) / vertices.length).toFixed(3)}.`,
            4,
            null,
            fresh,
            [],
        );
        step += 1;
    }

    yield frame(
        `Done: a ${vertices.length}-vertex scale-free 2-tree with ${edges.length} edges.`,
        5,
        null,
        null,
        [],
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Triangles are contagious. Every new vertex turns one edge into two, and the endpoints of that edge become richer. Popular edges are picked more often, so hubs accumulate neighbors and the degree distribution develops a heavy tail even though the rule never mentions degree. The construction is also geometric: inserting a vertex into an edge of a planar map keeps it planar, so the model is a 2-tree.",
        invariants: [
            "After s steps there are exactly 3 + s vertices and 3 + 2s edges.",
            "Every new vertex has exactly two earlier neighbors, and those two are adjacent.",
            "The graph stays simple, connected, and planar.",
        ],
        correctness:
            "The counts follow by induction: the seed triangle has three of each relevant size, and each step adds one vertex and two edges. The two earlier neighbors of a new vertex are the endpoints of an existing edge, hence adjacent, so the graph is a 2-tree. Picking an edge uniformly is a well-defined random choice because the edge list is nonempty at every step. The power-law degree exponent follows from the rate equation of the growth rule.",
        complexityRationale:
            "Selecting an edge is O(1) from the edge array, but maintaining and copying the frame entities is O(V + E) per step, so S steps cost O(S * E). The edge list, vertex list, and adjacency metadata use O(V + E) space.",
        uses: [
            "Modeling scale-free networks that grow by triangle formation",
            "Generating planar 2-trees and Apollonian network instances",
            "Studying how local insertion rules create heavy-tailed degrees",
        ],
        references: [
            "Dorogovtsev, Mendes, and Samukhin, Structure of growing networks with preferential linking, 2000",
            "Dorogovtsev and Mendes, Evolution of Networks, 2003",
        ],
        workedExample:
            "Start with triangle A-B-C. If edge B-C is chosen, add D joined to B and C. The graph now has four vertices and five edges, and D's earlier neighbors B and C are adjacent. Choosing B-D next adds E joined to B and D, and the hub B keeps growing.",
    },
    id: "dorogovtsev-mendes-model",
    name: "Dorogovtsev-Mendes Model",
    category: "graph",
    complexity: { time: "O(S * E)", space: "O(V + E)" },
    defaultInput: { steps: 8, seed: 2 },
    visualType: "graph",
    run,
    pseudocode: [
        "start from a triangle of three vertices",
        "repeat for the requested number of steps",
        "choose one existing edge uniformly at random",
        "add a new vertex joined to both ends of that edge",
        "record the new vertex, its two edges, and the updated counts",
        "done: report the grown network",
    ],
};

export default module;
