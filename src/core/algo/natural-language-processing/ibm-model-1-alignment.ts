/**
 * ibm-model-1-alignment.ts - Expectation-Maximization word alignment
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * IBM Model 1 is the simplest statistical word-alignment model. It assumes
 * every source word was produced by exactly one target word, independently,
 * with a translation probability t(source | target). Starting from uniform
 * parameters, EM alternates between distributing each source word's count over
 * the target words of its sentence (E-step) and renormalizing those counts into
 * new translation probabilities (M-step). The final t table aligns each source
 * word with its most probable target word.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * pairs * sentenceLength^2)
 *   Space: O(sourceVocabulary * targetVocabulary)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are source words and columns are target words.
 *   - Positive translation probabilities are BLUE (active) during the E-step.
 *   - After the M-step they turn GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Pair {
    source: string[];
    target: string[];
}

interface IbmInput {
    pairs: Pair[];
    iterations: number;
}

const key = (source: string, target: string): string => `${source}\u0000${target}`;

/** Build the grid of translation-probability cells. */
function makeCells(
    sourceVocabulary: string[],
    targetVocabulary: string[],
    t: Map<string, number>,
    states: Map<string, EntityState>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let r = 0; r < sourceVocabulary.length; r += 1) {
        for (let c = 0; c < targetVocabulary.length; c += 1) {
            const source = sourceVocabulary[r]!;
            const target = targetVocabulary[c]!;
            const value = t.get(key(source, target)) ?? 0;
            cells.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: `${source}|${target} ${value.toFixed(2)}`,
                value,
                state: states.get(key(source, target)) ?? (value > 0 ? "sorted" : "idle"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        }
    }
    return cells;
}

/** Flatten the t table for the frame metadata. */
function tableOf(
    sourceVocabulary: string[],
    targetVocabulary: string[],
    t: Map<string, number>,
): number[][] {
    return sourceVocabulary.map((source) =>
        targetVocabulary.map((target) => t.get(key(source, target)) ?? 0),
    );
}

/** Corpus log-likelihood of the source sentences under the current t table. */
function logLikelihood(pairs: Pair[], t: Map<string, number>): number {
    let total = 0;
    for (const pair of pairs) {
        for (const source of pair.source) {
            let mass = 0;
            for (const target of pair.target) {
                mass += t.get(key(source, target)) ?? 0;
            }
            if (mass > 0) {
                total += Math.log(mass);
            }
        }
    }
    return total;
}

/**
 * The IBM Model 1 generator.
 *
 * @param input `{ pairs, iterations }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<IbmInput> | null) ?? {};
    const pairs: Pair[] =
        Array.isArray(task.pairs) && task.pairs.length > 0
            ? task.pairs
            : [
                  { source: ["das", "haus"], target: ["the", "house"] },
                  { source: ["das", "buch"], target: ["the", "book"] },
                  { source: ["ein", "haus"], target: ["a", "house"] },
              ];
    const iterations = Math.max(1, Math.min(20, Math.floor(task.iterations ?? 4)));

    const sourceVocabulary = [...new Set(pairs.flatMap((pair) => pair.source))].sort();
    const targetVocabulary = [...new Set(pairs.flatMap((pair) => pair.target))].sort();
    const t = new Map<string, number>();
    for (const target of targetVocabulary) {
        for (const source of sourceVocabulary) {
            t.set(key(source, target), 1 / sourceVocabulary.length);
        }
    }

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(sourceVocabulary, targetVocabulary, t, new Map()),
        edges: [],
        description: `Initialize ${sourceVocabulary.length} by ${targetVocabulary.length} uniform translation probabilities.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: {
            rows: sourceVocabulary.length,
            cols: targetVocabulary.length,
            sourceVocabulary,
            targetVocabulary,
            tTable: tableOf(sourceVocabulary, targetVocabulary, t),
            logLikelihood: logLikelihood(pairs, t),
        },
    };
    step += 1;

    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        const delta = new Map<string, number>();
        for (const pair of pairs) {
            for (const source of pair.source) {
                let mass = 0;
                for (const target of pair.target) {
                    mass += t.get(key(source, target)) ?? 0;
                }
                if (mass <= 0) {
                    continue;
                }
                for (const target of pair.target) {
                    const k = key(source, target);
                    delta.set(k, (delta.get(k) ?? 0) + (t.get(k) ?? 0) / mass);
                }
            }
        }

        const eStates = new Map<string, EntityState>();
        for (const [k, value] of delta) {
            if (value > 0) {
                eStates.set(k, "active");
            }
        }
        yield {
            stepNumber: step,
            entities: makeCells(sourceVocabulary, targetVocabulary, t, eStates),
            edges: [],
            description: `Iteration ${iteration} E-step: spread source counts across target words in each sentence.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: {
                rows: sourceVocabulary.length,
                cols: targetVocabulary.length,
                sourceVocabulary,
                targetVocabulary,
                tTable: tableOf(sourceVocabulary, targetVocabulary, t),
                logLikelihood: logLikelihood(pairs, t),
                iteration,
            },
        };
        step += 1;

        for (const target of targetVocabulary) {
            let columnTotal = 0;
            for (const source of sourceVocabulary) {
                columnTotal += delta.get(key(source, target)) ?? 0;
            }
            for (const source of sourceVocabulary) {
                const value =
                    columnTotal > 0
                        ? (delta.get(key(source, target)) ?? 0) / columnTotal
                        : 1 / sourceVocabulary.length;
                t.set(key(source, target), value);
            }
        }

        const mStates = new Map<string, EntityState>();
        for (const [k, value] of t) {
            if (value > 0) {
                mStates.set(k, "sorted");
            }
        }
        yield {
            stepNumber: step,
            entities: makeCells(sourceVocabulary, targetVocabulary, t, mStates),
            edges: [],
            description: `Iteration ${iteration} M-step: renormalized probabilities; log-likelihood ${logLikelihood(pairs, t).toFixed(4)}.`,
            codeLineNumber: iteration === iterations ? 3 : 2,
            layout: "grid",
            meta: {
                rows: sourceVocabulary.length,
                cols: targetVocabulary.length,
                sourceVocabulary,
                targetVocabulary,
                tTable: tableOf(sourceVocabulary, targetVocabulary, t),
                logLikelihood: logLikelihood(pairs, t),
                iteration,
            },
        };
        step += 1;
    }

    const alignment = sourceVocabulary.map((source) => {
        let bestTarget = targetVocabulary[0] ?? "";
        let bestValue = -1;
        for (const target of targetVocabulary) {
            const value = t.get(key(source, target)) ?? 0;
            if (value > bestValue) {
                bestValue = value;
                bestTarget = target;
            }
        }
        return bestTarget;
    });
    const finalStates = new Map<string, EntityState>();
    sourceVocabulary.forEach((source, r) => {
        const target = alignment[r] ?? "";
        finalStates.set(key(source, target), "highlight");
    });

    yield {
        stepNumber: step,
        entities: makeCells(sourceVocabulary, targetVocabulary, t, finalStates),
        edges: [],
        description: `Done: aligned ${sourceVocabulary.map((source, r) => `${source} to ${alignment[r]}`).join(", ")}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: {
            rows: sourceVocabulary.length,
            cols: targetVocabulary.length,
            sourceVocabulary,
            targetVocabulary,
            alignment,
            tTable: tableOf(sourceVocabulary, targetVocabulary, t),
            logLikelihood: logLikelihood(pairs, t),
            done: true,
        },
    };
}

const module: AlgorithmModule = {
    id: "ibm-model-1-alignment",
    name: "IBM Model 1 Word Alignment",
    category: "natural-language-processing",
    complexity: {
        time: "O(iterations * pairs * sentenceLength^2)",
        space: "O(sourceVocabulary * targetVocabulary)",
    },
    defaultInput: {
        pairs: [
            { source: ["das", "haus"], target: ["the", "house"] },
            { source: ["das", "buch"], target: ["the", "book"] },
            { source: ["ein", "haus"], target: ["a", "house"] },
        ],
        iterations: 4,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize t(source|target) uniformly for every word pair",
        "E-step: distribute each source word's count across its sentence's target words in proportion to t",
        "M-step: normalize the collected counts by each target word's total",
        "repeat for the iteration budget",
        "done: align each source word with its most probable target word",
    ],
    education: {
        intuition:
            "If two words often appear in sentences that translate each other, they probably mean similar things. IBM Model 1 has no notion of order: it only asks how much of a source word's mass should be explained by each target word. EM turns that soft guessing into stable translation probabilities.",
        invariants: [
            "For every target word the translation probabilities over all source words sum to one.",
            "Every probability stays nonnegative because counts and normalizers are nonnegative.",
            "The corpus log-likelihood never decreases from one M-step to the next.",
        ],
        correctness:
            "The E-step computes the posterior alignment distribution exactly: for one source occurrence the probability of a target position is proportional to t(source|target). The M-step sets t to the expected counts normalized as a conditional over source words, which is the maximum-likelihood update. By the EM theorem each iteration increases the corpus likelihood, and the final argmax alignment reads the most probable target for each source word.",
        complexityRationale:
            "For each pair the E-step touches every source-target combination, costing O(sentenceLength^2), and the M-step touches the vocabulary product. Over the iteration budget this is O(iterations * pairs * sentenceLength^2), while the t table occupies the vocabulary product.",
        uses: [
            "Seed alignments for statistical machine translation",
            "Cross-lingual lexicon induction",
            "Teaching expectation-maximization on a small latent-variable model",
        ],
        references: [
            "Brown, Della Pietra, Della Pietra, and Mercer, The Mathematics of Statistical Machine Translation, Computational Linguistics, 1993",
            "Koehn, Statistical Machine Translation, Cambridge University Press, 2010",
        ],
        workedExample:
            'With "das haus" paired with "the house" and "das buch" with "the book", das co-occurs with the in both pairs, so its probability mass concentrates on the. haus appears only beside house, so it aligns there, and buch aligns to book.',
    },
};

export default module;
