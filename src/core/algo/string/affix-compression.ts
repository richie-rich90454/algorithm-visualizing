/**
 * affix-compression.ts – Affix Compression for Dictionary Lookup
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A spell checker does not store every inflected word. It stores stems plus
 * affix rules such as "add un-" or "replace y with ies", and reconstructs a
 * word on demand. To look up a query, the checker tries the word as a stem,
 * strips a matching suffix (restoring the letters the rule removed), strips a
 * matching prefix, and checks whether what remains is a known stem. This is
 * the core of Hunspell-style dictionaries: a few thousand stems and a few
 * dozen rules cover millions of forms.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(A * |word|) – A affix combinations, each a string comparison
 *   Space: O(S + A) for the stems and rules, independent of the form count
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The row shows the string currently under inspection.
 *   - The affix being stripped is YELLOW (comparing).
 *   - A restored stem that hits the dictionary is GREEN (sorted).
 *   - A miss is RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Only one prefix and one suffix are applied at a time.
 *   - A rule is usable only when its added text matches the word exactly.
 *   - Restoring the removed text is what makes the lookup reversible.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface AffixRule {
    remove: string;
    add: string;
}

interface Task {
    stems?: string[];
    prefixes?: AffixRule[];
    suffixes?: AffixRule[];
    query?: string;
}

const DEFAULT_STEMS = ["play", "box", "happy", "carry"];
const DEFAULT_PREFIXES: AffixRule[] = [{ remove: "", add: "un" }];
const DEFAULT_SUFFIXES: AffixRule[] = [
    { remove: "", add: "ing" },
    { remove: "y", add: "ies" },
    { remove: "", add: "s" },
];

/** Validate and normalize a list of affix rules. */
function parseRules(raw: unknown, fallback: AffixRule[]): AffixRule[] {
    if (!Array.isArray(raw)) {
        return fallback;
    }
    const rules: AffixRule[] = [];
    for (const entry of raw) {
        if (typeof entry !== "object" || entry === null) {
            continue;
        }
        const candidate = entry as { remove?: unknown; add?: unknown };
        if (typeof candidate.remove !== "string" || typeof candidate.add !== "string") {
            continue;
        }
        if (candidate.add.length === 0 || candidate.add.length > 6 || candidate.remove.length > 6) {
            continue;
        }
        rules.push({ remove: candidate.remove, add: candidate.add });
        if (rules.length >= 8) {
            break;
        }
    }
    return rules.length > 0 ? rules : fallback;
}

/** Expand stems through the rules, used to explain the compression ratio. */
function expandAll(stems: Set<string>, prefixes: AffixRule[], suffixes: AffixRule[]): Set<string> {
    const forms = new Set<string>();
    for (const stem of stems) {
        const afterSuffix = [stem];
        for (const rule of suffixes) {
            if (!stem.endsWith(rule.remove)) {
                continue;
            }
            afterSuffix.push(stem.slice(0, stem.length - rule.remove.length) + rule.add);
        }
        for (const word of afterSuffix) {
            forms.add(word);
            for (const rule of prefixes) {
                if (!word.startsWith(rule.remove)) {
                    continue;
                }
                forms.add(rule.add + word.slice(rule.remove.length));
            }
        }
    }
    return forms;
}

/**
 * Render a string with one highlighted range.
 *
 * @param text Text to display.
 * @param from First highlighted index.
 * @param to One past the last highlighted index.
 * @param state State for the highlighted range.
 * @returns Character entities.
 */
function render(text: string, from = -1, to = -1, state: EntityState = "idle"): VisualEntity[] {
    return [...text].map((char, index) => ({
        id: `char-affix-${index}`,
        type: "character" as const,
        label: char,
        value: char,
        state: index >= from && index < to ? state : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, char },
    }));
}

/**
 * The affix-compression generator.
 *
 * @param input `{ stems, prefixes, suffixes, query }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const stems = new Set(
        Array.isArray(task.stems)
            ? task.stems.filter((stem): stem is string => typeof stem === "string" && stem.length > 0 && stem.length <= 40).slice(0, 32)
            : DEFAULT_STEMS,
    );
    if (stems.size === 0) {
        for (const stem of DEFAULT_STEMS) {
            stems.add(stem);
        }
    }
    const prefixes = parseRules(task.prefixes, DEFAULT_PREFIXES);
    const suffixes = parseRules(task.suffixes, DEFAULT_SUFFIXES);
    const query =
        typeof task.query === "string" && task.query.length > 0 && task.query.length <= 40 ? task.query : "unhappies";
    const expanded = expandAll(stems, prefixes, suffixes);

    let step = 0;
    let matched = false;
    let matchedStem = "";
    let matchedPrefix = "";
    let matchedSuffix = "";

    const frame = (
        text: string,
        from: number,
        to: number,
        state: EntityState,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: render(text, from, to, state),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "text",
        meta: {
            query,
            stems: stems.size,
            expandedForms: expanded.size,
            matched,
            stem: matchedStem,
            prefix: matchedPrefix,
            suffix: matchedSuffix,
            ...extra,
        },
    });

    yield frame(query, -1, -1, "idle", `Look up "${query}" with ${stems.size} stems and ${prefixes.length + suffixes.length} affix rules.`, 0, {
        storedForms: expanded.size,
    });
    step += 1;

    yield frame(query, -1, -1, "idle", `First test the word itself as a stem.`, 1);
    step += 1;
    if (stems.has(query)) {
        matched = true;
        matchedStem = query;
        yield frame(query, 0, query.length, "sorted", `"${query}" is a stem, so the word is known.`, 6);
        step += 1;
    } else {
        yield frame(query, -1, -1, "idle", `"${query}" is not a stem by itself.`, 1);
        step += 1;
    }

    for (let si = 0; si < suffixes.length && !matched; si += 1) {
        const rule = suffixes[si] as AffixRule;
        if (!query.endsWith(rule.add)) {
            yield frame(query, -1, -1, "idle", `Suffix "${rule.add}" does not end the word.`, 2, { ruleIndex: si });
            step += 1;
            continue;
        }
        yield frame(
            query,
            query.length - rule.add.length,
            query.length,
            "comparing",
            `The word ends with "${rule.add}", so the suffix rule applies.`,
            2,
            { ruleIndex: si },
        );
        step += 1;

        const base = query.slice(0, query.length - rule.add.length) + rule.remove;
        yield frame(
            base,
            base.length - rule.remove.length,
            base.length,
            "highlight",
            `Strip "${rule.add}" and restore "${rule.remove}": the remainder is "${base}".`,
            3,
            { ruleIndex: si },
        );
        step += 1;

        yield frame(base, -1, -1, "idle", `Check "${base}" as a stem.`, 6);
        step += 1;
        if (stems.has(base)) {
            matched = true;
            matchedStem = base;
            matchedSuffix = `${rule.remove}|${rule.add}`;
            yield frame(base, 0, base.length, "sorted", `"${base}" is a stem: the word is known.`, 6);
            step += 1;
            break;
        }

        for (let pi = 0; pi < prefixes.length && !matched; pi += 1) {
            const prefix = prefixes[pi] as AffixRule;
            if (!base.startsWith(prefix.add)) {
                yield frame(base, -1, -1, "idle", `Prefix "${prefix.add}" does not start the remainder.`, 4, {
                    ruleIndex: si,
                    prefixIndex: pi,
                });
                step += 1;
                continue;
            }
            yield frame(
                base,
                0,
                prefix.add.length,
                "comparing",
                `The remainder starts with "${prefix.add}", so the prefix rule applies.`,
                4,
                { ruleIndex: si, prefixIndex: pi },
            );
            step += 1;

            const stem = base.slice(prefix.add.length) + prefix.remove;
            yield frame(
                stem,
                0,
                prefix.remove.length,
                "highlight",
                `Strip "${prefix.add}" and restore "${prefix.remove}": the candidate stem is "${stem}".`,
                5,
                { ruleIndex: si, prefixIndex: pi },
            );
            step += 1;

            yield frame(stem, -1, -1, "idle", `Check "${stem}" as a stem.`, 6);
            step += 1;
            if (stems.has(stem)) {
                matched = true;
                matchedStem = stem;
                matchedPrefix = `${prefix.remove}|${prefix.add}`;
                matchedSuffix = `${rule.remove}|${rule.add}`;
                yield frame(stem, 0, stem.length, "sorted", `"${stem}" is a stem: the word is known.`, 6);
                step += 1;
            }
        }
    }

    for (let pi = 0; pi < prefixes.length && !matched; pi += 1) {
        const prefix = prefixes[pi] as AffixRule;
        if (!query.startsWith(prefix.add)) {
            yield frame(query, -1, -1, "idle", `Prefix "${prefix.add}" does not start the word.`, 4, { prefixIndex: pi });
            step += 1;
            continue;
        }
        yield frame(query, 0, prefix.add.length, "comparing", `The word starts with "${prefix.add}".`, 4, {
            prefixIndex: pi,
        });
        step += 1;

        const stem = query.slice(prefix.add.length) + prefix.remove;
        yield frame(
            stem,
            0,
            prefix.remove.length,
            "highlight",
            `Strip "${prefix.add}" and restore "${prefix.remove}": the candidate stem is "${stem}".`,
            5,
            { prefixIndex: pi },
        );
        step += 1;

        yield frame(stem, -1, -1, "idle", `Check "${stem}" as a stem.`, 6);
        step += 1;
        if (stems.has(stem)) {
            matched = true;
            matchedStem = stem;
            matchedPrefix = `${prefix.remove}|${prefix.add}`;
            yield frame(stem, 0, stem.length, "sorted", `"${stem}" is a stem: the word is known.`, 6);
            step += 1;
        }
    }

    yield frame(
        query,
        -1,
        -1,
        matched ? "sorted" : "error",
        matched ? `Done: "${query}" is recognized via the stem "${matchedStem}".` : `Done: no affix combination matched, so "${query}" is unknown.`,
        7,
        { recognized: matched },
    );
}

/** The Affix Compression module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Store the root words and a handful of rules instead of every inflected form. To check a word, peel off the endings and beginnings the rules describe, put back the letters they replaced, and see whether the leftover root is in the dictionary.",
        invariants: [
            "The dictionary contains stems only, never the expanded forms.",
            "A suffix is stripped only when its added text ends the word.",
            "A prefix is stripped only when its added text starts the remainder.",
            "Every restored candidate differs from the query by exactly the applied rules.",
        ],
        correctness:
            "If a rule generated the query from a stem, the query ends with the suffix's added text (or starts with the prefix's added text), and stripping it and restoring the removed text recovers exactly that stem. So the search never misses a generated form. Conversely, whenever a candidate stem is found, applying the same rules to it regenerates the query, so the search never accepts a word the rules cannot produce. Enumerating every single prefix and suffix therefore decides membership exactly.",
        complexityRationale:
            "There is one bare check, one suffix pass, one prefix pass, and at most one prefix check per matching suffix, so O(A) combinations, each doing O(|word|) string work. The stems and rules are stored once, so space is O(S + A) regardless of how many forms they generate.",
        uses: [
            "Spell checkers such as Hunspell and Aspell",
            "Morphological analysis of inflected languages",
            "Compact storage of word lists in embedded systems",
        ],
        references: [
            "Hunspell, affix file format documentation",
            "Jurafsky and Martin, Speech and Language Processing, morphology chapters",
        ],
        workedExample:
            'For the query "unhappies" with stem "happy", prefix un- and suffix rule y -> ies: strip "ies" and restore "y" to get "unhappy", strip "un" to get "happy", and "happy" is a stem, so the lookup succeeds.',
    },
    id: "affix-compression",
    name: "Affix Compression",
    category: "string",
    complexity: { time: "O(A * |word|)", space: "O(S + A)" },
    defaultInput: {
        stems: DEFAULT_STEMS,
        prefixes: DEFAULT_PREFIXES,
        suffixes: DEFAULT_SUFFIXES,
        query: "unhappies",
    },
    visualType: "text",
    run,
    pseudocode: [
        "store the stems in a set and keep the prefix and suffix rules",
        "to check a word, first test it as a stem",
        "for each suffix rule whose added text ends the word",
        "strip that suffix and restore its removed text",
        "for each prefix rule whose added text starts the remainder",
        "strip that prefix and restore its removed text",
        "if the remainder is a stem, the word is recognized",
        "done: report unknown if no combination matched",
    ],
};

export default module;
