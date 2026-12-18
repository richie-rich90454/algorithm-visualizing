/**
 * circle-graph-recognition.ts - Circle Graph Recognition by Chord Diagrams
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A circle graph (also called an overlap graph) is the intersection graph of
 * chords of a circle: one chord per vertex, and two vertices are adjacent
 * exactly when their chords cross. Equivalently, a circle graph is described
 * by a double occurrence word, a circular word in which every vertex appears
 * exactly twice. Two vertices are adjacent when exactly one occurrence of one
 * lies between the two occurrences of the other.
 *
 * Recognition is a backtracking search over such words. Chords are placed one
 * at a time into two free slots. A placement survives only if the new chord
 * crosses exactly the already placed neighbors of the vertex. Rotational
 * symmetry lets the first occurrence of the first chord sit at slot zero.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  exponential in the number of vertices; at most (2n)!/2^n words
 *   Space: O(n) for the word, adjacency, and recursion stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Chords already placed are GREEN (visited).
 *   - The chord being placed is YELLOW (comparing).
 *   - Edges from the current chord to placed neighbors are BLUE (active).
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface Task {
    ids?: unknown;
    edges?: unknown;
}

const DEFAULT_IDS = ["1", "2", "3", "4", "5"];
const DEFAULT_EDGES: Array<[string, string]> = [
    ["1", "2"],
    ["2", "3"],
    ["3", "4"],
    ["4", "5"],
];

function readPairs(raw: unknown): Array<[string, string]> {
    if (!Array.isArray(raw)) {
        return [];
    }
    const pairs: Array<[string, string]> = [];
    for (const item of raw) {
        if (
            Array.isArray(item) &&
            typeof item[0] === "string" &&
            typeof item[1] === "string" &&
            item[0] !== item[1]
        ) {
            pairs.push([item[0], item[1]]);
        }
    }
    return pairs;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const pairs = Array.isArray(task.edges) ? readPairs(task.edges) : DEFAULT_EDGES;
    const rawIds = Array.isArray(task.ids)
        ? task.ids.filter((id): id is string => typeof id === "string")
        : [];
    const ids = [
        ...new Set([...rawIds, ...(rawIds.length === 0 ? DEFAULT_IDS : []), ...pairs.flat()]),
    ];
    const n = ids.length;
    const index = new Map(ids.map((id, i) => [id, i]));
    const neighbors = ids.map(() => new Set<number>());
    const simple: Record<string, string[]> = {};
    for (const id of ids) {
        simple[id] = [];
    }
    for (const [a, b] of pairs) {
        const u = index.get(a);
        const v = index.get(b);
        if (u === undefined || v === undefined || u === v) {
            continue;
        }
        neighbors[u]?.add(v);
        neighbors[v]?.add(u);
        simple[a]?.push(b);
        simple[b]?.push(a);
    }

    const nodes = makeGraphNodes(ids);
    const edges = makeGraphEdges(simple);
    for (const edge of edges) {
        edge.directed = false;
    }

    const slots = 2 * n;
    const word: Array<number | null> = new Array(slots).fill(null);
    const position = ids.map(() => [-1, -1] as [number, number]);
    let found: number[] | null = null;
    let attempts = 0;
    const budget = 2_000_000;

    const frames: VisualFrame[] = [];
    let step = 0;
    let frameBudget = 160;

    const snap = (
        current: number,
        line: number,
        description: string,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame | null => {
        if (frameBudget <= 0) {
            return null;
        }
        frameBudget -= 1;
        const placedMask = position.map(([a]) => (a >= 0 ? 1 : 0));
        return {
            stepNumber: step++,
            entities: nodes.map((node, i) => {
                let state: EntityState = placedMask[i] === 1 ? "visited" : "unvisited";
                if (i === current) {
                    state = "comparing";
                }
                return { ...node, state };
            }),
            edges: edges.map((edge) => {
                const u = index.get(edge.sourceId.replace("node-", "")) ?? 0;
                const v = index.get(edge.targetId.replace("node-", "")) ?? 0;
                const active =
                    (u === current && placedMask[v] === 1) ||
                    (v === current && placedMask[u] === 1);
                return { ...edge, state: active ? "active" : "idle" };
            }),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                attempts,
                placed: placedMask.filter((v) => v === 1).length,
                word: word
                    .map((value) => (value === null ? "_" : (ids[value] as string)))
                    .join(" "),
                ...extra,
            },
        };
    };

    const push = (frame: VisualFrame | null): void => {
        if (frame) {
            frames.push(frame);
        }
    };

    push(
        snap(-1, 0, `Read ${n} vertex/vertices and ${edges.length / 2} undirected edge(s).`, {
            vertices: n,
        }),
    );
    push(
        snap(
            -1,
            1,
            "A circle graph is represented by a double occurrence word: each vertex appears twice.",
        ),
    );

    const crosses = (a: [number, number], b: [number, number]): boolean => {
        const [p, q] = a;
        const [r, s] = b;
        const insideR = r > p && r < q;
        const insideS = s > p && s < q;
        return insideR !== insideS;
    };

    const place = (k: number): boolean => {
        if (found) {
            return true;
        }
        if (k === n) {
            found = [...(word as number[])];
            return true;
        }
        if (attempts > budget) {
            return false;
        }
        push(snap(k, 2, `Place chord ${ids[k]} into two free slots.`));

        let rejected = false;
        let accepted = false;
        for (let p = 0; p < slots; p += 1) {
            if (k === 0 && p !== 0) {
                break;
            }
            if (word[p] !== null) {
                continue;
            }
            for (let q = p + 1; q < slots; q += 1) {
                if (word[q] !== null) {
                    continue;
                }
                attempts += 1;
                if (attempts > budget) {
                    return false;
                }
                const candidate: [number, number] = [p, q];
                let valid = true;
                for (let i = 0; i < k; i += 1) {
                    const expected = neighbors[k]?.has(i) ?? false;
                    const actual = crosses(candidate, position[i] as [number, number]);
                    if (expected !== actual) {
                        valid = false;
                        break;
                    }
                }
                if (!valid) {
                    if (!rejected) {
                        rejected = true;
                        push(
                            snap(
                                k,
                                4,
                                `Chord ${ids[k]} at slots ${p} and ${q} crosses the wrong placed chords; try the next pair.`,
                                { slotsPair: `${p}-${q}` },
                            ),
                        );
                    }
                    continue;
                }

                word[p] = k;
                word[q] = k;
                position[k] = [p, q];
                if (!accepted) {
                    accepted = true;
                    push(
                        snap(
                            k,
                            3,
                            `Chord ${ids[k]} at slots ${p} and ${q} crosses exactly its placed neighbors.`,
                            { slotsPair: `${p}-${q}` },
                        ),
                    );
                }
                if (place(k + 1)) {
                    return true;
                }
                word[p] = null;
                word[q] = null;
                position[k] = [-1, -1];
                push(
                    snap(
                        k,
                        4,
                        `No completion below chord ${ids[k]} at ${p}-${q}; undo and continue.`,
                    ),
                );
            }
        }
        return false;
    };

    place(0);

    const finalWord =
        found === null ? "" : (found as number[]).map((value) => ids[value] as string).join(" ");
    const capped = found === null && attempts >= budget;
    frames.push({
        stepNumber: step++,
        entities: nodes.map((node) => ({
            ...node,
            state: (found === null ? "error" : "sorted") as EntityState,
        })),
        edges: edges.map((edge) => ({
            ...edge,
            state: (found === null ? "idle" : "path") as EntityState,
        })),
        description:
            found !== null
                ? `Done: the word ${finalWord} realizes the graph as a chord diagram.`
                : capped
                  ? `Search budget of ${budget} attempts exhausted: no chord diagram was found, so circle-graph membership is undecided.`
                  : `Done: no chord diagram realizes this graph, so it is not a circle graph.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: {
            found: found !== null,
            word: finalWord,
            attempts,
            complete: !capped,
        },
    });

    for (const frame of frames) {
        yield frame;
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Draw one chord per vertex inside a circle. Two vertices are adjacent when their chords cross. Sliding the endpoints around the circle gives a circular word in which every vertex appears twice, and crossing is a purely combinatorial property of that word: exactly one copy of one vertex lies between the two copies of the other. Recognition is therefore a search for a double occurrence word with the prescribed crossing pattern.",
        invariants: [
            "Every vertex occupies exactly two slots of the word.",
            "A placed chord crosses a previously placed chord exactly when the graph asks for that edge.",
            "Fixing the first occurrence of the first chord at slot zero loses no solution, because the circle can be rotated.",
        ],
        correctness:
            "A chord diagram is precisely a double occurrence word, and its crossing graph is the input graph, so a complete word found by the search is a certificate of being a circle graph. Conversely, any chord diagram can be rotated so that the first copy of the first chord is at slot zero, and the search tries every placement of the remaining copies while checking crossings against the already placed chords. Since a chord's crossings with earlier chords never change later, rejecting a placement cannot discard a valid completion. The search is exhaustive, so failure means no diagram exists.",
        complexityRationale:
            "The search space is bounded by the number of double occurrence words, at most (2n)! divided by 2^n, and each placement checks at most n earlier chords. The word, position table, and recursion stack are linear in n. The implementation stops emitting frames after a fixed budget, but the search itself remains exact up to its safety cap.",
        uses: [
            "Recognizing circle graphs in graph classes and decomposition pipelines",
            "Analyzing double occurrence words from genome rearrangement and interlace polynomials",
            "Modeling overlap relations between intervals, such as arcs on a circle",
            "Testing whether an intersection pattern is representable by chords",
        ],
        references: [
            "A. Bouchet, Circle graph obstructions, Journal of Combinatorial Theory B (1994)",
            "L. Lovasz, A note on the intersection of chords, 1983",
            "M. C. Golumbic, Algorithmic Graph Theory and Perfect Graphs, Chapter 11",
        ],
        workedExample:
            "The word 1 2 1 3 2 4 3 5 4 5 places chord 1 at slots 1 and 3, so only chord 2 lies between them: 1 is adjacent to 2. Chord 2 spans slots 2 and 5 and contains chord 1 and chord 3 once each, so it is adjacent to both. Continuing, the crossing graph is the path 1-2-3-4-5.",
    },
    id: "circle-graph-recognition",
    name: "Circle Graph Recognition",
    category: "graph",
    complexity: { time: "O((2n)!/2^n) worst case", space: "O(n)" },
    defaultInput: { ids: DEFAULT_IDS, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph vertices and edges",
        "a chord diagram is a double occurrence word of the vertices",
        "place the next chord into two free positions",
        "accept only if it crosses exactly its already placed neighbors",
        "otherwise try the next pair, or undo and return to the previous chord",
        "done: report the first complete word or that none exists",
    ],
};

export default module;
