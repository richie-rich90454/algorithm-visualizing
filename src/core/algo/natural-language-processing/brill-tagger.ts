/**
 * brill-tagger.ts - Transformation-Based Learning part-of-speech tagger
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Brill tagging starts from a fast baseline tagger that assigns each word its
 * most frequent tag in a tagged corpus. It then learns ordered transformation
 * rules of the form "if the previous tag is P, change tag A to tag B". Each
 * round picks the rule with the best net score (errors fixed minus errors
 * broken), applies it left to right, and repeats until no rule helps or the
 * rule budget is spent. The result is an accurate tagger whose rules read like
 * linguistic knowledge.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R * n) for R learned rules and n corpus tokens
 *   Space: O(n) for the tag sequence plus O(candidates) for rule scores
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Tokens whose tag disagrees with the gold tag are RED (error).
 *   - Tokens the candidate rule would change are YELLOW (comparing).
 *   - Tags changed by the applied rule are PINK (swapped); correct ones GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type TaggedToken = [string, string];

interface BrillInput {
    corpus: TaggedToken[][];
    maxRules: number;
}

interface FlatToken {
    word: string;
    gold: string;
    sentence: number;
    position: number;
}

/** Flatten a tagged corpus while keeping sentence and position information. */
function flatten(corpus: TaggedToken[][]): FlatToken[] {
    const tokens: FlatToken[] = [];
    corpus.forEach((sentence, s) => {
        sentence.forEach(([word, gold], position) => {
            tokens.push({ word, gold, sentence: s, position });
        });
    });
    return tokens;
}

/** Most frequent tag per word; ties go to the tag seen first in the corpus. */
function baselineTagger(tokens: FlatToken[]): Map<string, string> {
    const counts = new Map<string, Map<string, number>>();
    for (const token of tokens) {
        const byTag = counts.get(token.word) ?? new Map<string, number>();
        byTag.set(token.gold, (byTag.get(token.gold) ?? 0) + 1);
        counts.set(token.word, byTag);
    }
    const model = new Map<string, string>();
    for (const [word, byTag] of counts) {
        let bestTag = "";
        let bestCount = -1;
        for (const [tag, count] of byTag) {
            if (count > bestCount) {
                bestCount = count;
                bestTag = tag;
            }
        }
        model.set(word, bestTag);
    }
    return model;
}

/** Tags as a flat array in corpus order. */
function tagsOf(tokens: FlatToken[], model: Map<string, string>): string[] {
    return tokens.map((token) => model.get(token.word) ?? "NN");
}

/** The tag of the previous token in the same sentence, or START. */
function previousTag(tokens: FlatToken[], tags: string[], index: number): string {
    const token = tokens[index]!;
    if (token.position === 0) {
        return "START";
    }
    return tags[index - 1] ?? "START";
}

/** Fraction of tokens whose predicted tag equals the gold tag. */
function accuracy(tokens: FlatToken[], tags: string[]): number {
    if (tokens.length === 0) {
        return 1;
    }
    let correct = 0;
    for (let i = 0; i < tokens.length; i += 1) {
        if (tags[i] === tokens[i]!.gold) {
            correct += 1;
        }
    }
    return correct / tokens.length;
}

/** Build the grid of token cells. */
function makeCells(
    tokens: FlatToken[],
    tags: string[],
    states: Map<number, EntityState>,
): VisualEntity[] {
    return tokens.map((token, index) => ({
        id: `cell-${index}`,
        type: "cell" as const,
        label: `${token.word}/${tags[index] ?? "?"}`,
        value: tags[index] ?? "",
        state: states.get(index) ?? (tags[index] === token.gold ? "idle" : "error"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: token.sentence, col: token.position, gold: token.gold },
    }));
}

/**
 * The Brill tagger generator.
 *
 * @param input `{ corpus, maxRules }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<BrillInput> | null) ?? {};
    const corpus: TaggedToken[][] =
        Array.isArray(task.corpus) && task.corpus.length > 0
            ? task.corpus
            : [
                  [
                      ["the", "DT"],
                      ["light", "NN"],
                      ["is", "VBZ"],
                      ["bright", "JJ"],
                  ],
                  [
                      ["the", "DT"],
                      ["light", "NN"],
                      ["burns", "VBZ"],
                      ["bright", "JJ"],
                  ],
                  [
                      ["they", "PRP"],
                      ["light", "VB"],
                      ["the", "DT"],
                      ["room", "NN"],
                  ],
                  [
                      ["we", "PRP"],
                      ["light", "VB"],
                      ["the", "DT"],
                      ["fire", "NN"],
                  ],
              ];
    const maxRules = Math.max(1, Math.min(20, Math.floor(task.maxRules ?? 3)));

    const tokens = flatten(corpus);
    const cols = Math.max(1, ...corpus.map((sentence) => sentence.length));
    const model = baselineTagger(tokens);
    const tags = tagsOf(tokens, model);
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(tokens, tags, new Map()),
        edges: [],
        description: `Baseline tagger assigns each word its most frequent tag (${model.size} words).`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: corpus.length, cols, tags: tags.slice(), accuracy: accuracy(tokens, tags) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(tokens, tags, new Map()),
        edges: [],
        description: `Baseline accuracy ${(accuracy(tokens, tags) * 100).toFixed(1)}% before any rule.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { rows: corpus.length, cols, tags: tags.slice(), accuracy: accuracy(tokens, tags) },
    };
    step += 1;

    for (let round = 0; round < maxRules; round += 1) {
        const errorStates = new Map<number, EntityState>();
        const fixes = new Map<string, number>();
        for (let i = 0; i < tokens.length; i += 1) {
            if (tags[i] !== tokens[i]!.gold) {
                errorStates.set(i, "error");
                const key = `${previousTag(tokens, tags, i)}|${tags[i]}|${tokens[i]!.gold}`;
                fixes.set(key, (fixes.get(key) ?? 0) + 1);
            }
        }
        yield {
            stepNumber: step,
            entities: makeCells(tokens, tags, errorStates),
            edges: [],
            description: `Round ${round + 1}: ${[...fixes.values()].reduce((sum, value) => sum + value, 0)} error(s) suggest ${fixes.size} candidate rule(s).`,
            codeLineNumber: 2,
            layout: "grid",
            meta: {
                rows: corpus.length,
                cols,
                tags: tags.slice(),
                accuracy: accuracy(tokens, tags),
                round,
            },
        };
        step += 1;

        let bestKey: string | null = null;
        let bestScore = 0;
        for (const [key, fixCount] of fixes) {
            const [prev, from, to] = key.split("|");
            let broken = 0;
            for (let i = 0; i < tokens.length; i += 1) {
                if (
                    tags[i] === tokens[i]!.gold &&
                    previousTag(tokens, tags, i) === prev &&
                    tags[i] === from &&
                    tokens[i]!.gold !== to
                ) {
                    broken += 1;
                }
            }
            const score = fixCount - broken;
            if (
                score > bestScore ||
                (score === bestScore && score > 0 && bestKey !== null && key < bestKey)
            ) {
                bestScore = score;
                bestKey = key;
            }
        }

        if (bestKey === null || bestScore <= 0) {
            yield {
                stepNumber: step,
                entities: makeCells(tokens, tags, new Map()),
                edges: [],
                description: `No rule improves the score; stop at ${(accuracy(tokens, tags) * 100).toFixed(1)}% accuracy.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: {
                    rows: corpus.length,
                    cols,
                    tags: tags.slice(),
                    accuracy: accuracy(tokens, tags),
                    rule: null,
                },
            };
            step += 1;
            break;
        }

        const [prev, from, to] = bestKey.split("|") as [string, string, string];
        const ruleStates = new Map<number, EntityState>();
        for (let i = 0; i < tokens.length; i += 1) {
            if (previousTag(tokens, tags, i) === prev && tags[i] === from) {
                ruleStates.set(i, "comparing");
            }
        }
        yield {
            stepNumber: step,
            entities: makeCells(tokens, tags, ruleStates),
            edges: [],
            description: `Best rule (score ${bestScore}): if previous tag is ${prev}, change ${from} to ${to}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: {
                rows: corpus.length,
                cols,
                tags: tags.slice(),
                accuracy: accuracy(tokens, tags),
                rule: `${prev}: ${from} -> ${to}`,
                score: bestScore,
            },
        };
        step += 1;

        const changed = new Map<number, EntityState>();
        for (let i = 0; i < tokens.length; i += 1) {
            if (previousTag(tokens, tags, i) === prev && tags[i] === from) {
                tags[i] = to;
                changed.set(i, "swapped");
            }
        }
        yield {
            stepNumber: step,
            entities: makeCells(tokens, tags, changed),
            edges: [],
            description: `Applied the rule: accuracy now ${(accuracy(tokens, tags) * 100).toFixed(1)}%.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: {
                rows: corpus.length,
                cols,
                tags: tags.slice(),
                accuracy: accuracy(tokens, tags),
                rule: `${prev}: ${from} -> ${to}`,
            },
        };
        step += 1;
    }

    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < tokens.length; i += 1) {
        finalStates.set(i, tags[i] === tokens[i]!.gold ? "sorted" : "error");
    }
    yield {
        stepNumber: step,
        entities: makeCells(tokens, tags, finalStates),
        edges: [],
        description: `Done: final accuracy ${(accuracy(tokens, tags) * 100).toFixed(1)}% on ${tokens.length} tokens.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: {
            rows: corpus.length,
            cols,
            tags: tags.slice(),
            gold: tokens.map((token) => token.gold),
            accuracy: accuracy(tokens, tags),
            done: true,
        },
    };
}

const module: AlgorithmModule = {
    id: "brill-tagger",
    name: "Brill Tagger (Transformation-Based Learning)",
    category: "natural-language-processing",
    complexity: { time: "O(R * n)", space: "O(n)" },
    defaultInput: {
        corpus: [
            [
                ["the", "DT"],
                ["light", "NN"],
                ["is", "VBZ"],
                ["bright", "JJ"],
            ],
            [
                ["the", "DT"],
                ["light", "NN"],
                ["burns", "VBZ"],
                ["bright", "JJ"],
            ],
            [
                ["they", "PRP"],
                ["light", "VB"],
                ["the", "DT"],
                ["room", "NN"],
            ],
            [
                ["we", "PRP"],
                ["light", "VB"],
                ["the", "DT"],
                ["fire", "NN"],
            ],
        ],
        maxRules: 3,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "assign each word its most frequent corpus tag as the baseline",
        "tag the whole corpus with the baseline tagger",
        "collect errors as candidate transformations previous-tag: from -> to",
        "score each candidate by errors fixed minus errors broken",
        "apply the best positive rule left to right",
        "repeat until no rule helps or the rule budget is spent",
        "done: report the final tag sequence and accuracy",
    ],
    education: {
        intuition:
            "A baseline tagger is fast but blind to context. Brill learning inspects its mistakes, proposes simple contextual fixes, and keeps the fix that repairs more tokens than it damages. Repeating this builds an ordered cascade of rules that can be read and edited by hand.",
        invariants: [
            "The learned rule list is applied in order, so later rules see earlier changes.",
            "Every accepted rule has a strictly positive net score at the moment it is chosen.",
            "Accuracy never decreases after an accepted rule is applied.",
        ],
        correctness:
            "The net score of a candidate counts exactly the tokens it turns from wrong to right minus the tokens it turns from right to wrong, so a positive score implies the corpus accuracy strictly increases. Since accuracy is bounded above by one, only finitely many positive rules can be applied, and the loop therefore terminates.",
        complexityRationale:
            "Each round scans the corpus to collect errors and again to score and apply the chosen rule, costing O(n) per round; with at most R rounds the total is O(R * n). The tag sequence is O(n) and the candidate map is bounded by the number of distinct error patterns.",
        uses: [
            "Fast, interpretable part-of-speech tagging",
            "Rule-based post-processing of statistical tagger output",
            "Teaching the idea of error-driven learning",
        ],
        references: [
            "Brill, A Simple Rule-Based Part of Speech Tagger, ANLP, 1992",
            "Brill, Transformation-Based Error-Driven Learning and Natural Language Processing, Computational Linguistics, 1995",
        ],
        workedExample:
            'The word "light" is noun twice and verb twice, so the baseline picks the first-seen noun tag. Two occurrences after the pronoun "they" or "we" are wrong. The rule "if previous tag is PRP, change NN to VB" fixes both and breaks none, so it is learned and raises accuracy to one hundred percent.',
    },
};

export default module;
