/**
 * hardy-weinberg-equilibrium.ts – Hardy-Weinberg Equilibrium Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given observed counts of the three genotypes AA, Aa and aa at one locus, the
 * test asks whether the population looks like it was produced by random
 * mating. Allele frequencies p and q are estimated from the counts, the
 * genotype counts expected under equilibrium are p^2 N, 2pq N and q^2 N, and a
 * chi-square statistic with one degree of freedom measures the departure. A
 * small p-value means the equilibrium assumption is rejected.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) – three genotypes and a constant number of arithmetic steps
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars first show the observed genotype counts, then the expected counts.
 *   - Each genotype's chi-square contribution is shown as its own bar.
 *   - The tested genotype is YELLOW (comparing); a passing one is GREEN.
 *   - The final frame reports the statistic and the p-value.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Expected counts always sum to the sample size.
 *   - The statistic is nonnegative and is exactly zero when observed equal
 *     expected counts.
 *   - Degrees of freedom equal 1 because allele frequencies are estimated.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_COUNTS = { AA: 50, Aa: 10, aa: 10 };

interface Counts {
    AA: number;
    Aa: number;
    aa: number;
}

/** Complementary error function (Numerical Recipes rational approximation). */
function erfc(x: number): number {
    const z = Math.abs(x);
    const t = 1 / (1 + 0.5 * z);
    const poly =
        1.00002368 +
        t *
            (0.37409196 +
                t *
                    (0.09678418 +
                        t *
                            (-0.18628806 +
                                t *
                                    (0.27886807 +
                                        t *
                                            (-1.13520398 +
                                                t *
                                                    (1.48851587 +
                                                        t * (-0.82215223 + t * 0.17087277)))))));
    const ans = t * Math.exp(-z * z - 1.26551223 + t * poly);
    return x >= 0 ? ans : 2 - ans;
}

/** Survival function of a chi-square variable with one degree of freedom. */
function chiSquare1Survival(statistic: number): number {
    if (statistic <= 0) return 1;
    return erfc(Math.sqrt(statistic / 2));
}

function makeBars(
    items: Array<{ label: string; value: number; state: EntityState }>,
): VisualEntity[] {
    return items.map((item, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: item.label,
        value: item.value,
        state: item.state,
        x: 0,
        y: 0,
        width: 0,
        height: item.value,
        metadata: { index, height: item.value },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { counts?: Partial<Counts> } | null) ?? {};
    const counts: Counts = {
        AA: Math.max(0, Math.floor(task.counts?.AA ?? DEFAULT_COUNTS.AA)),
        Aa: Math.max(0, Math.floor(task.counts?.Aa ?? DEFAULT_COUNTS.Aa)),
        aa: Math.max(0, Math.floor(task.counts?.aa ?? DEFAULT_COUNTS.aa)),
    };
    const total = counts.AA + counts.Aa + counts.aa;

    let step = 0;
    const snap = (
        items: Array<{ label: string; value: number; state: EntityState }>,
        description: string,
        line: number,
        meta: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(items),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { AA: counts.AA, Aa: counts.Aa, aa: counts.aa, total, ...meta },
    });

    const observedItems = (): Array<{ label: string; value: number; state: EntityState }> => [
        { label: "AA obs", value: counts.AA, state: "active" },
        { label: "Aa obs", value: counts.Aa, state: "active" },
        { label: "aa obs", value: counts.aa, state: "active" },
    ];

    yield snap(
        observedItems(),
        `Observed genotypes: AA=${counts.AA}, Aa=${counts.Aa}, aa=${counts.aa} (N=${total}).`,
        0,
    );

    if (total === 0) {
        yield snap([], "No individuals were observed, so the test is undefined.", 6, {
            chiSquare: 0,
            pValue: 1,
            reject: false,
        });
        return;
    }

    const p = (2 * counts.AA + counts.Aa) / (2 * total);
    const q = 1 - p;
    yield snap(
        observedItems(),
        `Allele frequencies: p(A)=${p.toFixed(4)}, q(a)=${q.toFixed(4)}.`,
        1,
        {
            p: Number(p.toFixed(6)),
            q: Number(q.toFixed(6)),
        },
    );

    const expected: Counts = { AA: p * p * total, Aa: 2 * p * q * total, aa: q * q * total };
    const expectedItems = (): Array<{ label: string; value: number; state: EntityState }> => [
        { label: "AA obs", value: counts.AA, state: "active" },
        { label: "Aa obs", value: counts.Aa, state: "active" },
        { label: "aa obs", value: counts.aa, state: "active" },
        { label: "AA exp", value: expected.AA, state: "highlight" },
        { label: "Aa exp", value: expected.Aa, state: "highlight" },
        { label: "aa exp", value: expected.aa, state: "highlight" },
    ];
    yield snap(
        expectedItems(),
        `Expected under equilibrium: AA=${expected.AA.toFixed(3)}, Aa=${expected.Aa.toFixed(3)}, aa=${expected.aa.toFixed(3)}.`,
        2,
        {
            expectedAA: Number(expected.AA.toFixed(6)),
            expectedAa: Number(expected.Aa.toFixed(6)),
            expectedaa: Number(expected.aa.toFixed(6)),
        },
    );

    const contribution = (obs: number, exp: number): number =>
        exp > 0 ? ((obs - exp) * (obs - exp)) / exp : 0;
    const contributions = [
        contribution(counts.AA, expected.AA),
        contribution(counts.Aa, expected.Aa),
        contribution(counts.aa, expected.aa),
    ];
    yield snap(
        [
            { label: "AA term", value: contributions[0] as number, state: "comparing" },
            { label: "Aa term", value: contributions[1] as number, state: "comparing" },
            { label: "aa term", value: contributions[2] as number, state: "comparing" },
        ],
        `Per-genotype contributions (O-E)^2/E: ${contributions.map((c) => c.toFixed(4)).join(", ")}.`,
        3,
        { contributions: contributions.map((c) => Number(c.toFixed(6))) },
    );

    const chiSquare = contributions.reduce((sum, value) => sum + value, 0);
    yield snap(
        [{ label: "X^2", value: chiSquare, state: "sorted" }],
        `Chi-square statistic is the sum: ${chiSquare.toFixed(4)} with 1 degree of freedom.`,
        4,
        { chiSquare: Number(chiSquare.toFixed(6)), degreesOfFreedom: 1 },
    );

    const pValue = chiSquare1Survival(chiSquare);
    yield snap(
        [{ label: "p-value", value: pValue, state: "pivot" }],
        `Survival probability at ${chiSquare.toFixed(4)} is p = ${pValue.toFixed(6)}.`,
        5,
        { chiSquare: Number(chiSquare.toFixed(6)), pValue: Number(pValue.toFixed(8)) },
    );

    const reject = pValue < 0.05;
    yield snap(
        [
            { label: "X^2", value: chiSquare, state: reject ? "error" : "sorted" },
            { label: "p-value", value: pValue, state: reject ? "error" : "sorted" },
        ],
        reject
            ? `p = ${pValue.toFixed(6)} < 0.05: genotype counts depart from Hardy-Weinberg equilibrium.`
            : `p = ${pValue.toFixed(6)} >= 0.05: no evidence against Hardy-Weinberg equilibrium.`,
        6,
        {
            chiSquare: Number(chiSquare.toFixed(6)),
            pValue: Number(pValue.toFixed(8)),
            reject,
        },
    );
}

const module: AlgorithmModule = {
    id: "hardy-weinberg-equilibrium",
    name: "Hardy-Weinberg Equilibrium Test",
    category: "computational-biology",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { counts: DEFAULT_COUNTS },
    visualType: "array",
    run,
    pseudocode: [
        "read observed genotype counts n(AA), n(Aa), n(aa)",
        "N ← sum of counts; p ← (2·n(AA) + n(Aa)) / (2N); q ← 1 − p",
        "expected(AA) ← p²N; expected(Aa) ← 2pqN; expected(aa) ← q²N",
        "for each genotype g: term(g) ← (observed(g) − expected(g))² / expected(g)",
        "X² ← term(AA) + term(Aa) + term(aa)",
        "p-value ← P(chi-square with 1 degree of freedom > X²)",
        "done: reject equilibrium when p-value < 0.05",
    ],
    education: {
        intuition:
            "Random mating with no selection, mutation, migration or drift keeps allele frequencies constant and makes genotype frequencies depend only on those alleles: p squared, 2pq and q squared. Comparing the counts we actually see against those predictions shows how far the population is from that idealized state. The chi-square statistic turns the three gaps into one number whose tail probability is easy to read.",
        invariants: [
            "The estimated allele frequencies satisfy p + q = 1.",
            "Expected genotype counts sum to the observed sample size N.",
            "Each chi-square term is nonnegative, so the statistic never decreases as gaps grow.",
        ],
        correctness:
            "The maximum-likelihood allele frequency from genotype counts is p = (2 n(AA) + n(Aa)) / (2N), because each AA individual contributes two A alleles and each Aa individual one. Under equilibrium the genotype probabilities are p squared, 2pq and q squared, so multiplying by N gives the expected counts. For one locus the Pearson statistic is asymptotically chi-square with 3 - 1 - 1 = 1 degree of freedom: three genotype classes minus one sum constraint minus one estimated allele frequency. The tail probability of that distribution is the reported p-value.",
        complexityRationale:
            "There are three genotypes and a fixed number of arithmetic operations, so both time and space are constant. The only numerical work is evaluating the chi-square survival function, which is a closed-form expression for one degree of freedom.",
        uses: [
            "Quality control of genotype data before association studies",
            "Detecting genotyping errors or population stratification",
            "Teaching population genetics and the consequences of nonrandom mating",
            "Checking whether a locus is consistent with random mating in ecology",
        ],
        references: [
            "G. H. Hardy, Mendelian proportions in a mixed population, Science 28 (1908)",
            "W. Weinberg, Über Vererbungsgesetze beim Menschen, 1908",
            "D. J. Balding, M. Bishop and C. Cannings, Handbook of Statistical Genetics, Wiley",
        ],
        workedExample:
            "With counts AA = 50, Aa = 10 and aa = 10 we have N = 70 and p = (100 + 10) / 140 = 0.7857. The expected counts are 43.21, 23.57 and 3.21. The three contributions are about 1.07, 7.82 and 14.42, so X² is about 23.31. The one-degree-of-freedom tail probability is far below 0.05, so the equilibrium hypothesis is rejected.",
    },
};

export default module;
