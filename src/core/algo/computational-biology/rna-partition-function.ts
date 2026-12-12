/**
 * rna-partition-function.ts – RNA Partition Function (McCaskill)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A secondary structure is a set of Watson-Crick or wobble pairs that do not
 * cross. Nussinov asks for the single structure with the most pairs, but the
 * physically meaningful quantity is the sum of Boltzmann weights over every
 * structure, the partition function Z. Its logarithm gives the ensemble free
 * energy, and the same recurrence in the max-plus semiring gives the minimum
 * free energy. McCaskill's dynamic program fills a triangular table where
 * entry (i, j) combines the case "j is unpaired" with every case "j pairs
 * with k", multiplying the independent left and inner subproblems.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) – O(n^2) intervals, each scanning O(n) partners
 *   Space: O(n^2) – the triangular table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per interval (i, j) with i <= j.
 *   - The interval being computed is YELLOW; finished intervals are GREEN.
 *   - The final frame reports Z, the ensemble energy and the minimum energy.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Z is at least 1 because the empty structure always contributes.
 *   - Every valid noncrossing pairing is counted exactly once.
 *   - The ensemble energy is at most the minimum free energy.
 *   - With every weight equal to 1, Z equals the number of noncrossing matchings.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_SEQUENCE = "GGGAAACC";

function pairWeight(a: string, b: string): number {
    const canonical =
        (a === "A" && b === "U") ||
        (a === "U" && b === "A") ||
        (a === "G" && b === "C") ||
        (a === "C" && b === "G");
    if (canonical) return Math.exp(1);
    const wobble = (a === "G" && b === "U") || (a === "U" && b === "G");
    return wobble ? Math.exp(0.5) : 0;
}

function makeCells(
    Q: number[][],
    done: boolean[][],
    n: number,
    current: [number, number] | null,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let i = 0; i < n; i += 1) {
        for (let j = i; j < n; j += 1) {
            const isCurrent = current !== null && current[0] === i && current[1] === j;
            const state: EntityState = isCurrent ? "comparing" : done[i]?.[j] ? "sorted" : "idle";
            cells.push({
                id: `cell-${i}-${j}`,
                type: "cell",
                label: done[i]?.[j] ? ((Q[i] as number[])[j] as number).toFixed(3) : "·",
                value: done[i]?.[j] ? ((Q[i] as number[])[j] as number) : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: i, col: j },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { sequence?: string } | null) ?? {};
    const sequence = (task.sequence ?? DEFAULT_SEQUENCE).toUpperCase().replace(/[^ACGU]/g, "");
    const n = sequence.length;
    const Q: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    const M: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    const done: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
    const get = (i: number, j: number): number =>
        i > j ? 1 : i < 0 || j < 0 ? 1 : i >= n || j >= n ? 1 : (Q[i]?.[j] ?? 1);
    const getMax = (i: number, j: number): number => (i > j ? 0 : (M[i]?.[j] ?? 0));

    let step = 0;
    const snap = (
        description: string,
        line: number,
        current: [number, number] | null = null,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(Q, done, n, current),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { sequence, length: n, pairs: 0, ...meta },
    });

    yield snap(`Folding ${n} nucleotides; the empty interval has partition function 1.`, 0);

    if (n === 0) {
        yield snap(
            "An empty sequence has exactly one structure, the empty one, so Z = 1.",
            5,
            null,
            {
                partitionFunction: 1,
                ensembleEnergy: 0,
                minimumFreeEnergy: 0,
            },
        );
        return;
    }

    for (let length = 1; length <= n; length += 1) {
        yield snap(`Intervals of length ${length}.`, 1, null, { length });
        for (let i = 0; i + length - 1 < n; i += 1) {
            yield snap(`Left end i = ${i} with length ${length}.`, 2, null, { i, length });
            const j = i + length - 1;
            yield snap(`Interval [${i}, ${j}].`, 3, [i, j], { i, j });

            let value = get(i, j - 1);
            let best = getMax(i, j - 1);
            let partners = 0;
            for (let k = i; k < j; k += 1) {
                const weight = pairWeight(sequence[k] as string, sequence[j] as string);
                if (weight <= 0) continue;
                partners += 1;
                value += get(i, k - 1) * weight * get(k + 1, j - 1);
                best = Math.max(best, getMax(i, k - 1) + Math.log(weight) + getMax(k + 1, j - 1));
            }
            Q[i]![j] = value;
            M[i]![j] = best;
            done[i]![j] = true;
            yield snap(
                `Q[${i}][${j}] = ${value.toFixed(4)} from the unpaired case plus ${partners} pairing partner(s).`,
                4,
                [i, j],
                { i, j, value: Number(value.toFixed(6)), partners },
            );
        }
    }

    const partitionFunction = get(0, n - 1);
    const minimumFreeEnergy = -getMax(0, n - 1);
    const ensembleEnergy = -Math.log(partitionFunction);
    yield snap(
        `Done: Z = ${partitionFunction.toFixed(4)}, ensemble energy = ${ensembleEnergy.toFixed(4)}, minimum free energy = ${minimumFreeEnergy.toFixed(4)}.`,
        5,
        null,
        {
            partitionFunction: Number(partitionFunction.toFixed(6)),
            ensembleEnergy: Number(ensembleEnergy.toFixed(6)),
            minimumFreeEnergy: Number(minimumFreeEnergy.toFixed(6)),
        },
    );
}

const module: AlgorithmModule = {
    id: "rna-partition-function",
    name: "RNA Partition Function (McCaskill)",
    category: "computational-biology",
    complexity: { time: "O(n³)", space: "O(n²)" },
    defaultInput: { sequence: DEFAULT_SEQUENCE },
    visualType: "grid",
    run,
    pseudocode: [
        "Q[i][i − 1] ← 1 for every empty interval",
        "for length from 1 to n",
        "   for i from 0 to n − length",
        "      j ← i + length − 1",
        "      Q[i][j] ← Q[i][j−1] + Σ over k that pair with j of Q[i][k−1] · w(k, j) · Q[k+1][j−1]",
        "done: Z ← Q[0][n−1]; ensemble energy ← −ln Z; report the minimum free energy",
    ],
    education: {
        intuition:
            "Instead of keeping only the best structure, keep the total weight of all structures. Boltzmann weights make a pair more or less likely, and because independent substructures multiply their weights, the total for an interval is a sum of products. That single recurrence computes an enormous sum without ever enumerating the structures. Taking a logarithm turns the sum into a free energy, and replacing sum by maximum gives the best single structure for comparison.",
        invariants: [
            "Q[i][j] is the total Boltzmann weight of all noncrossing structures on the substring i..j.",
            "Q[i][i-1] = 1 represents the single empty structure.",
            "Every structure is counted once: either j is unpaired, or it pairs with exactly one k.",
        ],
        correctness:
            "Partition the structures on i..j by the fate of the last base j. If j is unpaired, the structure lives on i..j-1 and contributes Q[i][j-1]. If j pairs with k, the pair splits the interval into i..k-1 and k+1..j-1, which cannot interact, so the weights multiply and summing over allowed k covers every such structure exactly once. These cases are disjoint and exhaustive, which proves the recurrence by induction on length. The max-plus version uses the same partition and therefore returns the maximum log weight, whose negation is the minimum energy.",
        complexityRationale:
            "There are O(n^2) intervals and computing each scans at most n potential partners, so the time is O(n^3). The Q table, the max table and the filled flags each hold O(n^2) entries, giving O(n^2) space.",
        uses: [
            "Computing base-pair probabilities in RNA secondary structure prediction",
            "Estimating the ensemble free energy for folding thermodynamics",
            "Comparing an ensemble average with the minimum free energy structure",
            "A standard example of inside dynamic programming over a noncrossing grammar",
        ],
        references: [
            "J. S. McCaskill, The equilibrium partition function and base pair binding probabilities for RNA secondary structure, Biopolymers 29 (1990)",
            "R. Nussinov and A. B. Jacobson, Fast algorithm for predicting the secondary structure of single-stranded RNA, PNAS 77 (1980)",
            "M. Zuker, Calculating nucleic acid secondary structure, Current Opinion in Structural Biology (2000)",
        ],
        workedExample:
            "For the two-base sequence GU the only pairing is the wobble pair G-U. The empty structure has weight 1 and the paired structure has weight exp(0.5), so Z = 1 + exp(0.5) ≈ 2.649. The ensemble energy is -ln Z ≈ -0.974 and the minimum free energy is -0.5, the energy of the single wobble pair. The ensemble energy is lower because it averages over both structures.",
    },
};

export default module;
