/**
 * determinantal-point-process-greedy-map.ts - Greedy MAP for Determinantal Point Processes
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A determinantal point process (DPP) assigns each subset S a probability
 * proportional to det(L_S) for a positive semidefinite kernel L. High
 * probability subsets are both high quality (large diagonal entries) and
 * diverse (small cross terms). Finding the exact most probable subset is hard,
 * but a greedy rule is simple and effective: at each step add the item whose
 * conditional gain det(L_{S+j}) / det(L_S) is largest. The gain of every
 * remaining item is updated with a Schur complement after each pick.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k * n^3) for k selections from n items
 *   Space: O(n^2) for the kernel and O(n) for the gains
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per item shows its current conditional gain.
 *   - Selected items are green, the item just picked is yellow.
 *   - Metadata records the selected set and the determinant so far.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Solve A x = b for a small dense system with partial pivoting. */
function solveLinear(matrix: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const a = matrix.map((row, index) => [...row, rhs[index] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]![col]!) > Math.abs(a[pivot]![col]!)) {
                pivot = row;
            }
        }
        if (Math.abs(a[pivot]![col]!) < 1e-12) {
            continue;
        }
        [a[col], a[pivot]] = [a[pivot]!, a[col]!];
        const diagonal = a[col]![col]!;
        for (let j = col; j <= n; j += 1) {
            a[col]![j] = a[col]![j]! / diagonal;
        }
        for (let row = 0; row < n; row += 1) {
            if (row === col) {
                continue;
            }
            const factor = a[row]![col]!;
            if (factor === 0) {
                continue;
            }
            for (let j = col; j <= n; j += 1) {
                a[row]![j] = a[row]![j]! - factor * a[col]![j]!;
            }
        }
    }
    return a.map((row) => row[n] ?? 0);
}

/** Determinant of a small square matrix by elimination with pivoting. */
function determinant(matrix: number[][]): number {
    const n = matrix.length;
    const a = matrix.map((row) => [...row]);
    let sign = 1;
    let result = 1;
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]![col]!) > Math.abs(a[pivot]![col]!)) {
                pivot = row;
            }
        }
        if (Math.abs(a[pivot]![col]!) < 1e-12) {
            return 0;
        }
        if (pivot !== col) {
            [a[col], a[pivot]] = [a[pivot]!, a[col]!];
            sign = -sign;
        }
        result *= a[col]![col]!;
        for (let row = col + 1; row < n; row += 1) {
            const factor = a[row]![col]! / a[col]![col]!;
            for (let j = col; j < n; j += 1) {
                a[row]![j] = a[row]![j]! - factor * a[col]![j]!;
            }
        }
    }
    return sign * result;
}

/** Build gain bars with selected items and the current pick marked. */
function makeBars(
    gains: number[],
    selected: number[],
    current: number,
): VisualEntity[] {
    return gains.map((gain, index) => {
        let state: EntityState = "idle";
        if (index === current) {
            state = "highlight";
        } else if (selected.includes(index)) {
            state = "sorted";
        }
        return {
            id: `item-${index}`,
            type: "bar" as const,
            label: `i${index}=${gain.toFixed(3)}`,
            value: gain,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, selected: selected.includes(index), gain },
        };
    });
}

/** Greedy maximum a posteriori subset selection for a DPP. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { kernel?: number[][]; k?: number } | null) ?? {};
    const kernel: number[][] = task.kernel ?? [
        [1.0, 0.2, 0.1, 0.0, 0.0],
        [0.2, 1.0, 0.3, 0.1, 0.0],
        [0.1, 0.3, 1.0, 0.2, 0.1],
        [0.0, 0.1, 0.2, 1.0, 0.4],
        [0.0, 0.0, 0.1, 0.4, 1.0],
    ];
    const n = kernel.length;
    const k = Math.max(1, Math.min(Math.floor(task.k ?? 3), Math.max(1, n)));

    const gains: number[] = kernel.map((row, index) => row[index] ?? 0);
    const selected: number[] = [];
    let logDet = 0;
    let stepNumber = 0;

    yield {
        stepNumber: stepNumber++,
        entities: makeBars(gains, selected, -1),
        edges: [],
        description: `Greedy DPP MAP over ${n} items, selecting ${k}. The kernel diagonal sets the initial gains.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, k, selected: [], gains: [...gains], determinant: 1 },
    };

    yield {
        stepNumber: stepNumber++,
        entities: makeBars(gains, selected, -1),
        edges: [],
        description: `Start with an empty set S: every conditional gain equals the kernel diagonal.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { n, k, selected: [], gains: [...gains], determinant: 1 },
    };

    for (let pick = 1; pick <= k && selected.length < n; pick += 1) {
        yield {
            stepNumber: stepNumber++,
            entities: makeBars(gains, selected, -1),
            edges: [],
            description: `Selection ${pick} of ${k}: choose the largest gain outside S.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { pick, selected: [...selected], gains: [...gains] },
        };

        let best = -1;
        for (let index = 0; index < n; index += 1) {
            if (selected.includes(index)) {
                continue;
            }
            if (best < 0 || gains[index]! > gains[best]!) {
                best = index;
            }
        }
        if (best < 0) {
            break;
        }
        const chosenGain = Math.max(0, gains[best]!);
        yield {
            stepNumber: stepNumber++,
            entities: makeBars(gains, selected, best),
            edges: [],
            description: `Item ${best} has the largest gain ${chosenGain.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { pick, chosen: best, gain: chosenGain, gains: [...gains] },
        };

        selected.push(best);
        logDet += Math.log(Math.max(chosenGain, 1e-12));
        yield {
            stepNumber: stepNumber++,
            entities: makeBars(gains, selected, best),
            edges: [],
            description: `Added item ${best}; the selected determinant becomes ${Math.exp(logDet).toExponential(3)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: {
                pick,
                selected: [...selected],
                determinant: Number(Math.exp(logDet).toFixed(6)),
            },
        };

        const sub = selected.map((row) => selected.map((col) => kernel[row]![col]!));
        const solutions = selected.map((_unused, column) =>
            solveLinear(
                sub,
                selected.map((_row, index) => (index === column ? 1 : 0)),
            ),
        );
        yield {
            stepNumber: stepNumber++,
            entities: makeBars(gains, selected, -1),
            edges: [],
            description: `Solved the ${selected.length}-by-${selected.length} principal submatrix for the Schur complement.`,
            codeLineNumber: 5,
            layout: "array",
            meta: {
                pick,
                selected: [...selected],
                determinant: Number(determinant(sub).toFixed(6)),
                inverseDiagonal: solutions.map((column, index) => column[index]!),
            },
        };

        for (let index = 0; index < n; index += 1) {
            if (selected.includes(index)) {
                continue;
            }
            let explained = 0;
            for (let a = 0; a < selected.length; a += 1) {
                const row = selected[a]!;
                const left = kernel[row]![index]!;
                for (let b = 0; b < selected.length; b += 1) {
                    const col = selected[b]!;
                    explained += left * solutions[b]![a]! * kernel[col]![index]!;
                }
            }
            gains[index] = Math.max(0, kernel[index]![index]! - explained);
        }
        yield {
            stepNumber: stepNumber++,
            entities: makeBars(gains, selected, -1),
            edges: [],
            description: `Updated every remaining gain by subtracting the similarity already explained by S.`,
            codeLineNumber: 6,
            layout: "array",
            meta: { pick, selected: [...selected], gains: [...gains] },
        };
    }

    yield {
        stepNumber,
        entities: makeBars(gains, selected, -1),
        edges: [],
        description: `Done: selected items [${selected.join(", ")}] with determinant ${Math.exp(logDet).toExponential(3)}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: {
            n,
            k,
            selected: [...selected],
            determinant: Number(Math.exp(logDet).toFixed(6)),
            gains: [...gains],
        },
    };
}

/** The greedy DPP MAP module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Probabilities in a DPP come from determinants, and a determinant rewards a set whose items are individually strong but mutually different. The greedy rule exploits a clean identity: adding item j multiplies the determinant by a conditional gain that equals the item's diagonal minus how much of it is already explained by the chosen set. Pick the biggest gain, update the rest, repeat.",
        invariants: [
            "The determinant of the selected submatrix equals the product of the chosen gains.",
            "Every gain is a Schur complement of the selected principal submatrix, so it is nonnegative for a positive semidefinite kernel.",
            "Selected items are distinct and never reconsidered.",
        ],
        correctness:
            "For a positive definite matrix the Schur complement identity gives det(L_{S+j}) = det(L_S) * (L_jj - L_jS L_SS^{-1} L_Sj). The greedy choice maximizes that factor over j, so it maximizes the determinant after one more item. The product of the factors telescopes to det(L_S), which is why the recorded determinant can be checked against a direct determinant. Greedy is not exact in general, but it is monotone and never picks an item with a negative marginal contribution.",
        complexityRationale:
            "Each selection solves one linear system per selected row, each O(k^3), and updates O(n) gains with O(k^2) work each, giving O(k n^3) overall. The kernel is O(n^2) and the gains are O(n).",
        uses: [
            "Diverse document or image summarization",
            "Recommending a varied slate of products",
            "Sampling landmark points that spread over a data set",
        ],
        references: [
            "Kulesza and Taskar, Determinantal Point Processes for Machine Learning, 2012",
            "Chen, Zhang, and Zhou, Fast Greedy MAP Inference for Determinantal Point Process, NeurIPS 2018",
        ],
        workedExample:
            "With a five-item banded kernel and k = 3, the first pick has gain 1. After it, its neighbors lose the similarity they share with it, so a distant item with a smaller diagonal can now win. The recorded gains multiply exactly to the determinant of the three selected rows and columns.",
    },
    id: "determinantal-point-process-greedy-map",
    name: "Determinantal Point Process (Greedy MAP)",
    category: "ml-ai",
    complexity: { time: "O(k * n^3)", space: "O(n^2)" },
    defaultInput: {
        kernel: [
            [1.0, 0.2, 0.1, 0.0, 0.0],
            [0.2, 1.0, 0.3, 0.1, 0.0],
            [0.1, 0.3, 1.0, 0.2, 0.1],
            [0.0, 0.1, 0.2, 1.0, 0.4],
            [0.0, 0.0, 0.1, 0.4, 1.0],
        ],
        k: 3,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the similarity kernel L and the number k to select",
        "start with an empty set and gains equal to the diagonal",
        "for each of the k selections",
        "pick the item with the largest gain outside the set",
        "add it to the set and multiply the determinant by its gain",
        "solve the selected principal submatrix system",
        "update every remaining gain by subtracting explained similarity",
        "done: report the selected items and the determinant",
    ],
};

export default module;
