/**
 * distance-regular-graph.ts – Distance–Regular Graph Recognition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A connected graph is distance–regular when the number of neighbors of v at
 * distance d−1, d, or d+1 from u depends only on d = dist(u, v). Those three
 * numbers are written c_d, a_d, and b_d, and the collection of them is the
 * intersection array. The module runs BFS from one vertex, records the array
 * from representative pairs, then verifies every ordered pair against it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V · (V + E)) for all-pairs BFS plus pair checks
 *   Space: O(V^2) for the distance matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - BFS layers are shown in order: earlier layers BLUE (visited), the
 *     current layer PINK (highlight).
 *   - The ordered pair being checked is ORANGE (comparing).
 *   - The edge between the pair is BLUE (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Distance–regular graphs are regular; the d = 0 check enforces it.
 *   - Cycles, complete graphs, and the Petersen graph are distance–regular.
 *   - A path on four vertices is not, because its end pairs and middle pairs
 *     see different numbers of forward neighbors.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";
import { makeGraphNodes } from "./graph-util";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "F"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "F"],
    F: ["E", "A"],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacencyInput = task.graph ?? DEFAULT_GRAPH;
    const labels = [
        ...new Set([...Object.keys(adjacencyInput), ...Object.values(adjacencyInput).flat()]),
    ].sort();
    const n = labels.length;
    const nodes: VisualEntity[] = makeGraphNodes(n > 0 ? labels : ["A"]);
    const index = new Map(labels.map((label, i) => [label, i]));

    const adjacency: Array<Set<number>> = Array.from({ length: n }, () => new Set<number>());
    for (const [source, neighbors] of Object.entries(adjacencyInput)) {
        const u = index.get(source);
        if (u === undefined) continue;
        for (const target of neighbors) {
            const v = index.get(target);
            if (v === undefined || u === v) continue;
            adjacency[u].add(v);
            adjacency[v].add(u);
        }
    }

    const distances: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(-1));
    for (let start = 0; start < n; start += 1) {
        distances[start][start] = 0;
        const queue = [start];
        while (queue.length > 0) {
            const u = queue.shift() as number;
            for (const v of adjacency[u]) {
                if (distances[start][v] !== -1) continue;
                distances[start][v] = distances[start][u] + 1;
                queue.push(v);
            }
        }
    }

    const edgeList: Array<[number, number]> = [];
    for (let i = 0; i < n; i += 1) {
        for (const j of adjacency[i]) if (j > i) edgeList.push([i, j]);
    }
    edgeList.sort((a, b) => a[0] - b[0] || a[1] - b[1]);

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
        options: { u?: number; v?: number; layer?: number; final?: boolean } = {},
    ): VisualFrame => {
        const { u, v, layer, final } = options;
        const edges: VisualEdge[] = edgeList.map(([a, b]) => ({
            id: `edge-${labels[a]}-${labels[b]}`,
            sourceId: `node-${labels[a]}`,
            targetId: `node-${labels[b]}`,
            label: "",
            state:
                u !== undefined && v !== undefined && ((a === u && b === v) || (a === v && b === u))
                    ? "path"
                    : u !== undefined && (a === u || b === u)
                      ? "highlight"
                      : "idle",
            directed: false,
        }));
        const entities = nodes.map((node, i) => {
            let state: EntityState = "active";
            if (final) {
                state = "sorted";
            } else if (u !== undefined && (i === u || i === v)) {
                state = "comparing";
            } else if (u !== undefined && layer !== undefined) {
                const d = distances[u][i];
                state = d === layer ? "highlight" : d >= 0 && d < layer ? "visited" : "active";
            } else if (u !== undefined && v !== undefined) {
                state = distances[u][i] === distances[u][v] ? "visited" : "active";
            }
            return { ...node, state };
        });
        return {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    if (n === 0) {
        yield snap(
            "Empty graph – not distance–regular.",
            6,
            { distanceRegular: false },
            { final: true },
        );
        return;
    }

    yield snap("Start from a connected graph G.", 0, { vertices: n });
    step += 1;

    const connected = distances[0].every((d) => d >= 0);
    const diameter = connected ? Math.max(...distances[0]) : 0;
    const layers: number[][] = Array.from({ length: diameter + 1 }, () => []);
    for (let v = 0; v < n; v += 1) {
        if (distances[0][v] >= 0) layers[distances[0][v]].push(v);
    }

    for (let d = 0; d <= diameter; d += 1) {
        yield snap(
            connected
                ? `BFS layer ${d} from ${labels[0]}: {${layers[d].map((v) => labels[v]).join(", ")}}.`
                : "BFS does not reach every vertex.",
            1,
            { layer: d, vertices: layers[d].map((v) => labels[v]) },
            { u: 0, layer: d },
        );
        step += 1;
    }

    if (!connected) {
        yield snap("A disconnected graph cannot be distance–regular.", 5, {
            matches: false,
            distanceRegular: false,
        });
        step += 1;
        yield snap(
            "Done – the graph is not distance–regular.",
            6,
            {
                distanceRegular: false,
                intersectionArray: "",
            },
            { final: true },
        );
        return;
    }

    const split = (u: number, v: number, d: number): [number, number, number] => {
        let c = 0;
        let a = 0;
        let b = 0;
        for (const w of adjacency[v]) {
            const dw = distances[u][w];
            if (dw === d - 1) c += 1;
            else if (dw === d) a += 1;
            else if (dw === d + 1) b += 1;
        }
        return [c, a, b];
    };

    const recorded: Array<[number, number, number]> = [];
    for (let d = 0; d <= diameter; d += 1) {
        const representative = layers[d][0];
        const counts = split(0, representative, d);
        recorded.push(counts);
        yield snap(
            `Record for d = ${d}: c = ${counts[0]}, a = ${counts[1]}, b = ${counts[2]}.`,
            2,
            { d, c: counts[0], a: counts[1], b: counts[2] },
            { u: 0, v: representative },
        );
        step += 1;
    }

    let distanceRegular = true;
    for (let u = 0; u < n && distanceRegular; u += 1) {
        for (let v = 0; v < n && distanceRegular; v += 1) {
            const d = distances[u][v];
            yield snap(
                `Check the ordered pair (${labels[u]}, ${labels[v]}) at distance ${d}.`,
                3,
                {
                    u: labels[u],
                    v: labels[v],
                    d,
                },
                { u, v },
            );
            step += 1;

            const counts = split(u, v, d);
            yield snap(
                `Neighbors of ${labels[v]} split as c = ${counts[0]}, a = ${counts[1]}, b = ${counts[2]}.`,
                4,
                {
                    c: counts[0],
                    a: counts[1],
                    b: counts[2],
                },
                { u, v },
            );
            step += 1;

            const expected = recorded[d];
            const matches =
                counts[0] === expected[0] && counts[1] === expected[1] && counts[2] === expected[2];
            yield snap(
                matches
                    ? "The counts match the recorded intersection numbers."
                    : "Mismatch – the graph is not distance–regular.",
                5,
                {
                    expected: [...expected],
                    actual: [...counts],
                    matches,
                },
                { u, v },
            );
            step += 1;
            if (!matches) distanceRegular = false;
        }
    }

    const b = recorded.map((entry) => entry[2]);
    const c = recorded.map((entry) => entry[0]);
    const intersectionArray = `{${b.slice(0, diameter).join(",")}; ${c.slice(1).join(",")}}`;
    yield snap(
        distanceRegular
            ? `Done – distance–regular with intersection array ${intersectionArray}.`
            : "Done – the graph is not distance–regular.",
        6,
        { distanceRegular, intersectionArray },
        { final: true },
    );
}

const module: AlgorithmModule = {
    id: "distance-regular-graph",
    name: "Distance–Regular Graph Recognition",
    category: "graph",
    complexity: { time: "O(V (V + E))", space: "O(V^2)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "start from a connected graph G",
        "run BFS from a vertex u and group vertices by distance",
        "record c_d, a_d, b_d from a representative pair at each distance d",
        "for every ordered pair (x, y) at distance d",
        "count y's neighbors at distances d−1, d, d+1 from x",
        "compare with c_d, a_d, b_d; on a mismatch stop – not distance–regular",
        "done: distance–regular with the recorded intersection array",
    ],
    education: {
        intuition:
            "In a distance–regular graph the view from any vertex looks the same: if you stand at x and look at y at distance d, the neighbors of y are distributed in a fixed way between one step closer, the same distance, and one step farther. Recording that distribution once per distance and then checking every pair tests the whole graph.",
        invariants: [
            "The distance matrix holds true shortest-path distances because each row comes from BFS.",
            "For a fixed d, c_d + a_d + b_d equals the degree of every vertex at distance d.",
            "Once a pair disagrees with the recorded triple, the graph cannot be distance–regular.",
        ],
        correctness:
            "The definition quantifies over all ordered pairs at the same distance: their (c, a, b) triples must agree. The module computes the triple for one representative pair per distance and then recomputes it for every pair, failing on the first disagreement. If no disagreement occurs, the defining property holds for all pairs, which is exactly distance–regularity. Connectivity and regularity are included as the d = 0 and unreachable-vertex cases.",
        complexityRationale:
            "All-pairs BFS costs O(V(V + E)). For each ordered pair the split scans the neighbors of one endpoint, so across all pairs the work is O(V · E) in addition. The distance matrix is the dominant storage at O(V^2).",
        uses: [
            "Classifying interconnection networks and chemical graphs",
            "Testing algebraic graph theory constructions such as Moore graphs",
            "Detecting highly symmetric graphs before applying deeper spectral analysis",
        ],
        references: [
            "Brouwer, Cohen, and Neumaier, Distance-Regular Graphs (1989)",
            "Biggs, Algebraic Graph Theory (1993)",
            "Brouwer and Haemers, Spectra of Graphs (2012)",
        ],
        workedExample:
            "For a six-cycle, BFS from any vertex gives layers of sizes 1, 2, 2, 1. At d = 1 a pair has one neighbor back and one forward, so (c, a, b) = (1, 0, 1). At d = 2 the same split appears. At d = 3 both neighbors point back, so (2, 0, 0). Every pair at the same distance agrees, giving the intersection array {2, 1, 1; 1, 1, 2}.",
    },
};

export default module;
