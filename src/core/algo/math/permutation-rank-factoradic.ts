import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
function C(
    r: number,
    c: number,
    label: string,
    value: number,
    state: EntityState = "idle",
): VisualEntity {
    return {
        id: `cell-${r}-${c}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: r, col: c },
    };
}
/**
 * permutation-rank-factoradic – Permutation Rank via Factoradic.
 * Counts smaller unused elements right of each slot, weights by k!.
 * Default [2,0,1] has rank 4 of 3!. Time O(n^2), space O(n).
 */
function fact(k: number): number {
    let r = 1;
    for (let i = 2; i <= k; i += 1) r *= i;
    return r;
}
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { perm?: number[] } | null) ?? {};
    const perm = Array.isArray(t.perm) ? [...(t.perm as number[])].slice(0, 12) : [2, 0, 1];
    let step = 0;
    const n = perm.length;
    const okShape = n >= 1 && [...perm].sort((u, v) => u - v).every((v, i) => v === i);
    if (!okShape) {
        yield {
            stepNumber: 0,
            entities: [C(0, 0, "bad?", 0, "highlight")],
            edges: [],
            description: `Degenerate (needs a permutation of 0..n-1).`,
            codeLineNumber: 0,
            layout: "grid",
            meta: { step },
        };
        return;
    }
    yield {
        stepNumber: step,
        entities: perm.map((v, i) => C(0, i, `${v}`, v, "idle")),
        edges: [],
        description: `Rank [${perm}] among ${fact(n)} orders of ${n}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { step },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: perm.map((v, i) => C(0, i, `${n - 1 - i}!`, fact(n - 1 - i), "idle")),
        edges: [],
        description: `Weights by position are ${perm.map((_, i) => fact(n - 1 - i)).join(", ")}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { weights: perm.map((_, i) => fact(n - 1 - i)) },
    };
    step += 1;
    let rank = 0;
    for (let i = 0; i < n; i += 1) {
        let smaller = 0;
        for (let j = i + 1; j < n; j += 1)
            if ((perm[j] as number) < (perm[i] as number)) smaller += 1;
        yield {
            stepNumber: step,
            entities: [
                C(0, 0, `perm[${i}]=${perm[i]}`, perm[i] as number, "comparing"),
                C(0, 1, `c=${smaller}`, smaller, "comparing"),
            ],
            edges: [],
            description: `Slot ${i} (${perm[i]}): ${smaller} smaller element(s) to the right.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { rank, smaller },
        };
        step += 1;
        const w = fact(n - 1 - i);
        rank += smaller * w;
        yield {
            stepNumber: step,
            entities: [
                C(0, 0, `c=${smaller}`, smaller, "comparing"),
                C(0, 1, `w=${w}`, w, "idle"),
                C(0, 2, `r=${rank}`, rank, "highlight"),
            ],
            edges: [],
            description: `Add ${smaller} × ${w} to the rank, now ${rank}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { rank },
        };
        step += 1;
    }
    yield {
        stepNumber: step,
        entities: [C(0, 0, `rank=${rank}`, rank, "sorted")],
        edges: [],
        description: `[${perm}] is rank ${rank} of ${fact(n)} (0-based).`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { rank },
    };
}
const module: AlgorithmModule = {
    education: {
        intuition:
            "The factoradic rank of a permutation counts how many permutations come before it in lexicographic order. For each position, count how many unused digits are smaller than the current one and multiply by the remaining factorial weight. Summing these contributions gives a number between 0 and n!-1 that uniquely identifies the permutation.",
        invariants: [
            "The digits used at earlier positions are excluded from later counts.",
            "The weight at position i is (n-1-i)!.",
            "Each position's contribution is strictly less than its weight.",
        ],
        correctness:
            "Choosing a smaller unused digit at a position would place the permutation earlier in lexicographic order, and there are exactly that many choices times the number of arrangements of the remaining digits, which is the factorial weight. Summing over positions therefore counts all predecessors exactly, giving the rank.",
        complexityRationale:
            "For each of n positions the algorithm scans up to n unused digits, costing O(n^2) time. Storing the used flags and permutation uses O(n) space.",
        uses: [
            "Permutation unranking and ranking for enumeration",
            "Compact encoding of permutations in combinatorial algorithms",
            "Generating test cases in lexicographic order",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 4, Section 7.2.1.2",
            "Comtet, Advanced Combinatorics, Chapter 1",
        ],
        workedExample:
            "For permutation [2, 0, 1] of {0,1,2}: at position 0, one unused digit (0) is smaller, weight 2! = 2, contributing 2; position 1 contributes 0. The rank is 2, matching the third permutation in lexicographic order.",
    },
    id: "permutation-rank-factoradic",
    name: "Permutation Rank (Factoradic)",
    category: "math",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { perm: [2, 0, 1] },
    visualType: "grid",
    run,
    pseudocode: [
        "validate the permutation of 0..n−1",
        "weights are factorials (n−1)!, (n−2)!, ...",
        "per slot: count smaller unused digits to the right",
        "multiply by the weight and add to the rank",
        "done: rank counts all smaller permutations",
    ],
};
export default module;
