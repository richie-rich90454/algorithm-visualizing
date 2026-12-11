/**
 * rake-keyword-extraction.ts - Rapid Automatic Keyword Extraction
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * RAKE finds keywords without training. It cuts the text into candidate phrases
 * at stopwords and punctuation, then scores every candidate by the words it
 * contains. A word's score is its degree (how often it co-occurs in phrases)
 * divided by its frequency, so words that appear in many long phrases rise to
 * the top while common filler words sink. The ranked candidates are the
 * extracted keywords.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) over n words, plus sorting the candidates
 *   Space: O(n) for the candidate phrases and the word tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show word statistics while the tables are built.
 *   - Candidate bars show phrase scores; the best keyword is the PIVOT bar.
 *   - Scored entries are GREEN (sorted); the phrase being scored is YELLOW.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface RakeInput {
    text: string;
    stopwords: string[];
}

/** Split text into words and punctuation marks so punctuation breaks phrases. */
function lex(text: string): string[] {
    return text.toLowerCase().match(/[a-z0-9']+|[^\sa-z0-9']/g) ?? [];
}

/** Build one bar per entry. */
function makeBars(entries: Array<{ id: string; label: string; value: number; state: EntityState }>): VisualEntity[] {
    return entries.map((entry) => ({
        id: entry.id,
        type: "bar" as const,
        label: entry.label,
        value: entry.value,
        state: entry.state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label: entry.label, score: entry.value },
    }));
}

/**
 * The RAKE generator.
 *
 * @param input `{ text, stopwords }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<RakeInput> | null) ?? {};
    const text = task.text ?? "black tea leaves and green tea";
    const stopwords = task.stopwords ?? ["and"];
    const stop = new Set(stopwords.map((word) => word.toLowerCase()));

    const tokens = lex(text);
    const candidateWords: string[][] = [];
    let current: string[] = [];
    for (const token of tokens) {
        const isWord = /^[a-z0-9']+$/.test(token);
        if (isWord && !stop.has(token)) {
            current.push(token);
        } else if (current.length > 0) {
            candidateWords.push(current);
            current = [];
        }
    }
    if (current.length > 0) {
        candidateWords.push(current);
    }

    const candidates = candidateWords.map((words) => words.join(" "));
    const vocabulary = [...new Set(candidateWords.flat())].sort();
    const frequency = new Map<string, number>();
    const cooccurrence = new Map<string, number>();
    for (const words of candidateWords) {
        for (const word of words) {
            frequency.set(word, (frequency.get(word) ?? 0) + 1);
            cooccurrence.set(word, (cooccurrence.get(word) ?? 0) + (words.length - 1));
        }
    }
    const degree = new Map<string, number>();
    const wordScore = new Map<string, number>();
    for (const word of vocabulary) {
        const freq = frequency.get(word) ?? 0;
        const value = (cooccurrence.get(word) ?? 0) + freq;
        degree.set(word, value);
        wordScore.set(word, freq === 0 ? 0 : value / freq);
    }
    const candidateScores = candidateWords.map((words) =>
        words.reduce((sum, word) => sum + (wordScore.get(word) ?? 0), 0),
    );
    const ranking = candidates
        .map((candidate, index) => ({ candidate, index }))
        .sort((a, b) => {
            const difference = (candidateScores[b.index] ?? 0) - (candidateScores[a.index] ?? 0);
            return difference !== 0 ? difference : a.index - b.index;
        })
        .map((entry) => entry.index);

    const meta = () => ({
        candidates,
        candidateScores: candidateScores.slice(),
        vocabulary,
        wordFrequency: vocabulary.map((word) => frequency.get(word) ?? 0),
        wordDegree: vocabulary.map((word) => degree.get(word) ?? 0),
        wordScore: vocabulary.map((word) => wordScore.get(word) ?? 0),
        ranking: ranking.slice(),
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(candidates.map((candidate, index) => ({ id: `cand-${index}`, label: candidate, value: 0, state: "idle" as EntityState }))),
        edges: [],
        description: `Extract keywords from ${tokens.length} tokens with ${stop.size} stopword(s).`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(candidates.map((candidate, index) => ({ id: `cand-${index}`, label: candidate, value: 0, state: "active" as EntityState }))),
        edges: [],
        description: `${candidates.length} candidate keyword(s): ${candidates.join("; ")}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: meta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(vocabulary.map((word, index) => ({ id: `word-${index}`, label: word, value: frequency.get(word) ?? 0, state: "comparing" as EntityState }))),
        edges: [],
        description: `Word frequencies: ${vocabulary.map((word) => `${word}=${frequency.get(word) ?? 0}`).join(", ")}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: meta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(vocabulary.map((word, index) => ({ id: `word-${index}`, label: word, value: degree.get(word) ?? 0, state: "active" as EntityState }))),
        edges: [],
        description: `Word degrees: ${vocabulary.map((word) => `${word}=${degree.get(word) ?? 0}`).join(", ")}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: meta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(vocabulary.map((word, index) => ({ id: `word-${index}`, label: word, value: wordScore.get(word) ?? 0, state: "sorted" as EntityState }))),
        edges: [],
        description: `Word scores (degree over frequency): ${vocabulary.map((word) => `${word}=${(wordScore.get(word) ?? 0).toFixed(3)}`).join(", ")}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: meta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(candidates.map((candidate, index) => ({ id: `cand-${index}`, label: candidate, value: candidateScores[index] ?? 0, state: "sorted" as EntityState }))),
        edges: [],
        description: `Candidate scores: ${candidates.map((candidate, index) => `${candidate}=${(candidateScores[index] ?? 0).toFixed(3)}`).join("; ")}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: meta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(ranking.map((index, rank) => ({
            id: `cand-${index}`,
            label: candidates[index] ?? "",
            value: candidateScores[index] ?? 0,
            state: (rank === 0 ? "pivot" : "sorted") as EntityState,
        }))),
        edges: [],
        description: `Done: top keyword "${candidates[ranking[0] ?? 0] ?? ""}" with score ${(candidateScores[ranking[0] ?? 0] ?? 0).toFixed(3)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { ...meta(), done: true },
    };
}

const module: AlgorithmModule = {
    id: "rake-keyword-extraction",
    name: "RAKE Keyword Extraction",
    category: "natural-language-processing",
    complexity: { time: "O(n + k log k)", space: "O(n)" },
    defaultInput: { text: "black tea leaves and green tea", stopwords: ["and"] },
    visualType: "array",
    run,
    pseudocode: [
        "split the text into words and punctuation marks",
        "keep consecutive non-stopword runs as candidate keywords",
        "count how often each word appears in the candidates",
        "sum each word's degree over the candidates that contain it",
        "compute each word's score as degree divided by frequency",
        "score each candidate as the sum of its word scores",
        "done: rank the candidate keywords by score",
    ],
    education: {
        intuition:
            "Keywords are phrases that survive when the filler is removed. RAKE simply cuts the text at stopwords and punctuation, then lets the surviving phrases vote: a word that appears in many long phrases is informative, while a word that appears everywhere but always alone is not.",
        invariants: [
            "Every candidate keyword is a maximal run of non-stopword words.",
            "A word's degree is at least its frequency, so every word score is at least one.",
            "A candidate's score equals the sum of its words' scores.",
        ],
        correctness:
            "Splitting on stopwords and punctuation produces exactly the maximal content runs, so no candidate crosses a stopword. The word score is the standard RAKE ratio of degree to frequency, and the phrase score is additive over its words by construction. Sorting the phrase scores therefore returns the keywords in exactly the order RAKE defines, which the test verifies by recomputing every table independently.",
        complexityRationale:
            "Lexing and phrase building scan the text once, the word and candidate tables are filled in one more pass, and ranking sorts the candidates, giving O(n + k log k) time for k candidates. The phrase list and word maps hold O(n) entries.",
        uses: [
            "Keyphrase extraction from articles and reports",
            "Tag suggestion and topic labeling",
            "Unsupervised feature discovery for search",
        ],
        references: [
            "Rose, Engel, Cramer, and Cowley, Automatic Keyword Extraction from Individual Documents, Text Mining, Wiley, 2010",
            "Berry and Kogan, Text Mining: Applications and Theory, Wiley, 2010",
        ],
        workedExample:
            "In \"black tea leaves and green tea\" the stopword and splits the text into \"black tea leaves\" and \"green tea\". The word tea appears twice and co-occurs in phrases of lengths three and two, so its score is five halves; leaves scores three and green scores two. The first candidate scores eight and a half and outranks the second at four and a half.",
    },
};

export default module;
