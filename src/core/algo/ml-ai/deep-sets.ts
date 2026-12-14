/**
 * deep-sets.ts - Deep Sets Permutation-Invariant Set Network
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Deep Sets processes a set by applying the same per-element embedding phi to
 * every member, pooling the embeddings with a commutative operation such as a
 * sum, and passing the pooled vector through an output network rho. Because the
 * pool ignores order, the whole function is invariant to how the set is listed,
 * yet it can still represent any continuous set function when the embedding is
 * wide enough.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * d) for n elements and d embedding features
 *   Space: O(n * d) for the stored embeddings
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds the input set, one cell per element.
 *   - Rows 1 and 2 hold the two embedding features phi(x) = (x, x squared).
 *   - Row 3 holds the running pooled sum and row 4 the scalar output.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    set?: number[];
    outWeight?: number[];
    bias?: number;
}

interface CellSpec {
    id: string;
    label: string;
    value: number;
    state: EntityState;
    row: number;
    col: number;
}

/** Turn cell specifications into grid entities. */
function makeCells(specs: CellSpec[]): VisualEntity[] {
    return specs.map((spec) => ({
        id: spec.id,
        type: "cell" as const,
        label: spec.label,
        value: spec.value,
        state: spec.state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: spec.row, col: spec.col },
    }));
}

/** The Deep Sets forward pass. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const set = Array.isArray(task.set)
        ? task.set.filter((v): v is number => typeof v === "number" && Number.isFinite(v))
        : [1, 2, 3, 4];
    const outWeight = task.outWeight ?? [1.5, -0.5];
    const bias = typeof task.bias === "number" ? task.bias : 0.25;

    const phi: number[][] = [];
    const pooled = [0, 0];
    let step = 0;

    const specs = (): CellSpec[] => {
        const cells: CellSpec[] = set.map((value, index) => ({
            id: `in-${index}`,
            label: `x${index + 1}=${value}`,
            value,
            state: "idle",
            row: 0,
            col: index,
        }));
        phi.forEach((embedding, index) => {
            cells.push({
                id: `phi0-${index}`,
                label: `phi0=${(embedding[0] ?? 0).toFixed(2)}`,
                value: embedding[0] ?? 0,
                state: "visited",
                row: 1,
                col: index,
            });
            cells.push({
                id: `phi1-${index}`,
                label: `phi1=${(embedding[1] ?? 0).toFixed(2)}`,
                value: embedding[1] ?? 0,
                state: "visited",
                row: 2,
                col: index,
            });
        });
        cells.push({
            id: "sum-0",
            label: `S0=${pooled[0].toFixed(2)}`,
            value: pooled[0],
            state: "highlight",
            row: 3,
            col: 0,
        });
        cells.push({
            id: "sum-1",
            label: `S1=${pooled[1].toFixed(2)}`,
            value: pooled[1],
            state: "highlight",
            row: 3,
            col: 1,
        });
        return cells;
    };

    yield {
        stepNumber: step,
        entities: makeCells(specs()),
        edges: [],
        description: `Initialize the pooled sum to (0, 0) for a set of ${set.length} elements.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { setSize: set.length, pooled0: pooled[0], pooled1: pooled[1] },
    };
    step += 1;

    for (let i = 0; i < set.length; i += 1) {
        const x = set[i] ?? 0;
        const base = specs();
        base.forEach((cell) => {
            if (cell.id === `in-${i}`) cell.state = "active";
        });
        yield {
            stepNumber: step,
            entities: makeCells(base),
            edges: [],
            description: `Visit element ${i + 1} of ${set.length}: x = ${x}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { index: i, value: x, pooled0: pooled[0], pooled1: pooled[1] },
        };
        step += 1;

        phi[i] = [x, x * x];
        const embedded = specs();
        embedded.forEach((cell) => {
            if (cell.id === `phi0-${i}` || cell.id === `phi1-${i}`) cell.state = "active";
        });
        yield {
            stepNumber: step,
            entities: makeCells(embedded),
            edges: [],
            description: `Embed x = ${x} as phi(x) = (${x}, ${x * x}).`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { index: i, phi0: x, phi1: x * x },
        };
        step += 1;

        pooled[0] += x;
        pooled[1] += x * x;
        yield {
            stepNumber: step,
            entities: makeCells(specs()),
            edges: [],
            description: `Add the embedding to the pool: sum = (${pooled[0].toFixed(2)}, ${pooled[1].toFixed(2)}).`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { index: i, pooled0: pooled[0], pooled1: pooled[1] },
        };
        step += 1;
    }

    const output = (outWeight[0] ?? 0) * pooled[0] + (outWeight[1] ?? 0) * pooled[1] + bias;
    const withOutput = specs();
    withOutput.push({
        id: "out-0",
        label: `y=${output.toFixed(3)}`,
        value: output,
        state: "sorted",
        row: 4,
        col: 0,
    });
    yield {
        stepNumber: step,
        entities: makeCells(withOutput),
        edges: [],
        description: `Apply the output network rho: ${outWeight[0]} * ${pooled[0].toFixed(2)} + ${outWeight[1]} * ${pooled[1].toFixed(2)} + ${bias} = ${output.toFixed(3)}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { output, pooled0: pooled[0], pooled1: pooled[1], bias },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(withOutput),
        edges: [],
        description: `Done: the set maps to ${output.toFixed(3)}, and any permutation of the input gives the same result.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { output, permutationInvariant: true },
    };
}

/** The Deep Sets module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Ordinary networks depend on the order of their inputs, which is wrong for a set. Deep Sets sidesteps this by scoring each element on its own, combining the scores with an operation that ignores order such as a sum, and then decoding the combined vector. Two sets with the same members but a different listing produce exactly the same pooled vector, so the final answer cannot depend on the listing.",
        invariants: [
            "Every element passes through the same embedding function phi, so no position has special weights.",
            "The pooled vector is the sum of the embeddings and is therefore unchanged by reordering.",
            "The output depends only on the pooled vector, so it is a function of the multiset of elements.",
        ],
        correctness:
            "Permutation invariance follows directly from commutativity of addition: reordering the elements only reorders the summands. The representation theorem of Zaheer et al. shows that any continuous permutation-invariant function of a set can be written as rho of a sum of per-element embeddings, provided the embedding dimension is large enough, so the architecture is not merely invariant but also universal for this class.",
        complexityRationale:
            "Each of the n elements is embedded with a constant number of arithmetic operations per feature, giving O(n * d) time. All embeddings are kept for the visualization, which costs O(n * d) space; the algorithm itself needs only the running pooled vector.",
        uses: [
            "Point-cloud classification and segmentation",
            "Learning on molecule and particle sets",
            "Set-based anomaly detection and population statistics",
        ],
        references: [
            "Zaheer et al., Deep Sets, Advances in Neural Information Processing Systems, 2017",
            "Wagstaff et al., On the Limitations of Representing Functions on Sets, ICML, 2019",
        ],
        workedExample:
            "For the set {1, 2, 3} with phi(x) = (x, x squared) the pool is (6, 14). With rho(s) = 1.5*s0 - 0.5*s1 + 0.25 the output is 1.5*6 - 0.5*14 + 0.25 = 2.25, the same value that the set {3, 1, 2} produces.",
    },
    id: "deep-sets",
    name: "Deep Sets",
    category: "ml-ai",
    complexity: { time: "O(n * d)", space: "O(n * d)" },
    defaultInput: { set: [1, 2, 3, 4], outWeight: [1.5, -0.5], bias: 0.25 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the pooled sum vector to zero",
        "for each element x in the set",
        "compute the embedding phi(x) = (x, x squared)",
        "add phi(x) to the pooled sum",
        "apply the output network rho to the pooled sum",
        "done: report the permutation-invariant output",
    ],
};

export default module;
