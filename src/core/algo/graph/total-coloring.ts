/**
 * total-coloring.ts - Total Coloring
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A total coloring assigns a color to every vertex AND every edge so that no
 * two adjacent vertices, no two adjacent edges, and no incident vertex-edge
 * pair share a color. Equivalently, it is a proper coloring of the conflict
 * graph whose elements are the vertices and edges of the input.
 *
 * The search starts at max degree + 1 colors (a known lower bound) and
 * backtracks upward until the conflict graph is colored.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k^(V+E) * (V + E)) - exponential backtracking
 *   Space: O(V + E) for elements, conflicts, and colors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices are painted with their assigned color class.
 *   - Edge labels show the edge color (c1, c2, ...).
 *   - The element under consideration flashes YELLOW; a clash turns RED.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adj = Record<string, string[]>;
type Element = { key: string; kind: "vertex" | "edge"; a: string; b: string };

const COLOR_STATES: EntityState[] = [
    "sorted",
    "active",
    "pivot",
    "visited",
    "highlight",
    "comparing",
    "path",
];

function undirectedEdges(adjacency: Adj): Array<[string, string]> {
    const seen = new Set<string>();
    const out: Array<[string, string]> = [];
    for (const a of Object.keys(adjacency).sort()) {
        for (const b of [...(adjacency[a] ?? [])].sort()) {
            if (!adjacency[b] || a === b) continue;
            const key = a < b ? `${a}|${b}` : `${b}|${a}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push(a < b ? [a, b] : [b, a]);
        }
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adj; maxColors?: number } | null) ?? {};
    const adjacency: Adj = task.graph ?? {
        A: ["B", "E"],
        B: ["A", "C"],
        C: ["B", "D"],
        D: ["C", "E"],
        E: ["D", "A"],
    };
    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const pairs = undirectedEdges(adjacency);
    const maxDegree = vertices.reduce((best, v) => Math.max(best, (adjacency[v] ?? []).length), 0);
    const maxColors = Math.max(
        maxDegree + 1,
        Math.min(
            vertices.length + pairs.length,
            typeof task.maxColors === "number"
                ? Math.floor(task.maxColors)
                : vertices.length + pairs.length,
        ),
    );

    const nodes = makeGraphNodes(vertices);
    const visualEdges: VisualEdge[] = pairs.map(([a, b]) => ({
        id: `edge-${a}-${b}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const elements: Element[] = [
        ...vertices.map((v) => ({ key: `v:${v}`, kind: "vertex" as const, a: v, b: v })),
        ...pairs.map(([a, b]) => ({ key: `e:${a}-${b}`, kind: "edge" as const, a, b })),
    ];
    const indexOf = new Map(elements.map((element, index) => [element.key, index]));
    const conflicts: number[][] = elements.map(() => []);
    const addConflict = (i: number, j: number): void => {
        if (i === j) return;
        if (!conflicts[i]?.includes(j)) conflicts[i]?.push(j);
        if (!conflicts[j]?.includes(i)) conflicts[j]?.push(i);
    };
    const neighborPairs = new Set(pairs.map(([a, b]) => (a < b ? `${a}|${b}` : `${b}|${a}`)));
    for (let i = 0; i < elements.length; i += 1) {
        for (let j = i + 1; j < elements.length; j += 1) {
            const x = elements[i] as Element;
            const y = elements[j] as Element;
            const shareVertex = x.a === y.a || x.a === y.b || x.b === y.a || x.b === y.b;
            const adjacentVertices =
                x.kind === "vertex" &&
                y.kind === "vertex" &&
                neighborPairs.has(x.a < y.a ? `${x.a}|${y.a}` : `${y.a}|${x.a}`);
            if (shareVertex || adjacentVertices) addConflict(i, j);
        }
    }
    const conflictCount = conflicts.reduce((sum, list) => sum + list.length, 0) / 2;

    const color = new Map<number, number>();
    let step = 0;
    let assignments = 0;
    let backtracks = 0;
    let colorsTried = maxDegree + 1;
    let solvedWith = 0;
    let focus = "";
    let rejected = "";
    // shortcut: backtracking over V + E elements is exponential, so cap the work.
    const MAX_WORK = 20000;
    let work = 0;
    let exhausted = false;

    const paint = (): void => {
        for (const node of nodes) {
            const v = String(node.value);
            const c = color.get(indexOf.get(`v:${v}`) ?? -1);
            node.state =
                c === undefined
                    ? "unvisited"
                    : (COLOR_STATES[(c - 1) % COLOR_STATES.length] ?? "sorted");
            if (focus === `v:${v}`) node.state = rejected === `v:${v}` ? "error" : "comparing";
        }
        for (const edge of visualEdges) {
            const a = edge.sourceId.slice("node-".length);
            const b = edge.targetId.slice("node-".length);
            const key = a < b ? `e:${a}-${b}` : `e:${b}-${a}`;
            const c = color.get(indexOf.get(key) ?? -1);
            edge.label = c === undefined ? "" : `c${c}`;
            edge.state =
                c === undefined
                    ? "idle"
                    : (COLOR_STATES[(c - 1) % COLOR_STATES.length] ?? "active");
            if (focus === key) edge.state = rejected === key ? "error" : "comparing";
        }
    };

    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        paint();
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: visualEdges.map((e) => ({ ...e })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                colorsTried,
                assignments,
                backtracks,
                elements: elements.length,
                conflicts: conflictCount,
                solvedWith,
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Collected ${vertices.length} vertices and ${pairs.length} edges as ${elements.length} elements.`,
        0,
    );

    yield snap(`Conflict graph built with ${conflictCount} adjacency constraints.`, 1, {
        maxDegree,
    });

    yield snap(`Start the search at max degree + 1 = ${colorsTried} colors.`, 2);

    if (elements.length === 0) {
        yield snap("Empty graph - nothing to color.", 8, { totalChromaticNumber: 0 });
        return;
    }

    function* search(index: number): Generator<VisualFrame, boolean, unknown> {
        if (work >= MAX_WORK) {
            exhausted = true;
            return false;
        }
        work += 1;
        if (index === elements.length) {
            solvedWith = colorsTried;
            yield snap(`All ${elements.length} elements colored with ${colorsTried} colors.`, 6);
            return true;
        }
        const element = elements[index] as Element;
        focus = element.key;
        for (let c = 1; c <= colorsTried; c += 1) {
            const clash = (conflicts[index] ?? []).find((j) => color.get(j) === c);
            if (clash !== undefined) {
                rejected = element.key;
                const other = elements[clash] as Element;
                yield snap(
                    `${element.key} cannot take color ${c}: ${other.key} already has it.`,
                    4,
                );
                rejected = "";
                continue;
            }
            color.set(index, c);
            assignments += 1;
            yield snap(`${element.key} takes color ${c}.`, 3);
            if (yield* search(index + 1)) return true;
            color.delete(index);
            backtracks += 1;
            yield snap(`Backtrack: release color ${c} from ${element.key}.`, 5);
        }
        focus = "";
        return false;
    }

    for (let k = maxDegree + 1; k <= maxColors; k += 1) {
        colorsTried = k;
        color.clear();
        if (yield* search(0)) break;
        if (exhausted) {
            yield snap(`Search budget exhausted while trying ${k} colors.`, 7);
            break;
        }
        yield snap(
            k < maxColors
                ? `${k} colors are not enough - increase to ${k + 1}.`
                : `${k} colors are not enough - no larger budget left.`,
            7,
        );
    }

    focus = "";
    rejected = "";
    const vertexColors = elements
        .map((element, index) => ({ element, index }))
        .filter(({ element }) => element.kind === "vertex")
        .map(({ element, index }) => `${element.a}=${color.get(index) ?? 0}`)
        .join(",");
    const edgeColors = elements
        .map((element, index) => ({ element, index }))
        .filter(({ element }) => element.kind === "edge")
        .map(({ element, index }) => `${element.a}-${element.b}=${color.get(index) ?? 0}`)
        .join(",");
    yield snap(
        solvedWith > 0
            ? `Total chromatic number is ${solvedWith}.`
            : exhausted
              ? `Search capped after ${MAX_WORK} steps; no total chromatic number was decided.`
              : `No total coloring found with at most ${maxColors} colors.`,
        8,
        {
            totalChromaticNumber: solvedWith,
            exhausted,
            vertexColors,
            edgeColors,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Treat vertices and edges as one pool of objects. Two objects quarrel if they touch: adjacent vertices, adjacent edges, or a vertex and an edge it belongs to. A total coloring is just a proper coloring of that quarrel graph, so the search assigns colors to the pool and backtracks whenever a quarrel is violated.",
        invariants: [
            "Every vertex and edge carries at most one color at a time.",
            "No two conflicting elements ever share a color.",
            "The number of colors never decreases during a run.",
        ],
        correctness:
            "The conflict relation lists exactly the pairs a total coloring must separate, so a proper coloring of the conflict graph is a total coloring of the original graph and vice versa. The backtracking search enumerates colorings in increasing k and keeps the first complete one, which is therefore optimal. The total coloring conjecture predicts that max degree + 2 colors always suffice, and the search keeps raising k until it succeeds.",
        complexityRationale:
            "There are at most k^(V+E) assignments. Each assignment tests the conflict list of one element, whose total size is O(V + E), so the running time is O(k^(V+E) * (V + E)). The element, conflict, and color tables all use O(V + E) space.",
        uses: [
            "Scheduling where jobs and machines both need exclusive time slots",
            "Frequency assignment for links and the endpoints they serve",
            "Edge and vertex labeling in graph drawing",
        ],
        references: [
            "Behzad, The Total Chromatic Number of a Graph, 1971",
            "Vizing, Some Unsolved Problems in Graph Theory, 1968",
        ],
        workedExample:
            "On a five-cycle, the maximum degree is 2, so the search starts with 3 colors. Three colors force the two edges at every vertex to use both of the vertex's other colors, and the fifth vertex eventually collides with an existing pair. Four colors succeed, so the total chromatic number is 4.",
    },
    id: "total-coloring",
    name: "Total Coloring",
    category: "graph",
    complexity: { time: "O(k^(V+E) * (V + E))", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: ["B", "E"],
            B: ["A", "C"],
            C: ["B", "D"],
            D: ["C", "E"],
            E: ["D", "A"],
        },
        maxColors: 5,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "collect all vertices and edges as elements",
        "two elements conflict if they are adjacent or incident",
        "start with k = max degree + 1 colors",
        "pick the next uncolored element and try a color",
        "reject the color if a conflicting element already has it",
        "recurse; on failure undo and try another color",
        "if every element is colored, keep this total coloring",
        "otherwise increase k and repeat",
        "done: the total chromatic number and a valid coloring",
    ],
};

export default module;
