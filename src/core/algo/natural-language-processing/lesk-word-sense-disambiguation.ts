/**
 * lesk-word-sense-disambiguation.ts - Lesk Word Sense Disambiguation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A word like "bank" has several senses, and the surrounding words decide
 * which one is meant. Lesk compares each sense gloss with the glosses of the
 * words in the context: the sense that shares the most vocabulary with the
 * context wins. Context words are looked up in a small dictionary, and their
 * gloss tokens are unioned with the raw context tokens, so a sense that
 * mentions "money" scores higher in a sentence about deposits than in one
 * about a river. Ties go to the first listed sense, which keeps the result
 * deterministic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W + S * G) for W context tokens, S senses, and G gloss tokens
 *   Space: O(W + S * G) for the context set and the sense glosses
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per candidate sense, labeled with its id and score.
 *   - The sense being scored is YELLOW (comparing); the winner is GREEN.
 *   - meta carries the context set, each sense's overlap, and the choice.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Sense {
    id: string;
    gloss: string;
}

interface Entry {
    word: string;
    gloss: string;
}

interface Task {
    sentence: string[];
    target: string;
    senses: Sense[];
    dictionary: Entry[];
}

const DEFAULT_TASK: Task = {
    sentence: ["I", "put", "money", "in", "the", "bank", "account"],
    target: "bank",
    senses: [
        { id: "bank:1", gloss: "an institution that keeps money in an account" },
        { id: "bank:2", gloss: "the land beside a river" },
        { id: "bank:3", gloss: "a row of similar objects" },
    ],
    dictionary: [
        { word: "money", gloss: "coins and bills used to pay" },
        { word: "account", gloss: "a record of money held at a bank" },
    ],
};

function tokenize(text: string): string[] {
    return text.toLowerCase().match(/[a-z0-9']+/g) ?? [];
}

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const sentence = Array.isArray(task.sentence)
        ? task.sentence.filter((w): w is string => typeof w === "string")
        : DEFAULT_TASK.sentence;
    const senses = Array.isArray(task.senses)
        ? task.senses
              .filter((s) => s && typeof s.id === "string" && typeof s.gloss === "string")
              .map((s) => ({ id: s.id, gloss: s.gloss }))
        : DEFAULT_TASK.senses.map((s) => ({ ...s }));
    const dictionary = Array.isArray(task.dictionary)
        ? task.dictionary
              .filter((e) => e && typeof e.word === "string" && typeof e.gloss === "string")
              .map((e) => ({ word: e.word, gloss: e.gloss }))
        : DEFAULT_TASK.dictionary.map((e) => ({ ...e }));
    return {
        sentence: sentence.length > 0 ? sentence : [...DEFAULT_TASK.sentence],
        target: typeof task.target === "string" && task.target.length > 0 ? task.target : DEFAULT_TASK.target,
        senses: senses.length > 0 ? senses : DEFAULT_TASK.senses.map((s) => ({ ...s })),
        dictionary,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { sentence, target, senses, dictionary } = normalize(input);
    const scores: number[] = senses.map(() => -1);
    const overlaps: string[][] = senses.map(() => []);
    let active = -1;
    let chosen = -1;
    let step = 0;

    const context = new Set<string>();
    for (const word of sentence) {
        const lower = word.toLowerCase();
        context.add(lower);
        const entry = dictionary.find((e) => e.word.toLowerCase() === lower);
        if (entry) for (const token of tokenize(entry.gloss)) context.add(token);
    }
    const contextList = [...context].sort();

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = senses.map((sense, index) => {
            let state: EntityState = "idle";
            if (index === active) state = "comparing";
            else if (index === chosen) state = "sorted";
            return {
                id: `sense-${index}`,
                type: "cell" as const,
                label: `${sense.id} ${scores[index]! >= 0 ? `score ${scores[index]}` : ""}`.trim(),
                value: scores[index]!,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, sense: sense.id },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                target,
                context: contextList,
                scores: [...scores],
                overlaps: overlaps.map((list) => [...list]),
                chosen: chosen >= 0 ? senses[chosen]?.id ?? "" : "",
                ...extra,
            },
        };
    };

    yield frame(`Disambiguate "${target}" among ${senses.length} sense(s) using ${sentence.length} context word(s).`, 0);
    yield frame(`Context gloss set (${context.size}): ${contextList.join(", ")}.`, 1);

    for (let index = 0; index < senses.length; index += 1) {
        const sense = senses[index] as Sense;
        active = index;
        yield frame(`Score sense ${sense.id}: "${sense.gloss}".`, 2);

        const glossTokens = [...new Set(tokenize(sense.gloss))].sort();
        yield frame(`Gloss tokens of ${sense.id}: ${glossTokens.join(", ")}.`, 3);

        const shared = glossTokens.filter((token) => context.has(token));
        overlaps[index] = shared;
        yield frame(
            `Overlap with the context: ${shared.length > 0 ? shared.join(", ") : "none"}.`,
            4,
            { sense: sense.id, shared },
        );

        scores[index] = shared.length;
        yield frame(`Score of ${sense.id} is ${scores[index]}.`, 5, { sense: sense.id });
    }

    active = -1;
    chosen = 0;
    for (let index = 1; index < scores.length; index += 1) {
        if ((scores[index] as number) > (scores[chosen] as number)) chosen = index;
    }
    yield frame(
        `Best score ${scores[chosen]} at ${senses[chosen]?.id}; ties keep the earlier sense.`,
        6,
        { best: scores[chosen] },
    );
    yield frame(
        `Done: "${target}" means ${senses[chosen]?.id} ("${senses[chosen]?.gloss}").`,
        7,
        { chosenIndex: chosen },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A dictionary gloss is a sentence that describes a meaning, so two meanings that fit the same context should share words with it. Lesk turns that hunch into a score: build a bag of words from the context and its dictionary glosses, then count how many words each sense gloss shares with it. The winner is the sense that talks about the same things as the sentence.",
        invariants: [
            "The context set only grows while it is being built and never contains a token twice.",
            "A sense's score equals the size of its overlap list.",
            "The chosen sense has the maximum score, and ties resolve to the lowest index.",
        ],
        correctness:
            "For each sense the algorithm computes the exact set intersection between the sense gloss tokens and the context set, so its score is precisely the number of shared words. The selection loop scans all senses and replaces the champion only on a strictly larger score, so it returns an index of maximal score and, among equal scores, the first one. Since the input, the tokenizer, and the tie rule are fixed, the output is a deterministic function of the sentence and the dictionary.",
        complexityRationale:
            "Building the context touches each of W tokens and each gloss token once. Scoring a sense tokenizes G gloss words and tests each against a hash set, O(G). Over S senses this is O(W + S * G) time, and the stored glosses and overlaps take the same order of space.",
        uses: [
            "Baseline word sense disambiguation in NLP pipelines",
            "Expanding dictionary-based semantic annotation",
            "Teaching how context evidence is scored before embeddings",
        ],
        references: [
            "M. Lesk, 'Automatic Sense Disambiguation Using Machine Readable Dictionaries', SIGDOC 1986",
            "S. Banerjee, T. Pedersen, 'An Adapted Lesk Algorithm for Word Sense Disambiguation Using WordNet', CICLing 2002",
            "D. Jurafsky, J. Martin, Speech and Language Processing, Chapter 18",
        ],
        workedExample:
            "For \"I put money in the bank account\", the context includes money and account plus the glosses of those words. The financial sense shares money, bank, account, and a, while the river sense shares only a, so the financial sense wins with a much larger score.",
    },
    id: "lesk-word-sense-disambiguation",
    name: "Lesk Word Sense Disambiguation",
    category: "natural-language-processing",
    complexity: { time: "O(W + S*G)", space: "O(W + S*G)" },
    defaultInput: {
        sentence: DEFAULT_TASK.sentence,
        target: DEFAULT_TASK.target,
        senses: DEFAULT_TASK.senses,
        dictionary: DEFAULT_TASK.dictionary,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the sentence, the target word, its senses, and the dictionary",
        "collect the context gloss by unioning the dictionary glosses of the words around the target",
        "for each sense of the target",
        "tokenize the sense gloss into a set of words",
        "overlap = gloss words that also occur in the context",
        "score the sense with the size of the overlap",
        "keep the sense with the largest score, breaking ties by the first sense",
        "done: report the chosen sense and its overlapping words",
    ],
};

export default module;
