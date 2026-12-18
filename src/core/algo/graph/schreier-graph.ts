/**
 * schreier-graph.ts - Schreier Graph of a Group Action
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A group acting on a set produces a graph called the Schreier graph. The
 * vertices are the elements of one orbit, and every generator g contributes a
 * directed edge x -> g(x) for each orbit element x. When the action is free,
 * the Schreier graph is the Cayley graph of the group; when it is not, several
 * group elements collapse onto the same orbit element and the graph is
 * smaller. This module acts with permutations on fixed-size subsets and
 * explores the orbit breadth-first.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(|orbit| * |generators| * n)
 *   Space: O(|orbit| * n) for the stored subsets and edges
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The subset currently being expanded is YELLOW (comparing).
 *   - Subsets already discovered are BLUE (visited).
 *   - Subsets queued but not expanded are PINK (highlight).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface Task {
    n?: number;
    k?: number;
    generators?: number[][];
    start?: number[];
}

const DEFAULT_N = 4;
const DEFAULT_K = 2;
const DEFAULT_GENERATORS: number[][] = [
    [1, 0, 2, 3],
    [0, 2, 1, 3],
    [0, 1, 3, 2],
];
const DEFAULT_START = [0, 1];

const keyOf = (subset: number[]): string => subset.join(",");
const labelOf = (subset: number[]): string => subset.join("");

function isPermutation(value: unknown, n: number): value is number[] {
    if (!Array.isArray(value) || value.length !== n) return false;
    const seen = new Set<number>();
    for (const item of value) {
        if (!Number.isInteger(item) || item < 0 || item >= n || seen.has(item)) return false;
        seen.add(item);
    }
    return true;
}

function isSubset(value: unknown, n: number, k: number): value is number[] {
    if (!Array.isArray(value) || value.length !== k) return false;
    const seen = new Set<number>();
    for (const item of value) {
        if (!Number.isInteger(item) || item < 0 || item >= n || seen.has(item)) return false;
        seen.add(item);
    }
    return true;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const n = Number.isInteger(task.n) && (task.n as number) > 0 ? (task.n as number) : DEFAULT_N;
    const k =
        Number.isInteger(task.k) && (task.k as number) > 0 && (task.k as number) <= n
            ? (task.k as number)
            : Math.min(DEFAULT_K, n);
    const rawGenerators = Array.isArray(task.generators) ? task.generators : [];
    const generators = rawGenerators.filter((generator) => isPermutation(generator, n));
    const useGenerators =
        generators.length > 0
            ? generators
            : DEFAULT_GENERATORS.filter((generator) => isPermutation(generator, n));
    const start = isSubset(task.start, n, k)
        ? [...(task.start as number[])].sort((a, b) => a - b)
        : Array.from({ length: k }, (_, i) => i);

    const apply = (generator: number[], subset: number[]): number[] =>
        subset.map((item) => generator[item] as number).sort((a, b) => a - b);

    const orbit: number[][] = [];
    const order = new Map<string, number>();
    const queue: number[][] = [];
    const edges: Array<{ from: number[]; to: number[]; generator: number }> = [];
    const add = (subset: number[]): void => {
        const key = keyOf(subset);
        if (order.has(key)) return;
        order.set(key, orbit.length);
        orbit.push(subset);
        queue.push(subset);
    };
    add(start);

    const visualEdges: VisualEdge[] = [];
    let step = 0;
    // shortcut: the orbit can be exponential in n, so cap its size.
    const MAX_ORBIT = 2000;
    let capped = false;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: MetaValue,
        options: { current?: number[]; frontier?: number[][] } = {},
    ): VisualFrame => {
        const currentLabel = options.current ? labelOf(options.current) : null;
        const frontier = new Set((options.frontier ?? []).map(labelOf));
        const discovered = new Set(orbit.map(labelOf));
        const entities = makeGraphNodes(orbit.map(labelOf)).map((node) => {
            let state: EntityState = discovered.has(node.label) ? "visited" : "unvisited";
            if (frontier.has(node.label)) state = "highlight";
            if (node.label === currentLabel) state = "comparing";
            return { ...node, state };
        });
        return {
            stepNumber: step++,
            entities,
            edges: visualEdges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                orbit: orbit.map(labelOf),
                vertexCount: orbit.length,
                edgeCount: edges.length,
                ...((meta as Record<string, MetaValue>) ?? {}),
            },
        };
    };

    yield snapshot(
        `Read n = ${n}, k = ${k}, and ${useGenerators.length} generator permutation(s).`,
        0,
        { n, k, generators: useGenerators.length },
    );
    yield snapshot(
        `Start the orbit at {${start.join(", ")}}.`,
        1,
        { start: labelOf(start) },
        { current: start, frontier: [start] },
    );

    while (queue.length > 0) {
        if (orbit.length >= MAX_ORBIT) {
            capped = true;
            break;
        }
        const subset = queue.shift() as number[];
        for (let generator = 0; generator < useGenerators.length; generator += 1) {
            const image = apply(useGenerators[generator] as number[], subset);
            yield snapshot(
                `Apply generator g${generator} to {${subset.join(", ")}}: the image is {${image.join(", ")}}.`,
                2,
                { from: labelOf(subset), to: labelOf(image), generator: generator },
                { current: subset, frontier: queue },
            );
            const isNew = !order.has(keyOf(image));
            if (isNew) {
                add(image);
                yield snapshot(
                    `{${image.join(", ")}} was not in the orbit, so enqueue it.`,
                    3,
                    { added: labelOf(image) },
                    { current: subset, frontier: queue },
                );
            }
            edges.push({ from: subset, to: image, generator });
            visualEdges.push({
                id: `edge-${edges.length - 1}`,
                sourceId: `node-${labelOf(subset)}`,
                targetId: `node-${labelOf(image)}`,
                label: `g${generator}`,
                state: "idle",
                directed: true,
            });
            yield snapshot(
                `Add the directed edge {${subset.join(", ")}} -> {${image.join(", ")}} labeled g${generator}.`,
                4,
                { edge: `${labelOf(subset)}->${labelOf(image)}`, generator: generator },
                { current: subset, frontier: queue },
            );
        }
    }

    yield snapshot(
        capped
            ? `Orbit size reached the cap of ${MAX_ORBIT}; exploration stopped early.`
            : "The orbit queue is empty; no generator produces a new subset.",
        5,
        { capped },
    );
    yield snapshot(
        `Done: the ${capped ? "partial " : ""}Schreier graph has ${orbit.length} vertices and ${edges.length} generator edges.`,
        6,
        { degrees: orbit.map((subset) => useGenerators.length), start: labelOf(start), capped },
    );
}

const module: AlgorithmModule = {
    id: "schreier-graph",
    name: "Schreier Graph",
    category: "graph",
    complexity: { time: "O(|orbit| * |generators| * n)", space: "O(|orbit| * n)" },
    defaultInput: {
        n: DEFAULT_N,
        k: DEFAULT_K,
        generators: DEFAULT_GENERATORS,
        start: DEFAULT_START,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the set size n, the subset size k, and the generator permutations",
        "start the orbit with the initial subset",
        "take the next orbit element and apply each generator",
        "if the image is new, add it to the orbit queue",
        "add a labeled edge from the element to its image",
        "repeat until every generator of every orbit element is processed",
        "done: the Schreier graph is built",
    ],
    education: {
        intuition:
            "A group action moves points around a set. Recording, for every point and every generator, where the point goes, draws a graph whose vertices are the points of one orbit and whose edges are the moves. If no move ever returns to a previously seen configuration, this is exactly the Cayley graph; repeated configurations merge group elements and shrink the picture into a Schreier graph.",
        invariants: [
            "Every vertex in the orbit is reachable from the start by a product of generators.",
            "Each generator contributes exactly one outgoing edge per orbit element, including self-loops.",
            "The orbit contains an element exactly once, keyed by its sorted subset.",
        ],
        correctness:
            "The queue explores images of known orbit elements, so every produced subset is reachable from the start. Conversely, any reachable subset has a shortest generator word, and induction on that word's length places its last element in the queue before it is generated. The orbit is therefore exactly the reachable set. One edge is appended for every (element, generator) pair, which is the definition of the Schreier graph.",
        complexityRationale:
            "There are |orbit| elements and |generators| moves per element. Applying a permutation to a subset costs O(n) with sorting on a small range, so the total is O(|orbit| * |generators| * n). Storing the orbit and the edge list costs O(|orbit| * n).",
        uses: [
            "Studying stabilizers and coset spaces of permutation groups",
            "Modeling configuration graphs of puzzles and token arrangements",
            "Analyzing interconnection networks built from group actions",
        ],
        references: [
            "Schreier, Die Untergruppen der freien Gruppen, Abhandlungen aus dem Mathematischen Seminar der Universität Hamburg 1927",
            "Dixon and Mortimer, Permutation Groups, Springer 1996",
        ],
        workedExample:
            "Let S4 act on the six 2-subsets of {0,1,2,3} with the three adjacent transpositions. Starting from {0,1}, the orbit is all six pairs. Each pair has three outgoing edges, one per generator, so the Schreier graph has six vertices and eighteen edges. The stabilizer of a pair has size four, which is why the orbit is smaller than the 24 group elements of the Cayley graph.",
    },
};

export default module;
