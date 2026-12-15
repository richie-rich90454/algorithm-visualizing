/**
 * kimura-two-parameter-distance.ts - Kimura 2-Parameter Distance
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Kimura 2-parameter (K2P) model counts a substitution differently
 * depending on its chemical class. A transition swaps two purines (A <-> G) or
 * two pyrimidines (C <-> T); a transversion changes class. With P the observed
 * proportion of transitional differences and Q the proportion of
 * transversional differences over n aligned sites,
 *
 *   d = -1/2 ln(1 - 2P - Q) - 1/4 ln(1 - 2Q)
 *
 * which corrects for the chance that a site mutated more than once. The
 * logarithm arguments are the fraction of sites expected to show at most one
 * change under the model; if either falls to zero the sequences are saturated
 * and the distance is infinite.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n aligned sites
 *   Space: O(n) for the per-site classification
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Grid row 0 shows sequence A, row 1 sequence B, row 2 the site class.
 *   - A match is GREEN (sorted), a transition YELLOW (comparing), and a
 *     transversion RED (error); the current site is highlighted.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    sequenceA?: unknown;
    sequenceB?: unknown;
}

const DEFAULT_A = "AGCTAGCTTGAC";
const DEFAULT_B = "AGGTGGCTTGTC";

function clean(value: unknown, fallback: string): string {
    if (typeof value !== "string") return fallback;
    const letters = value.toUpperCase().replace(/[^A-Z]/g, "");
    return letters.length > 0 ? letters : fallback;
}

type SiteClass = "match" | "transition" | "transversion";

function classify(a: string, b: string): SiteClass {
    if (a === b) return "match";
    const pair = `${a}${b}`;
    return pair === "AG" || pair === "GA" || pair === "CT" || pair === "TC" ? "transition" : "transversion";
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const a = clean(task.sequenceA, DEFAULT_A);
    const b = clean(task.sequenceB, DEFAULT_B);
    const n = Math.min(a.length, b.length);
    const classes: SiteClass[] = Array.from({ length: n }, (_, index) => classify(a[index]!, b[index]!));
    let transitions = 0;
    let transversions = 0;
    let p = 0;
    let q = 0;
    let saturated = false;
    let distance = 0;
    let termOne = 0;
    let termTwo = 0;
    let argOne = 1;
    let argTwo = 1;
    let current = -1;
    let step = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < 3; row += 1) {
            for (let index = 0; index < n; index += 1) {
                const site = classes[index]!;
                const state: EntityState =
                    index === current
                        ? "comparing"
                        : row === 2
                          ? site === "match"
                              ? "sorted"
                              : site === "transition"
                                ? "highlight"
                                : "error"
                          : "idle";
                const label = row === 0 ? a[index]! : row === 1 ? b[index]! : site === "match" ? "=" : site === "transition" ? "ts" : "tv";
                entities.push({
                    id: `site-${row}-${index}`,
                    type: "cell",
                    label,
                    value: row === 2 ? (site === "match" ? 0 : site === "transition" ? 1 : 2) : 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col: index, siteClass: site },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                length: n,
                transitions,
                transversions,
                p: Number(p.toFixed(9)),
                q: Number(q.toFixed(9)),
                argOne: Number(argOne.toFixed(9)),
                argTwo: Number(argTwo.toFixed(9)),
                termOne: Number(termOne.toFixed(9)),
                termTwo: Number(termTwo.toFixed(9)),
                saturated,
                distance: Number(distance.toFixed(9)),
                classes: [...classes],
                ...extra,
            },
        };
    };

    yield frame(`Read two sequences of ${n} aligned site(s) and classify each pair.`, 0);

    for (let index = 0; index < n; index += 1) {
        current = index;
        const site = classes[index]!;
        if (site === "transition") {
            transitions += 1;
            yield frame(`Site ${index}: ${a[index]} -> ${b[index]} is a transition; P count = ${transitions}.`, 1, {
                site,
            });
        } else {
            if (site === "transversion") transversions += 1;
            yield frame(
                site === "transversion"
                    ? `Site ${index}: ${a[index]} -> ${b[index]} is a transversion; Q count = ${transversions}.`
                    : `Site ${index}: ${a[index]} = ${b[index]} is unchanged; no count.`,
                2,
                { site },
            );
        }
    }
    current = -1;

    p = n > 0 ? transitions / n : 0;
    q = n > 0 ? transversions / n : 0;
    yield frame(`Proportions: p = ${transitions}/${n} = ${p.toFixed(4)}, q = ${transversions}/${n} = ${q.toFixed(4)}.`, 3);

    argOne = 1 - 2 * p - q;
    argTwo = 1 - 2 * q;
    saturated = argOne <= 0 || argTwo <= 0;
    yield frame(
        saturated
            ? `1 - 2p - q = ${argOne.toFixed(4)} or 1 - 2q = ${argTwo.toFixed(4)} is not positive: the distance is saturated.`
            : `Both logarithm arguments are positive: 1 - 2p - q = ${argOne.toFixed(4)}, 1 - 2q = ${argTwo.toFixed(4)}.`,
        4,
    );

    if (!saturated) {
        termOne = -0.5 * Math.log(argOne);
        yield frame(`Transition term: -1/2 ln(${argOne.toFixed(4)}) = ${termOne.toFixed(4)}.`, 5);
        termTwo = -0.25 * Math.log(argTwo);
        yield frame(`Transversion term: -1/4 ln(${argTwo.toFixed(4)}) = ${termTwo.toFixed(4)}.`, 5);
        distance = termOne + termTwo;
    }

    yield frame(
        saturated ? "Report the distance as saturated (infinite)." : `Report d = ${termOne.toFixed(4)} + ${termTwo.toFixed(4)} = ${distance.toFixed(4)} substitutions per site.`,
        6,
    );
    yield frame(`Done: ${transitions} transition(s), ${transversions} transversion(s) over ${n} site(s).`, 7);
}

const module: AlgorithmModule = {
    id: "kimura-two-parameter-distance",
    name: "Kimura 2-Parameter Distance",
    category: "computational-biology",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { sequenceA: DEFAULT_A, sequenceB: DEFAULT_B },
    visualType: "grid",
    run,
    pseudocode: [
        "read the two aligned sequences of length n",
        "for each site: a differing pair A<->G or C<->T counts as a transition P",
        "for each site: any other differing pair counts as a transversion Q",
        "p <- P / n and q <- Q / n",
        "if 1 - 2p - q <= 0 or 1 - 2q <= 0 then the distance is saturated",
        "d <- -1/2 ln(1 - 2p - q) - 1/4 ln(1 - 2q)",
        "report d in substitutions per site",
        "done: return the K2P distance",
    ],
    education: {
        intuition:
            "Counting raw differences underestimates how much evolution happened, because a site can mutate twice and end up looking unchanged. The Kimura model treats transitions and transversions as separate Poisson processes with different rates, so the chance of a hidden double hit differs by class. Solving the two observed proportions for the expected number of events gives a distance that grows without bound as the sequences approach saturation.",
        invariants: [
            "p + q is the fraction of differing sites and lies in [0, 1].",
            "The distance is zero exactly when the sequences are identical.",
            "Both logarithm arguments are at most one, so each term is nonnegative.",
            "When q is zero the formula reduces to the one-parameter correction -1/2 ln(1 - 2p).",
        ],
        correctness:
            "Under the model each site independently shows a transitional difference with probability (1 - e^{-4(a+b)t})/4 + ... where a and b are the transition and transversion rates. Eliminating t between the two expected proportions P = E_p and Q = E_q gives exactly the stated expression for the expected number of substitutions. Plugging the observed proportions in is the method-of-moments estimate. The arguments are positive precisely when the observations are consistent with some finite t, and otherwise no finite distance can explain the data.",
        complexityRationale:
            "One pass over the sites classifies every pair and accumulates the two counts, so the time is linear. The per-site class array is the only stored structure besides scalars, giving O(n) space.",
        uses: [
            "Building phylogenetic trees from mitochondrial or viral sequences",
            "Correcting pairwise distances before neighbor-joining or UPGMA",
            "Estimating substitution rates from multiple sequence alignments",
            "Screening barcoding sequences for species divergence",
        ],
        references: [
            "M. Kimura, A Simple Method for Estimating Evolutionary Rates of Base Substitutions Through Comparative Studies of Nucleotide Sequences, Journal of Molecular Evolution 16 (1980)",
            "J. Felsenstein, Inferring Phylogenies, Sinauer (2004)",
            "D. Graur and W.-H. Li, Fundamentals of Molecular Evolution, Sinauer (2000)",
        ],
        workedExample:
            "For 12 sites with one transition and two transversions, p = 0.083 and q = 0.167. Then 1 - 2p - q = 0.667 and 1 - 2q = 0.667, so d = -0.5 ln(0.667) - 0.25 ln(0.667) = 0.304. A simpler sequence with only one transition and no transversion would give d = -0.5 ln(1 - 2/12) = 0.088.",
    },
};

export default module;
