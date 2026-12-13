/**
 * tree-chromatic-symmetric-function.ts - Chromatic Symmetric Function of a Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The chromatic symmetric function X_G sums the monomial of color-class sizes
 * over all proper colorings, so its coefficient of a partition records how
 * many proper colorings have exactly those class sizes. Setting every variable
 * to one recovers the chromatic polynomial, but the partition data keeps the
 * shape of the color classes, which is what distinguishes non-isomorphic trees
 * with the same chromatic polynomial.
 *
 * On a tree the coefficient can be accumulated by enumerating proper
 * colorings in a canonical order: a vertex may reuse an existing color or open
 * exactly one new color, so each set partition is visited once and no factor
 * for swapping color names is overcounted.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(B * V) where B is the number of set partitions of V
 *   Space: O(V) for the coloring plus one entry per surviving partition
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being colored is YELLOW (comparing).
 *   - Colored vertices take a palette state per color class.
 *   - A completed proper coloring is BLUE (visited) before its coefficient is
 *     incremented (GREEN, sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every coefficient is a nonnegative integer.
 *   - Summing the coefficients gives the number of proper colorings with any
 *     number of colors.
 *   - Evaluating the monomial at x1 = x2 = ... = 1 gives the chromatic
 *     polynomial at that many colors.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface ChromaticSymmetricInput {
    parentMap?: Record<string, string | null>;
    ids?: string[];
}

const DEFAULT_PARENT_MAP: Record<string, string | null> = {
    B: "A",
    C: "B",
    D: "C",
    E: "D",
};
const DEFAULT_IDS = ["A", "B", "C", "D", "E"];

const PALETTE: EntityState[] = ["visited", "highlight", "active", "pivot", "comparing", "sorted"];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ChromaticSymmetricInput | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(task.parentMap ?? DEFAULT_PARENT_MAP),
    );
    const ids = task.ids ?? DEFAULT_IDS;
    const idSet = new Set(ids);
    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const adjacency = new Map<string, Set<string>>(ids.map((id) => [id, new Set<string>()]));
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent && idSet.has(parent)) {
            adjacency.get(id)?.add(parent);
            adjacency.get(parent)?.add(id);
        }
    }

    const color = new Map<string, number>();
    const coefficients = new Map<string, number>();
    let maxUsed = -1;
    let step = 0;
    let active: string | null = null;

    const partitionKey = (): string => {
        const sizes = new Map<number, number>();
        for (const value of color.values()) sizes.set(value, (sizes.get(value) ?? 0) + 1);
        return [...sizes.values()].sort((a, b) => b - a).join("+");
    };

    const factorial = (value: number): number => {
        let result = 1;
        for (let i = 2; i <= value; i += 1) result *= i;
        return result;
    };

    // The canonical enumeration visits one set partition per shape. A monomial
    // of that shape is produced once for every permutation of equal-sized
    // blocks, so the m-basis coefficient is the partition count times
    // prod(m_s!).
    const blockWeight = (key: string): number => {
        const parts = key.split("+").map(Number);
        const multiplicity = new Map<number, number>();
        for (const part of parts) multiplicity.set(part, (multiplicity.get(part) ?? 0) + 1);
        let weight = 1;
        for (const count of multiplicity.values()) weight *= factorial(count);
        return weight;
    };

    const coefficientList = (): string[] =>
        [...coefficients.entries()]
            .sort((a, b) => {
                const pa = a[0].split("+").map(Number);
                const pb = b[0].split("+").map(Number);
                if (pa.length !== pb.length) return pa.length - pb.length;
                for (let i = 0; i < pa.length; i += 1) {
                    if (pa[i] !== pb[i]) return (pb[i] ?? 0) - (pa[i] ?? 0);
                }
                return a[0].localeCompare(b[0]);
            })
            .map(([key, value]) => `${key}:${value}`);

    const snap = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
        final = false,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => {
            let state: EntityState;
            if (final) state = "sorted";
            else if (node.label === active) state = "comparing";
            else if (color.has(node.label)) state = PALETTE[(color.get(node.label) ?? 0) % PALETTE.length]!;
            else state = "unvisited";
            return { ...node, state };
        }),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta: {
            coloring: ids.map((id) => `${id}:${color.get(id) ?? "-"}`).join(" "),
            colorsUsed: maxUsed + 1,
            colorings: [...coefficients.values()].reduce((sum, value) => sum + value, 0),
            coefficients: coefficientList(),
            ...extra,
        },
    });

    yield snap(`Read a tree with ${ids.length} vertex/vertices and build adjacency.`, 0);

    function* assign(position: number): Generator<VisualFrame, void, unknown> {
        if (position === ids.length) {
            const key = partitionKey();
            const weight = blockWeight(key);
            active = null;
            yield snap(`A proper coloring is complete; its color classes have sizes ${key}.`, 4, {
                partition: key,
            });
            coefficients.set(key, (coefficients.get(key) ?? 0) + weight);
            yield snap(`Add ${weight} block permutation(s) to ${key}: coefficient ${coefficients.get(key)}.`, 5, {
                partition: key,
                weight,
                coefficient: coefficients.get(key) ?? 0,
            });
            return;
        }
        const vertex = ids[position] ?? "";
        active = vertex;
        const prohibited = new Set<number>();
        for (const neighbor of adjacency.get(vertex) ?? []) {
            if (color.has(neighbor)) prohibited.add(color.get(neighbor) ?? 0);
        }
        for (let value = 0; value <= maxUsed + 1; value += 1) {
            if (prohibited.has(value)) {
                yield snap(`Skip color ${value} on ${vertex}: a neighbor already uses it.`, 3, {
                    vertex,
                    color: value,
                });
                continue;
            }
            const previousMax = maxUsed;
            color.set(vertex, value);
            if (value > maxUsed) maxUsed = value;
            yield snap(`Color ${vertex} with ${value}.`, 2, { vertex, color: value });
            yield* assign(position + 1);
            color.delete(vertex);
            maxUsed = previousMax;
        }
    }

    yield snap("Enumerate colorings in canonical order: reuse a color or open one new color.", 1);
    yield* assign(0);

    active = null;
    yield snap(
        `The chromatic symmetric function has ${coefficients.size} nonzero partition coefficient(s).`,
        6,
        { partitions: coefficients.size },
        true,
    );
}

const module: AlgorithmModule = {
    id: "tree-chromatic-symmetric-function",
    name: "Tree Chromatic Symmetric Function",
    category: "tree",
    complexity: { time: "O(B * V)", space: "O(V + P)" },
    defaultInput: { parentMap: DEFAULT_PARENT_MAP, ids: DEFAULT_IDS },
    visualType: "tree",
    run,
    pseudocode: [
        "read the tree and build adjacency",
        "assign colors in a fixed vertex order using canonical labels",
        "for each vertex try an existing color or the next new color",
        "skip a color already used by a neighbor",
        "when every vertex is colored, group vertices by color class",
        "add the block-permutation weight to that partition's coefficient",
        "return the chromatic symmetric function coefficients",
    ],
    education: {
        intuition:
            "A proper coloring partitions the vertices into independent sets. The chromatic symmetric function remembers the sizes of those sets, not just how many colors were used. Because colors have no names, we can insist that the first vertex gets color zero and every new vertex either reuses a seen color or opens exactly the next one; that canonical rule lists each partition once.",
        invariants: [
            "Every partial coloring is proper: adjacent vertices never share a color.",
            "The used colors are always exactly 0 through maxUsed with no gaps.",
            "Each complete coloring contributes to exactly one partition coefficient.",
        ],
        correctness:
            "For any proper coloring, renaming colors by first appearance turns it into a canonical coloring with the same partition, and the canonical rule produces that representative exactly once per set partition. The search tries every allowed color at every vertex, so it visits every canonical proper coloring. A monomial of shape lambda is produced once per permutation of equal-sized blocks, so adding prod(m_s!) on completion accumulates exactly the m-basis coefficient of the chromatic symmetric function.",
        complexityRationale:
            "The canonical colorings correspond to set partitions refined by the independence constraint, at most B partitions, and each complete coloring does O(V) work to build the partition and update the map. The color map uses O(V) space and one coefficient entry is kept per surviving partition.",
        uses: [
            "Distinguishing trees that share a chromatic polynomial",
            "Computing a specialization of the symmetric function for small trees",
            "Teaching canonical-form enumeration without color-name overcounting",
        ],
        references: [
            "R. P. Stanley, A Symmetric Function Generalization of the Chromatic Polynomial of a Graph, Advances in Mathematics, 1995",
            "J. Aliste-Prieto, A. de Mier, and J. Zamora, On the Chromatic Symmetric Function of Trees, Electronic Journal of Combinatorics, 2018",
        ],
        workedExample:
            "On the path A-B-C, every proper coloring either uses three distinct colors or gives A and C the same color. A monomial x_a x_b x_c with three distinct colors is produced by all 3! assignments, so the coefficient of m(1,1,1) is 6. The shape 2+1 is produced once for each choice of the doubled color, so the coefficient of m(2,1) is 1.",
    },
};

export default module;
