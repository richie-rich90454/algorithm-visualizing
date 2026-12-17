/**
 * oriented-coloring.ts - Oriented Chromatic Number
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An oriented graph has at most one arc between any two vertices. An oriented
 * coloring is a proper coloring with an extra rule: between any two color
 * classes, every arc must point the same way. Equivalently it is a
 * homomorphism to an oriented graph whose vertices are the colors. The
 * oriented chromatic number is the smallest number of colors that works.
 *
 * The search tries k = 1, 2, ... and backtracks over color assignments,
 * recording one direction per pair of colors.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k^V * (V + E)) worst case over the color counts
 *   Space: O(V + E) for the oriented graph and the assignment
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Assigned vertices are BLUE (visited), the current vertex YELLOW (comparing).
 *   - A rejected color is RED (error) on the vertex.
 *   - The final coloring is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Arc = [string, string];

const DEFAULT_ARCS: Arc[] = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "A"],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { arcs?: Arc[] } | null) ?? {};
    const rawArcs = Array.isArray(task.arcs) && task.arcs.length > 0 ? task.arcs : DEFAULT_ARCS;
    const arcSet = new Set<string>();
    const pairs = new Map<string, [string, string]>();
    for (const arc of rawArcs) {
        if (!Array.isArray(arc) || typeof arc[0] !== "string" || typeof arc[1] !== "string")
            continue;
        const [from, to] = arc;
        if (from === to) continue;
        const key = [from, to].sort().join("|");
        if (pairs.has(key)) continue;
        pairs.set(key, [from, to]);
        arcSet.add(`${from}|${to}`);
    }
    const labels = [...new Set([...pairs.values()].flat())].sort();
    const degree = new Map(labels.map((label) => [label, 0]));
    for (const [a, b] of pairs.values()) {
        degree.set(a, (degree.get(a) ?? 0) + 1);
        degree.set(b, (degree.get(b) ?? 0) + 1);
    }
    const order = [...labels].sort(
        (a, b) => (degree.get(b) ?? 0) - (degree.get(a) ?? 0) || a.localeCompare(b),
    );
    const nodes = makeGraphNodes(labels);
    const neighbors = new Map<string, Set<string>>(
        labels.map((label) => [label, new Set<string>()]),
    );
    for (const [a, b] of pairs.values()) {
        neighbors.get(a)?.add(b);
        neighbors.get(b)?.add(a);
    }

    const assignment = new Map<string, number>();
    const colorDir = new Map<string, number>();
    let maxColor = 0;
    let k = 0;
    let bestK = 0;
    let finalAssignment: Record<string, number> = {};
    let step = 0;
    let emitted = 0;
    let current: string | null = null;
    let reject = false;
    // shortcut: backtracking is exponential in the vertex count, so cap the work;
    // the default input finishes far below the limit.
    let budget = 20000;
    let exhausted = false;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: MetaValue = {},
    ): VisualFrame => {
        const entities = nodes.map((node) => {
            const label = String(node.value);
            const color = assignment.get(label);
            let state: EntityState = color === undefined ? "unvisited" : "visited";
            if (label === current) state = reject ? "error" : "comparing";
            if (bestK > 0 && k === bestK && color !== undefined) state = "sorted";
            return { ...node, label: color === undefined ? label : `${label}:${color}`, state };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [...pairs.values()].map(([a, b]) => ({
                id: `arc-${a}-${b}`,
                sourceId: `node-${a}`,
                targetId: `node-${b}`,
                label: "",
                state:
                    assignment.has(a) &&
                    assignment.has(b) &&
                    assignment.get(a) !== assignment.get(b)
                        ? "sorted"
                        : "idle",
                directed: true,
            })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                k,
                bestK,
                assignment: Object.fromEntries(
                    [...assignment].map(([label, color]) => [label, color]),
                ),
                colorDirections: Object.fromEntries(
                    [...colorDir].map(([pair, dir]) => [pair, dir === 0 ? "min->max" : "max->min"]),
                ),
                ...((meta as Record<string, MetaValue>) ?? {}),
            },
        };
    };

    const emit = function* (
        description: string,
        line: number,
        meta: MetaValue = {},
    ): Generator<VisualFrame, void, unknown> {
        if (emitted < 300) {
            emitted += 1;
            yield snap(description, line, meta);
        }
    };

    yield* emit(
        `Read ${labels.length} vertices and ${pairs.size} arcs; try color counts from 1 upward.`,
        0,
    );

    for (let candidate = 1; candidate <= Math.max(1, labels.length); candidate += 1) {
        k = candidate;
        assignment.clear();
        colorDir.clear();
        maxColor = 0;
        yield* emit(`Trying ${candidate} color(s).`, 1);

        function* assign(index: number): Generator<VisualFrame, boolean, unknown> {
            if (budget <= 0) {
                exhausted = true;
                return false;
            }
            budget -= 1;
            if (index >= order.length) {
                bestK = candidate;
                finalAssignment = Object.fromEntries([...assignment]);
                yield* emit(`All vertices are colored with ${candidate} colors; this k works.`, 6);
                return true;
            }
            const vertex = order[index] as string;
            current = vertex;
            yield* emit(`Assign a color to ${vertex}.`, 2);

            const limit = Math.min(candidate, maxColor + 1);
            for (let color = 1; color <= limit; color += 1) {
                const assignedNeighbors = [...(neighbors.get(vertex) ?? [])].filter((other) =>
                    assignment.has(other),
                );
                const clash = assignedNeighbors.some((other) => assignment.get(other) === color);
                if (clash) {
                    reject = true;
                    yield* emit(
                        `${vertex} cannot take color ${color}: a neighbor already has it.`,
                        3,
                        {
                            color,
                        },
                    );
                    reject = false;
                    continue;
                }

                let conflict = false;
                const pending: Array<[string, number]> = [];
                for (const other of assignedNeighbors) {
                    const otherColor = assignment.get(other) as number;
                    const low = Math.min(color, otherColor);
                    const high = Math.max(color, otherColor);
                    const pair = `${low}|${high}`;
                    const fromOther = arcSet.has(`${other}|${vertex}`);
                    const direction = fromOther
                        ? otherColor === low
                            ? 0
                            : 1
                        : color === low
                          ? 0
                          : 1;
                    if (colorDir.has(pair) && colorDir.get(pair) !== direction) conflict = true;
                    pending.push([pair, direction]);
                }
                if (conflict) {
                    reject = true;
                    yield* emit(
                        `${vertex} cannot take color ${color}: it reverses an existing color-class direction.`,
                        4,
                        { color },
                    );
                    reject = false;
                    continue;
                }

                assignment.set(vertex, color);
                const previousMax = maxColor;
                maxColor = Math.max(maxColor, color);
                const added: string[] = [];
                for (const [pair, direction] of pending) {
                    if (!colorDir.has(pair)) {
                        colorDir.set(pair, direction);
                        added.push(pair);
                    }
                }
                yield* emit(
                    `Colored ${vertex} with ${color}; record the directions of its edges.`,
                    5,
                    {
                        color,
                    },
                );

                if (yield* assign(index + 1)) return true;

                assignment.delete(vertex);
                maxColor = previousMax;
                for (const pair of added) colorDir.delete(pair);
            }
            return false;
        }

        if (yield* assign(0)) break;
        if (exhausted) break;
    }

    const finalSet = new Map(Object.entries(finalAssignment));
    yield {
        stepNumber: step,
        entities: nodes.map((node) => {
            const label = String(node.value);
            const color = finalSet.get(label);
            return {
                ...node,
                label: color === undefined ? label : `${label}:${color}`,
                state:
                    color === undefined ? ("unvisited" as EntityState) : ("sorted" as EntityState),
            };
        }),
        edges: [...pairs.values()].map(([a, b]) => ({
            id: `arc-${a}-${b}`,
            sourceId: `node-${a}`,
            targetId: `node-${b}`,
            label: "",
            state: (bestK > 0 ? "sorted" : "idle") as EntityState,
            directed: true,
        })),
        description:
            bestK > 0
                ? `Done: the oriented chromatic number is ${bestK}.`
                : "Done: search budget exhausted without finding an oriented coloring.",
        codeLineNumber: 7,
        layout: "graph",
        meta: { bestK, exhausted, assignment: finalAssignment },
    };
}

const module: AlgorithmModule = {
    id: "oriented-coloring",
    name: "Oriented Coloring",
    category: "graph",
    complexity: { time: "O(k^V * (V + E))", space: "O(V + E)" },
    defaultInput: { arcs: DEFAULT_ARCS },
    visualType: "graph",
    run,
    pseudocode: [
        "read the oriented graph and order its vertices",
        "for each candidate number of colors k = 1, 2, ...",
        "assign the next vertex the smallest available color",
        "reject a color equal to an assigned neighbor's color",
        "reject a color that reverses the direction between two color classes",
        "otherwise record the direction and continue",
        "if all vertices are colored, k is the oriented chromatic number",
        "done: report the minimum k and the coloring",
    ],
    education: {
        intuition:
            "An ordinary coloring only forbids equal colors on adjacent vertices. An oriented coloring is stricter: once two color classes are connected, every edge between them must point the same way, as if the colors themselves formed an oriented graph. Backtracking assigns colors and remembers those directions, rejecting any color that would force an edge to point both ways.",
        invariants: [
            "Adjacent vertices always receive different colors.",
            "For every pair of colors used together, all arcs between them share one direction.",
            "The first k that completes is the smallest feasible k because counts are tried in increasing order.",
        ],
        correctness:
            "A partial assignment satisfies both the properness and the direction rule by construction. The recursion tries every admissible color up to the symmetry-breaking limit, so if an oriented k-coloring exists it is found up to renaming colors. Trying k in increasing order makes the first success the oriented chromatic number.",
        complexityRationale:
            "With at most k colors per vertex there are O(k^V) assignments, and each color test scans the neighbors and their color pairs in O(V + E) per path. The oriented graph, assignment, and direction table all use O(V + E) space.",
        uses: [
            "Channel assignment with directional interference constraints",
            "Constraint satisfaction over signed or ordered domains",
            "Teaching homomorphisms to oriented graphs",
        ],
        references: [
            "Courcelle, The monadic second-order logic of graphs: oriented colorings, 1994",
            "Raspaud and Sopena, Good and semi-strong colorings of oriented planar graphs, Information Processing Letters 1994",
        ],
        workedExample:
            "A directed 4-cycle A->B->C->D->A cannot be 2-colored: the arcs between colors 1 and 2 would point both ways. With 3 colors it succeeds, so the oriented chromatic number is 3.",
    },
};

export default module;
