/**
 * symmetry-breaking.ts – Symmetry Breaking by Value Precedence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Many search problems have solutions that are mere relabelings of one another.
 * Graph coloring is the classic case: swapping two color names maps every valid
 * coloring to another valid one. Value precedence breaks that symmetry without
 * losing solutions: color c may be used on a vertex only if c is at most one
 * more than the largest color used so far. Every orbit of colorings then has
 * exactly one representative, so the search tree shrinks by roughly k! while
 * the number of representatives stays the number of orbits.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(|V|! / symmetry) in the worst case, far below the unsymmetrized tree
 *   Space: O(|V|) for the coloring stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being colored is YELLOW (comparing).
 *   - Colors already committed are PINK (visited).
 *   - A completed solution turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Sound and complete for counting orbits: one representative per orbit.
 *   - Requires a vertex order and a color order, both fixed here.
 *   - Works for any constraint whose solutions are closed under color renaming.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const VERTICES = 4;
const ADJACENCY: number[][] = [
    [1, 3],
    [0, 2],
    [1, 3],
    [2, 0],
];

function makeBars(color: number[], active: number, solution: boolean): VisualEntity[] {
    return color.map((value, index) => ({
        id: `vertex-${index}`,
        type: "bar" as const,
        label: value < 0 ? "?" : String(value),
        value: value < 0 ? 0 : value + 1,
        state: (solution
            ? "sorted"
            : index === active
              ? "comparing"
              : value >= 0
                ? "visited"
                : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { vertex: index, color: value },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const config = (input as { colors?: number } | null) ?? {};
    const colors =
        typeof config.colors === "number" && config.colors >= 1 && config.colors <= 5
            ? Math.floor(config.colors)
            : 3;

    const color: number[] = new Array<number>(VERTICES).fill(-1);
    let maxUsed = -1;
    let solutions = 0;
    let nodes = 0;
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        active = -1,
        solution = false,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(color, active, solution),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { colors, maxUsed, solutions, nodes, ...extra },
    });

    function* recurse(vertex: number): Generator<VisualFrame, void, unknown> {
        nodes += 1;
        yield frame(`recurse(${vertex}) with maxUsed = ${maxUsed}.`, 2, vertex);
        step += 1;

        if (vertex === VERTICES) {
            solutions += 1;
            yield frame(`Solution ${solutions}: [${color.join(", ")}].`, 2, -1, true);
            step += 1;
            return;
        }

        const limit = Math.min(colors - 1, maxUsed + 1);
        yield frame(`Only colors 0..${limit} can be new names at vertex ${vertex}.`, 3, vertex);
        step += 1;

        for (let candidate = 0; candidate <= limit; candidate += 1) {
            yield frame(`Try color ${candidate} on vertex ${vertex}.`, 4, vertex);
            step += 1;

            const compatible = (ADJACENCY[vertex] ?? []).every(
                (neighbor) => color[neighbor] !== candidate,
            );
            yield frame(
                compatible
                    ? `Color ${candidate} does not clash with a neighbor of ${vertex}.`
                    : `Color ${candidate} clashes with a neighbor of ${vertex}; skip it.`,
                5,
                vertex,
            );
            step += 1;
            if (!compatible) continue;

            color[vertex] = candidate;
            const saved = maxUsed;
            maxUsed = Math.max(maxUsed, candidate);
            yield frame(`Assign vertex ${vertex} ← ${candidate}.`, 5, vertex);
            step += 1;

            yield* recurse(vertex + 1);

            color[vertex] = -1;
            maxUsed = saved;
            yield frame(`Undo vertex ${vertex}.`, 5, vertex);
            step += 1;
        }
    }

    yield frame(`Coloring a 4-cycle with ${colors} colors; vertex order 0, 1, 2, 3.`, 0);
    step += 1;
    yield frame("Start with maxUsed = -1 and every vertex uncolored.", 1);
    step += 1;

    yield* recurse(0);

    yield frame(
        `Done: ${solutions} symmetry-free solution(s) out of ${nodes} search node(s).`,
        6,
        -1,
        false,
        {
            orbitCount: solutions,
        },
    );
}

const module: AlgorithmModule = {
    id: "symmetry-breaking",
    name: "Symmetry Breaking (Value Precedence)",
    category: "searching",
    complexity: { time: "O(|V|! / k!)", space: "O(|V|)" },
    defaultInput: { colors: 3 },
    visualType: "array",
    run,
    pseudocode: [
        "start: graph G, k colors, vertex order",
        "maxUsed ← -1; leave every vertex uncolored",
        "recurse(v): if v = n, record a symmetry-free solution and return",
        "limit ← min(k-1, maxUsed+1)",
        "for c ← 0 to limit:",
        "  if c differs from every colored neighbor of v: color[v] ← c; maxUsed ← max(maxUsed, c); recurse(v+1); then uncolor v and restore maxUsed",
        "done: report the number of symmetry-free solutions",
    ],
    education: {
        intuition:
            "If two colors never appear in a fixed order, the search tries the same shape many times under different names. Value precedence forces the first new color to be 0, the next new color to be 1, and so on. The search then visits one representative of each color-renaming orbit instead of all k! relabelings, and no orbit is lost because any solution can be renamed into this canonical form.",
        invariants: [
            "The used colors always form the prefix 0, 1, ..., maxUsed.",
            "Every partial assignment extends to a canonical representative if any extension exists.",
            "Adjacent vertices never share a color.",
        ],
        correctness:
            "Given any proper coloring, rename its colors by order of first appearance. The renamed coloring is proper, uses the same partition of vertices, and satisfies value precedence, so every orbit has at least one representative. Two distinct canonical colorings cannot be in the same orbit, because renaming preserves the first-appearance order, so each orbit has exactly one. Hence the count equals the number of orbits.",
        complexityRationale:
            "Without symmetry breaking the tree has O(k^|V|) leaves. Value precedence caps the branching factor at the number of colors already used plus one, which removes the k! relabeling factor and leaves O(k^|V| / k!) representative leaves. The recursion stores one color per vertex, O(|V|) space.",
        uses: [
            "Graph coloring and register allocation",
            "Model checking with symmetric processes",
            "Constraint programming over interchangeable values",
        ],
        references: [
            "Puget, On the Satisfiability of Symmetrical Constrained Satisfaction Problems, ISMIS, 1993",
            "Crawford, Ginsberg, Luks, and Roy, Symmetry-Breaking Predicates for Search Problems, KR, 1996",
            "Rossi, van Beek, and Walsh, Handbook of Constraint Programming, Chapter 10",
        ],
        workedExample:
            "A 4-cycle has 18 proper 3-colorings. Under color renaming they fall into 3 orbits, and value precedence finds exactly those 3 representatives: the colorings that use colors in first-appearance order.",
    },
};

export default module;
