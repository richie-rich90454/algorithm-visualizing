/**
 * jukes-cantor-distance.ts - Jukes-Cantor Evolutionary Distance
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The raw fraction of differing sites between two DNA sequences underestimates
 * how many substitutions actually happened, because a site can mutate more
 * than once and return to its original base. Under the Jukes-Cantor model every
 * base changes to any other base at the same rate, and the expected number of
 * substitutions per site d relates to the observed mismatch fraction p by
 *
 *   p = 3/4 · (1 - e^(-4d/3))   =>   d = -3/4 · ln(1 - 4p/3)
 *
 * The correction inflates small distances only slightly and blows up as p
 * approaches 3/4, the saturation point where the sequences look random. At
 * p >= 3/4 the estimate is undefined because the logarithm is not real.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n aligned sites
 *   Space: O(n) for the displayed character cells
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is sequence X, row 1 is sequence Y, one character cell per base.
 *   - The site under inspection is YELLOW (comparing); a mismatch is RED
 *     (error); already compared sites are GREEN (sorted); later sites IDLE.
 *   - meta carries the mismatch count, the compared count, p, and d.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    a?: string;
    b?: string;
}

const DEFAULT_A = "ACGTACGTACGTACGT";
const DEFAULT_B = "ACGTTCGTACGA-CGT";

const round9 = (value: number): number => Number(value.toFixed(9));

function normalize(input: unknown): { a: string; b: string } {
    const task = (input as Task | null) ?? {};
    const clean = (value: unknown, fallback: string): string => {
        if (typeof value !== "string") return fallback;
        const filtered = value.toUpperCase().replace(/[^ACGT-]/g, "");
        return filtered.length > 0 ? filtered.slice(0, 64) : fallback;
    };
    return { a: clean(task.a, DEFAULT_A), b: clean(task.b, DEFAULT_B) };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { a, b } = normalize(input);
    const n = Math.min(a.length, b.length);
    let differences = 0;
    let compared = 0;
    let cursor = -1;
    let step = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (const [row, sequence] of [a, b].entries()) {
            for (let index = 0; index < n; index += 1) {
                const base = sequence[index] ?? "-";
                let state: EntityState = "idle";
                if (index < cursor) state = row === 1 && base !== (a[index] ?? "") ? "error" : "sorted";
                else if (index === cursor) state = row === 1 && base !== (a[index] ?? "") ? "error" : "comparing";
                entities.push({
                    id: `base-${row}-${index}`,
                    type: "character",
                    label: base,
                    value: base,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col: index },
                });
            }
        }
        const p = compared > 0 ? differences / compared : 0;
        const d = p < 0.75 ? -0.75 * Math.log(1 - (4 * p) / 3) : null;
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "text",
            meta: {
                sites: n,
                compared,
                differences,
                p: round9(p),
                d: d === null ? null : round9(d),
                ...extra,
            },
        };
    };

    yield frame(`Align ${n} site(s) of X and Y and correct the mismatch fraction.`, 0);
    yield frame("Start with differences = 0 and compared = 0.", 1);

    for (let k = 0; k < n; k += 1) {
        cursor = k;
        const left = a[k] ?? "-";
        const right = b[k] ?? "-";
        yield frame(`Site ${k}: X = ${left}, Y = ${right}.`, 2);
        if (left === "-" || right === "-") {
            yield frame(`Site ${k} has a gap; skip it and leave the counts unchanged.`, 3);
            continue;
        }
        compared += 1;
        yield frame(`Compared count is now ${compared}.`, 4);
        if (left !== right) {
            differences += 1;
            yield frame(`Bases differ at site ${k}; differences is now ${differences}.`, 5);
        } else {
            yield frame(`Bases match at site ${k}; differences stays ${differences}.`, 5);
        }
    }

    cursor = -1;
    const p = compared > 0 ? differences / compared : 0;
    yield frame(`p = differences / compared = ${differences} / ${compared} = ${p.toFixed(6)}.`, 6);
    const saturated = p >= 0.75;
    yield frame(
        saturated
            ? `p = ${p.toFixed(6)} is at least 3/4, so d is undefined: the sequences are saturated.`
            : `p = ${p.toFixed(6)} < 3/4, so d = -3/4 · ln(1 - 4p/3) = ${(-0.75 * Math.log(1 - (4 * p) / 3)).toFixed(6)}.`,
        7,
    );
    yield frame(
        saturated
            ? "Done: the Jukes-Cantor estimate is undefined at this mismatch level."
            : `Done: p = ${p.toFixed(6)}, d = ${round9(-0.75 * Math.log(1 - (4 * p) / 3))}.`,
        8,
        { saturated },
    );
}

const module: AlgorithmModule = {
    id: "jukes-cantor-distance",
    name: "Jukes-Cantor Distance",
    category: "computational-biology",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { a: DEFAULT_A, b: DEFAULT_B },
    visualType: "text",
    run,
    pseudocode: [
        "input: two aligned DNA sequences X and Y",
        "differences <- 0; compared <- 0",
        "for each site k from 0 to n - 1",
        "  if either base is a gap, skip the site",
        "  compared <- compared + 1",
        "  if X[k] != Y[k], differences <- differences + 1",
        "p <- differences / compared",
        "if p < 3/4, d <- -3/4 · ln(1 - 4p/3); otherwise d is undefined",
        "done: report p and d",
    ],
    education: {
        intuition:
            "Counting mismatches only sees the substitutions that survived. A site that mutated twice can look identical, and one that mutated three times can look different, so the observed fraction is a distorted view of the true amount of evolution. Assuming every base is equally likely to change into any other lets us invert the distortion: solve the expected mismatch fraction for the underlying distance. The inverse curve is flat near zero and rises steeply near three quarters, which is why saturated pairs get no reliable distance estimate.",
        invariants: [
            "d equals p to first order for very small p.",
            "d is nonnegative and increases with p on [0, 3/4).",
            "At p = 0 the distance is exactly 0, and at p = 3/4 it diverges.",
            "Gap sites never change either count, so they contribute nothing.",
        ],
        correctness:
            "Under the model, the probability that a site differs after d expected substitutions is p = 3/4 (1 - e^(-4d/3)), obtained by solving the two-state (same or different) Markov chain. The observed fraction of differing sites is an unbiased estimate of that probability, so substituting it into the algebraic inverse d = -3/4 ln(1 - 4p/3) gives a consistent estimate of d by the continuous mapping theorem. The domain restriction p < 3/4 is exactly where the inverse is real, since 1 - 4p/3 must be positive.",
        complexityRationale:
            "Each site is compared once, so the loop is linear in the aligned length. Every frame stores one character cell per base in both rows, which is O(n) per frame and O(n) for the sequence data.",
        uses: [
            "Building distance matrices for phylogenetic tree reconstruction",
            "Estimating divergence time between related sequences",
            "Detecting saturation in a multiple-sequence alignment",
            "Teaching why raw mismatch counts are biased",
        ],
        references: [
            "T. H. Jukes and C. R. Cantor, Evolution of Protein Molecules, in Mammalian Protein Metabolism, 1969",
            "J. Felsenstein, Inferring Phylogenies, Chapter 11",
            "R. Durbin, S. Eddy, A. Krogh, G. Mitchison, Biological Sequence Analysis, Chapter 7",
        ],
        workedExample:
            "Two 16-base sequences differ at two sites, so p = 2/16 = 0.125. Then 1 - 4p/3 = 0.8333 and d = -0.75 · ln(0.8333) = 0.1367 substitutions per site, slightly larger than the raw count because some hidden double mutations are expected.",
    },
};

export default module;
