/**
 * symspell-correction.ts - Symmetric delete spelling correction.
 *
 * SymSpell trades memory for lookup speed. Every dictionary word is indexed
 * under all of its variants reachable by deleting up to d characters, and the
 * query generates the same variants. Any word within d edits must share a
 * variant with the query, so only the indexed words need a true edit-distance
 * check. The closest candidate wins, ties go to the higher frequency.
 *
 *   Time:  O(L^d + C · L²) for query length L, budget d, and C candidates
 *   Space: O(N · L^d) for the deletion index over N dictionary words
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_DICTIONARY = ["hello", "help", "hell", "hero", "halo"];
const DEFAULT_FREQUENCIES: Record<string, number> = {
    hello: 100,
    help: 50,
    hell: 20,
    hero: 10,
    halo: 5,
};
const NO_FREQUENCIES: Record<string, number> = {};

/**
 * Every distinct string reachable by deleting at most `maxDistance` characters.
 *
 * @param word The source word.
 * @param maxDistance The deletion budget.
 * @returns The word itself followed by its variants in breadth-first order.
 */
function allDeletes(word: string, maxDistance: number): string[] {
    const seen = new Set<string>([word]);
    const result = [word];
    let frontier = [word];
    for (let depth = 0; depth < maxDistance; depth += 1) {
        const next: string[] = [];
        for (const current of frontier) {
            for (let i = 0; i < current.length; i += 1) {
                const variant = current.slice(0, i) + current.slice(i + 1);
                if (!seen.has(variant)) {
                    seen.add(variant);
                    result.push(variant);
                    next.push(variant);
                }
            }
        }
        frontier = next;
    }
    return result;
}

/** Levenshtein distance with a unit-cost insert, delete, or substitute. */
function editDistance(a: string, b: string): number {
    let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i += 1) {
        const current = new Array<number>(b.length + 1).fill(0);
        current[0] = i;
        for (let j = 1; j <= b.length; j += 1) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            current[j] = Math.min(
                (previous[j] ?? 0) + 1,
                (current[j - 1] ?? 0) + 1,
                (previous[j - 1] ?? 0) + cost,
            );
        }
        previous = current;
    }
    return previous[b.length] ?? 0;
}

function cell(row: number, col: number, label: string, state: EntityState): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

/**
 * The SymSpell generator.
 *
 * @param input `{ word, dictionary, frequencies, maxDistance }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            word?: string;
            dictionary?: string[];
            frequencies?: Record<string, number>;
            maxDistance?: number;
        } | null) ?? {};
    const query = typeof task.word === "string" ? task.word : "helo";
    const words =
        Array.isArray(task.dictionary) && task.dictionary.length > 0
            ? task.dictionary.map((word) => String(word))
            : DEFAULT_DICTIONARY;
    const frequencies =
        task.frequencies ?? (words === DEFAULT_DICTIONARY ? DEFAULT_FREQUENCIES : NO_FREQUENCIES);
    const requested = typeof task.maxDistance === "number" ? Math.trunc(task.maxDistance) : 2;
    const maxDistance = Math.max(0, Math.min(4, requested));

    const index = new Map<string, string[]>();
    let activeRow = -1;
    let bestRow = -1;
    let best: string | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    let bestFrequency = -1;
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        query.split("").forEach((char, col) => entities.push(cell(0, col, char, "active")));
        words.forEach((word, row) => {
            const state: EntityState =
                row === activeRow ? "comparing" : row === bestRow ? "sorted" : "idle";
            word.split("").forEach((char, col) => entities.push(cell(row + 1, col, char, state)));
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { query, dictionary: words.slice(), ...meta },
        };
    };

    yield frame(`Correct "${query}" against a dictionary of ${words.length} word(s).`, 0);
    step += 1;

    for (let row = 0; row < words.length; row += 1) {
        const word = words[row] ?? "";
        activeRow = row;
        const variants = allDeletes(word, maxDistance);
        yield frame(
            `List ${variants.length} variant(s) of "${word}" within ${maxDistance} deletion(s).`,
            1,
            {
                variants: variants.slice(),
            },
        );
        step += 1;

        for (const variant of variants) {
            const bucket = index.get(variant) ?? [];
            if (!bucket.includes(word)) bucket.push(word);
            index.set(variant, bucket);
        }
        yield frame(`Index "${word}" under its ${variants.length} variant key(s).`, 2, {
            indexSize: index.size,
        });
        step += 1;
    }
    activeRow = -1;

    const queryVariants = allDeletes(query, maxDistance);
    yield frame(`List ${queryVariants.length} variant(s) of the query "${query}".`, 3, {
        variants: queryVariants.slice(),
    });
    step += 1;

    const candidateSet = new Set<string>();
    for (const variant of queryVariants) {
        const bucket = index.get(variant) ?? [];
        for (const word of bucket) candidateSet.add(word);
        yield frame(
            `Look up "${variant || "(empty)"}" and find ${bucket.length} candidate(s).`,
            4,
            {
                variant,
                bucket: bucket.slice(),
                candidates: [...candidateSet],
            },
        );
        step += 1;
    }

    const candidates = [...candidateSet];
    for (const candidate of candidates) {
        const distance = editDistance(query, candidate);
        const frequency = frequencies[candidate] ?? 1;
        yield frame(
            `"${candidate}" is at edit distance ${distance} with frequency ${frequency}.`,
            5,
            {
                candidate,
                distance,
                candidates: candidates.slice(),
            },
        );
        step += 1;

        // A shared deletion variant only bounds the distance by 2d, so a
        // candidate can still exceed the edit budget and must be discarded.
        const improves =
            distance <= maxDistance &&
            (best === null
                ? true
                : distance < bestDistance ||
                  (distance === bestDistance && frequency > bestFrequency) ||
                  (distance === bestDistance && frequency === bestFrequency && candidate < best));
        if (improves) {
            best = candidate;
            bestDistance = distance;
            bestFrequency = frequency;
        }
    }

    if (best !== null) {
        bestRow = words.indexOf(best);
        yield frame(`Keep "${best}" (distance ${bestDistance}, frequency ${bestFrequency}).`, 6, {
            best,
            bestDistance,
        });
        step += 1;
    }

    yield frame(
        best === null
            ? `No dictionary word lies within ${maxDistance} edit(s) of "${query}".`
            : `Return "${best}" as the correction for "${query}".`,
        7,
        { best, bestDistance: best === null ? null : bestDistance },
    );
}

/** The SymSpell module, registered with the engine. */
const module: AlgorithmModule = {
    id: "symspell-correction",
    name: "SymSpell Correction",
    category: "string",
    complexity: { time: "O(L^d + C · L²)", space: "O(N · L^d)" },
    defaultInput: {
        word: "helo",
        dictionary: DEFAULT_DICTIONARY,
        frequencies: DEFAULT_FREQUENCIES,
        maxDistance: 2,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "build an empty index and read the dictionary",
        "for each dictionary word, list every variant within the edit budget",
        "store each variant in the index pointing back to the word",
        "list every variant of the query the same way",
        "look each query variant up in the index to gather candidates",
        "measure the true edit distance from the query to each candidate",
        "keep the smallest distance, breaking ties by frequency",
        "return the best candidate",
    ],
    education: {
        intuition:
            "Two strings within d edits must become equal after deleting the right characters from each. Indexing dictionary words by all their deletions therefore lets a query find every plausible correction by looking up its own deletions, without scanning the whole dictionary.",
        invariants: [
            "Every indexed variant maps to dictionary words that can produce it by deletion.",
            "Every dictionary word within the edit budget shares at least one variant with the query.",
            "The reported best has the minimum verified distance, and the maximum frequency among ties.",
        ],
        correctness:
            "If the edit distance between the query and a word is at most d, an optimal edit script deletes at most d characters from each side, so both reduce to one shared string. That string is in both variant sets, so the word becomes a candidate. The final scan computes exact distances for every candidate, so the minimum over candidates is the true minimum, and the tie-break is deterministic.",
        complexityRationale:
            "A word of length L has at most L^d deletion variants, so index construction and query expansion are bounded by that count. Each candidate costs an L by L edit-distance table. The index stores one entry per variant, which is where the memory goes.",
        uses: [
            "Autocorrect and search query spelling suggestions",
            "Deduplicating messy entity names in data pipelines",
            "Fast fuzzy lookup over large vocabularies",
        ],
        references: [
            "Garbe, SymSpell: Fast approximate string search, 2012",
            "Levenshtein, Binary codes capable of correcting deletions, insertions, and reversals, 1966",
        ],
        workedExample:
            'The query "helo" deletes to "hel", which is also a deletion of "hello", "help", and "hell". All three become candidates at distance 1, and "hello" wins because its frequency of 100 is the highest.',
    },
};

export default module;
