/**
 * brace-expansion.ts – Shell-Style Brace Expansion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A pattern such as "a{b,c}d{e,f}" stands for every string obtained by picking
 * one alternative from each brace group. The algorithm repeatedly finds the
 * leftmost brace group, splits its body at top-level commas, and expands each
 * alternative in turn. Groups may be nested, because the body is split only at
 * commas that are not inside another pair of braces.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(r * n) – r results, each assembled from n-character patterns
 *   Space: O(r * n) for the results
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The brace group being expanded is YELLOW (comparing).
 *   - The alternative just substituted is PINK (highlight).
 *   - Finished results are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every result contains no brace characters that were part of a group.
 *   - The number of results is the product of the group sizes.
 *   - An unmatched opening brace is kept as a literal character.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** A brace group located inside a pattern. */
interface BraceGroup {
    start: number;
    end: number;
    alternatives: string[];
}

/** One recorded moment of the expansion. */
interface ExpansionStep {
    pattern: string;
    group: BraceGroup | null;
    chosen: string | null;
    results: string[];
}

/** A safety cap so a pathological pattern cannot generate unbounded work. */
const MAX_STEPS = 2000;

/**
 * Find the leftmost brace group and split its body at top-level commas.
 *
 * @param pattern The pattern to scan.
 * @returns The group, or null when there is no matched pair.
 */
function findGroup(pattern: string): BraceGroup | null {
    const start = pattern.indexOf("{");
    if (start < 0) {
        return null;
    }
    let depth = 0;
    let end = -1;
    for (let i = start; i < pattern.length; i += 1) {
        const char = pattern.charAt(i);
        if (char === "{") {
            depth += 1;
        } else if (char === "}") {
            depth -= 1;
            if (depth === 0) {
                end = i;
                break;
            }
        }
    }
    if (end < 0) {
        return null;
    }
    const body = pattern.slice(start + 1, end);
    const alternatives: string[] = [];
    let level = 0;
    let from = 0;
    for (let i = 0; i < body.length; i += 1) {
        const char = body.charAt(i);
        if (char === "{") {
            level += 1;
        } else if (char === "}") {
            level -= 1;
        } else if (char === "," && level === 0) {
            alternatives.push(body.slice(from, i));
            from = i + 1;
        }
    }
    alternatives.push(body.slice(from));
    return { start, end, alternatives };
}

/**
 * Build the character row for a pattern and the results so far.
 *
 * @param pattern The pattern being expanded.
 * @param group The highlighted group, or null.
 * @param results Results recorded so far.
 * @returns Character entities for the text layout.
 */
function makeView(pattern: string, group: BraceGroup | null, results: string[]): VisualEntity[] {
    const display = `${pattern}  |  ${results.join(" ")}`;
    return makeCharacters(display).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (group && index >= group.start && index <= group.end) {
            state = "comparing";
        } else if (index >= pattern.length + 4) {
            state = "sorted";
        }
        return { ...char, state };
    });
}

/**
 * The brace expansion generator.
 *
 * @param input `{ pattern }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { pattern?: string } | null) ?? {};
    const pattern = typeof task.pattern === "string" ? task.pattern : "a{b,c}d{e,f}";

    const steps: ExpansionStep[] = [];
    const results: string[] = [];

    const walk = (current: string): void => {
        if (steps.length >= MAX_STEPS) {
            return;
        }
        const group = findGroup(current);
        if (!group) {
            results.push(current);
            steps.push({ pattern: current, group: null, chosen: null, results: results.slice() });
            return;
        }
        for (const alternative of group.alternatives) {
            steps.push({
                pattern: current,
                group,
                chosen: alternative,
                results: results.slice(),
            });
            if (steps.length >= MAX_STEPS) {
                return;
            }
            walk(`${current.slice(0, group.start)}${alternative}${current.slice(group.end + 1)}`);
        }
    };
    walk(pattern);

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeView(pattern, null, []),
        edges: [],
        description: `Expanding "${pattern}".`,
        codeLineNumber: 0,
        layout: "text",
        meta: { pattern, results: 0 },
    };
    step += 1;

    for (const entry of steps) {
        if (entry.group) {
            yield {
                stepNumber: step,
                entities: makeView(entry.pattern, entry.group, entry.results),
                edges: [],
                description: `Found group "${entry.pattern.slice(entry.group.start, entry.group.end + 1)}" at position ${entry.group.start}.`,
                codeLineNumber: 1,
                layout: "text",
                meta: { pattern: entry.pattern, results: entry.results.length },
            };
            step += 1;

            yield {
                stepNumber: step,
                entities: makeView(entry.pattern, entry.group, entry.results),
                edges: [],
                description: `Splitting it into ${entry.group.alternatives.length} alternatives: ${entry.group.alternatives.map((alt) => `"${alt}"`).join(", ")}.`,
                codeLineNumber: 3,
                layout: "text",
                meta: { pattern: entry.pattern, alternatives: entry.group.alternatives.length },
            };
            step += 1;

            const expanded = `${entry.pattern.slice(0, entry.group.start)}${entry.chosen}${entry.pattern.slice(entry.group.end + 1)}`;
            yield {
                stepNumber: step,
                entities: makeView(expanded, null, entry.results),
                edges: [],
                description: `Choosing "${entry.chosen}" gives "${expanded}".`,
                codeLineNumber: 4,
                layout: "text",
                meta: { pattern: expanded, chosen: entry.chosen, results: entry.results.length },
            };
            step += 1;
        } else {
            yield {
                stepNumber: step,
                entities: makeView(entry.pattern, null, entry.results),
                edges: [],
                description: `No brace group left; recording "${entry.pattern}" as a result.`,
                codeLineNumber: 2,
                layout: "text",
                meta: { pattern: entry.pattern, results: entry.results.length },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeView(pattern, null, results),
        edges: [],
        description: `Expanded "${pattern}" into ${results.length} strings.`,
        codeLineNumber: 5,
        layout: "text",
        meta: { pattern, results: results.length, expanded: results.slice() },
    };
}

/** The brace expansion module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of each brace group as a menu of choices. Expanding one group forks the current pattern into one copy per choice, and the process repeats until no group remains. Nested groups work because the comma splitter only cuts at the top level of a group body.",
        invariants: [
            "Every recorded result is a brace-free string derived from the original pattern.",
            "Each expansion step removes the leftmost matched group and adds exactly one alternative.",
            "The number of final results equals the product of the group sizes.",
        ],
        correctness:
            "The leftmost matched group is replaced by each of its alternatives exactly once, and the recursive call expands the remainder of the pattern. Because the alternatives are split only at commas outside nested braces, a nested group is never cut in the middle. Every choice combination is therefore reached exactly once, and a pattern without a group is recorded verbatim.",
        complexityRationale:
            "If a pattern has r final results of length at most n, the walk performs one step per intermediate pattern and each step scans and rebuilds a string of length n, giving O(r * n) work. Storing the results costs O(r * n). The MAX_STEPS cap bounds pathological inputs.",
        uses: [
            "Shell commands such as mkdir src/{a,b,c}",
            "Generating test file names and configuration variants",
            "Teaching recursive enumeration of combinations",
        ],
        references: [
            "Bash Reference Manual, Section 3.5.1: Brace Expansion",
            "Kernighan and Pike, The Unix Programming Environment",
        ],
        workedExample:
            'For "a{b,c}d{e,f}", the first group gives "abd{e,f}" and "acd{e,f}". Expanding the second group in each produces "abde", "abdf", "acde", and "acdf", which is four results, the product of the two group sizes.',
    },
    id: "brace-expansion",
    name: "Brace Expansion",
    category: "string",
    complexity: { time: "O(r * n)", space: "O(r * n)" },
    // Two groups of two alternatives each, so four results appear.
    defaultInput: { pattern: "a{b,c}d{e,f}" },
    visualType: "text",
    run,
    pseudocode: [
        "start with the pattern and an empty list of results",
        "find the leftmost brace group and its matching close",
        "if there is no brace group, record the pattern as a result",
        "split the group body at top-level commas",
        "replace the group with one alternative and expand the new pattern",
        "done: return the results",
    ],
};

export default module;
