/**
 * rouge-n-summarization.ts - ROUGE-N overlap metric
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * ROUGE-N scores a generated summary against a reference by counting shared
 * n-grams. It builds the n-gram multiset of both texts, sums the smaller count
 * for every shared n-gram, and turns that overlap into recall (shared over
 * reference n-grams), precision (shared over candidate n-grams), and their
 * harmonic mean F1. Higher is better and one means perfect overlap.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(C * R) for C candidate and R reference n-grams
 *   Space: O(C + R) for the two n-gram multisets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are candidate n-grams, columns are reference n-grams.
 *   - The row being compared is YELLOW (comparing).
 *   - Matching cells are GREEN (sorted); final matches are PINK (highlight).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface RougeInput {
    candidate: string;
    reference: string;
    n: number;
}

/** Tokenize text into lowercase alphanumeric terms. */
function tokenize(text: string): string[] {
    return text.toLowerCase().match(/[a-z0-9']+/g) ?? [];
}

/** Contiguous n-grams of a token list, preserving first-seen order. */
function ngrams(tokens: string[], n: number): string[] {
    const result: string[] = [];
    for (let i = 0; i + n <= tokens.length; i += 1) {
        result.push(tokens.slice(i, i + n).join(" "));
    }
    return result;
}

/** Count occurrences of each n-gram. */
function countsOf(grams: string[]): Map<string, number> {
    const counts = new Map<string, number>();
    for (const gram of grams) {
        counts.set(gram, (counts.get(gram) ?? 0) + 1);
    }
    return counts;
}

/** Unique n-grams in first-seen order. */
function uniqueOf(counts: Map<string, number>): string[] {
    return [...counts.keys()];
}

/** Build the candidate-by-reference grid. */
function makeCells(
    candidateNgrams: string[],
    referenceNgrams: string[],
    candidateCounts: Map<string, number>,
    referenceCounts: Map<string, number>,
    states: Map<string, EntityState>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let r = 0; r < candidateNgrams.length; r += 1) {
        for (let c = 0; c < referenceNgrams.length; c += 1) {
            const candidate = candidateNgrams[r]!;
            const reference = referenceNgrams[c]!;
            const matched = candidate === reference;
            const value = matched
                ? Math.min(candidateCounts.get(candidate) ?? 0, referenceCounts.get(reference) ?? 0)
                : 0;
            cells.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: matched ? candidate : "·",
                value,
                state: states.get(`${r}-${c}`) ?? (matched ? "sorted" : "idle"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, matched },
            });
        }
    }
    return cells;
}

/**
 * The ROUGE-N generator.
 *
 * @param input `{ candidate, reference, n }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<RougeInput> | null) ?? {};
    const candidate = task.candidate ?? "the cat sat on the mat";
    const reference = task.reference ?? "the cat is on the mat";
    const n = Math.max(1, Math.floor(task.n ?? 2));

    const candidateGrams = ngrams(tokenize(candidate), n);
    const referenceGrams = ngrams(tokenize(reference), n);
    const candidateCounts = countsOf(candidateGrams);
    const referenceCounts = countsOf(referenceGrams);
    const candidateNgrams = uniqueOf(candidateCounts);
    const referenceNgrams = uniqueOf(referenceCounts);
    const candidateTotal = candidateGrams.length;
    const referenceTotal = referenceGrams.length;

    let overlap = 0;
    let step = 0;

    const baseMeta = () => ({
        n,
        candidateNgrams,
        referenceNgrams,
        candidateTotal,
        referenceTotal,
        overlap,
        recall: referenceTotal === 0 ? 0 : overlap / referenceTotal,
        precision: candidateTotal === 0 ? 0 : overlap / candidateTotal,
        f1: (() => {
            const recall = referenceTotal === 0 ? 0 : overlap / referenceTotal;
            const precision = candidateTotal === 0 ? 0 : overlap / candidateTotal;
            return precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
        })(),
    });

    yield {
        stepNumber: step,
        entities: makeCells(candidateNgrams, referenceNgrams, candidateCounts, referenceCounts, new Map()),
        edges: [],
        description: `Score ROUGE-${n} for a ${candidateTotal}-gram candidate against a ${referenceTotal}-gram reference.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: baseMeta(),
    };
    step += 1;

    const candidateStates = new Map<string, EntityState>();
    for (let r = 0; r < candidateNgrams.length; r += 1) {
        for (let c = 0; c < referenceNgrams.length; c += 1) {
            candidateStates.set(`${r}-${c}`, "active");
        }
    }
    yield {
        stepNumber: step,
        entities: makeCells(candidateNgrams, referenceNgrams, candidateCounts, referenceCounts, candidateStates),
        edges: [],
        description: `Candidate n-grams: ${candidateNgrams.join(", ")}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: baseMeta(),
    };
    step += 1;

    const referenceStates = new Map<string, EntityState>();
    for (let r = 0; r < candidateNgrams.length; r += 1) {
        for (let c = 0; c < referenceNgrams.length; c += 1) {
            referenceStates.set(`${r}-${c}`, "active");
        }
    }
    yield {
        stepNumber: step,
        entities: makeCells(candidateNgrams, referenceNgrams, candidateCounts, referenceCounts, referenceStates),
        edges: [],
        description: `Reference n-grams: ${referenceNgrams.join(", ")}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: baseMeta(),
    };
    step += 1;

    for (let r = 0; r < candidateNgrams.length; r += 1) {
        const candidateGram = candidateNgrams[r]!;
        const matchCount = referenceCounts.has(candidateGram)
            ? Math.min(candidateCounts.get(candidateGram) ?? 0, referenceCounts.get(candidateGram) ?? 0)
            : 0;
        overlap += matchCount;
        const rowStates = new Map<string, EntityState>();
        for (let c = 0; c < referenceNgrams.length; c += 1) {
            rowStates.set(`${r}-${c}`, "comparing");
        }
        yield {
            stepNumber: step,
            entities: makeCells(candidateNgrams, referenceNgrams, candidateCounts, referenceCounts, rowStates),
            edges: [],
            description: matchCount > 0
                ? `"${candidateGram}" matches with count ${matchCount}; overlap now ${overlap}.`
                : `"${candidateGram}" does not occur in the reference.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: baseMeta(),
        };
        step += 1;
    }

    const tallyStates = new Map<string, EntityState>();
    for (let r = 0; r < candidateNgrams.length; r += 1) {
        for (let c = 0; c < referenceNgrams.length; c += 1) {
            if (candidateNgrams[r] === referenceNgrams[c]) {
                tallyStates.set(`${r}-${c}`, "sorted");
            }
        }
    }
    yield {
        stepNumber: step,
        entities: makeCells(candidateNgrams, referenceNgrams, candidateCounts, referenceCounts, tallyStates),
        edges: [],
        description: `Overlap ${overlap} of ${referenceTotal} reference n-grams and ${candidateTotal} candidate n-grams.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: baseMeta(),
    };
    step += 1;

    const finalStates = new Map<string, EntityState>();
    for (let r = 0; r < candidateNgrams.length; r += 1) {
        for (let c = 0; c < referenceNgrams.length; c += 1) {
            if (candidateNgrams[r] === referenceNgrams[c]) {
                finalStates.set(`${r}-${c}`, "highlight");
            }
        }
    }
    const meta = baseMeta();
    yield {
        stepNumber: step,
        entities: makeCells(candidateNgrams, referenceNgrams, candidateCounts, referenceCounts, finalStates),
        edges: [],
        description: `Done: recall ${meta.recall.toFixed(3)}, precision ${meta.precision.toFixed(3)}, F1 ${meta.f1.toFixed(3)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { ...meta, done: true },
    };
}

const module: AlgorithmModule = {
    id: "rouge-n-summarization",
    name: "ROUGE-N Summarization Metric",
    category: "natural-language-processing",
    complexity: { time: "O(C * R)", space: "O(C + R)" },
    defaultInput: { candidate: "the cat sat on the mat", reference: "the cat is on the mat", n: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "tokenize candidate and reference into lowercase words",
        "enumerate every n-gram of the candidate with counts",
        "enumerate every n-gram of the reference with counts",
        "for each shared n-gram add the smaller of the two counts",
        "compute recall and precision from the overlap totals",
        "done: report ROUGE-N recall, precision, and F1",
    ],
    education: {
        intuition:
            "A summary is good if it shares the content of a human reference. ROUGE-N measures that sharing with n-gram multisets: count how many candidate n-grams also appear in the reference, cap each by the reference's own count, and compare the total against both sizes.",
        invariants: [
            "The overlap never exceeds the reference n-gram total or the candidate n-gram total.",
            "Recall and precision always lie in the closed interval from zero to one.",
            "F1 lies between the smaller and the larger of precision and recall.",
        ],
        correctness:
            "Summing the minimum of the two counts for each shared n-gram counts exactly the multiset intersection of the two n-gram collections. Dividing by the reference size yields recall and dividing by the candidate size yields precision, which are the definitions of ROUGE-N; F1 is their harmonic mean. The test recomputes the intersection independently from the raw strings and confirms the reported values.",
        complexityRationale:
            "Building both multisets scans each text once, and comparing them costs the product of their unique n-gram counts, so the total is O(C * R). Storing the two multisets takes O(C + R) space.",
        uses: [
            "Evaluating automatic summarization systems",
            "Monitoring machine translation and caption quality",
            "Comparing generated text against multiple references",
        ],
        references: [
            "Lin, ROUGE: A Package for Automatic Evaluation of Summaries, ACL Workshop, 2004",
            "Chin-Yew Lin and Hovy, Automatic Evaluation of Summaries Using N-gram Co-occurrence Statistics, NAACL, 2003",
        ],
        workedExample:
            "Candidate \"the cat sat on the mat\" against reference \"the cat is on the mat\" has five bigrams each. The shared bigrams the cat, on the, and the mat give an overlap of three, so recall and precision are both three fifths and F1 is three fifths.",
    },
};

export default module;
