/**
 * stanley-sequence.ts - The Greedy Stanley Sequence S(0, 1).
 *
 * Start with 0 and 1, then repeatedly take the smallest integer larger than
 * the last term that does not complete a three-term arithmetic progression
 * with two earlier terms. The result is the famous sequence of numbers whose
 * base-3 digits are only 0 and 1.
 *
 *   Time:  O(terms^3) for the naive progression search
 *   Space: O(terms)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_TERMS = 12;

/** Bars for the chosen sequence, optionally with the candidate appended. */
function bars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? (index === values.length - 1 ? "active" : "idle"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { terms?: number } | null) ?? {};
    const terms = Math.max(
        3,
        Math.min(20, typeof task.terms === "number" ? Math.trunc(task.terms) : DEFAULT_TERMS),
    );
    const sequence: number[] = [0, 1];
    let step = 0;

    yield {
        stepNumber: step,
        entities: bars(sequence),
        edges: [],
        description: "Seed the Stanley sequence with 0 and 1.",
        codeLineNumber: 0,
        layout: "array",
        meta: { terms, length: sequence.length, sequence: sequence.slice() },
    };
    step += 1;

    while (sequence.length < terms) {
        let candidate = (sequence[sequence.length - 1] ?? 0) + 1;
        let accepted = false;

        while (!accepted) {
            yield {
                stepNumber: step,
                entities: bars(sequence),
                edges: [],
                description: `Try candidate ${candidate}.`,
                codeLineNumber: 1,
                layout: "array",
                meta: { terms, candidate, length: sequence.length },
            };
            step += 1;

            let pair: [number, number] | null = null;
            for (let i = 0; i < sequence.length && pair === null; i += 1) {
                for (let j = i + 1; j < sequence.length; j += 1) {
                    if (2 * (sequence[j] ?? 0) - (sequence[i] ?? 0) === candidate) {
                        pair = [sequence[i] ?? 0, sequence[j] ?? 0];
                        break;
                    }
                }
            }

            yield {
                stepNumber: step,
                entities: bars(sequence),
                edges: [],
                description:
                    pair === null
                        ? `No two chosen values complete an arithmetic progression with ${candidate}.`
                        : `${pair[0]}, ${pair[1]}, ${candidate} is an arithmetic progression, so it is forbidden.`,
                codeLineNumber: 2,
                layout: "array",
                meta: { terms, candidate, pair: pair === null ? null : pair.slice() },
            };
            step += 1;

            if (pair !== null) {
                yield {
                    stepNumber: step,
                    entities: bars(sequence),
                    edges: [],
                    description: `Discard ${candidate} and try ${candidate + 1}.`,
                    codeLineNumber: 3,
                    layout: "array",
                    meta: { terms, candidate, rejected: true },
                };
                step += 1;
                candidate += 1;
                continue;
            }

            sequence.push(candidate);
            accepted = true;
            yield {
                stepNumber: step,
                entities: bars(sequence),
                edges: [],
                description: `Append ${candidate}; the sequence now has ${sequence.length} terms.`,
                codeLineNumber: 4,
                layout: "array",
                meta: { terms, candidate, length: sequence.length, sequence: sequence.slice() },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: bars(sequence),
        edges: [],
        description: `Requested ${terms} terms are chosen.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { terms, length: sequence.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(sequence),
        edges: [],
        description: `Done: ${sequence.join(", ")}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { terms, sequence: sequence.slice(), noThreeTermProgression: true },
    };
}

/** The Stanley sequence module. */
const module: AlgorithmModule = {
    id: "stanley-sequence",
    name: "Stanley Sequence",
    category: "math",
    complexity: { time: "O(t^3)", space: "O(t)" },
    defaultInput: { terms: DEFAULT_TERMS },
    visualType: "array",
    run,
    pseudocode: [
        "start the set with the seed values 0 and 1",
        "let candidate be one more than the largest chosen value",
        "look for two chosen values that complete an arithmetic progression with candidate",
        "if such a pair exists, discard candidate and try the next integer",
        "otherwise append candidate to the set",
        "stop once the requested number of terms is chosen",
        "done: report the sequence",
    ],
    education: {
        intuition:
            "A three-term arithmetic progression is three equally spaced numbers, so the largest is determined by the other two. Greedily taking the smallest number that does not extend any progression keeps the set progression-free, and the resulting set turns out to be exactly the numbers written with ternary digits 0 and 1.",
        invariants: [
            "The chosen set contains no three-term arithmetic progression.",
            "Every integer below the next candidate was either chosen or rejected for a concrete progression.",
            "The sequence is strictly increasing and starts with 0 and 1.",
        ],
        correctness:
            "The inner search tests the exact definition: candidate is rejected if and only if two chosen values a < b satisfy b - a = candidate - b. A rejected candidate can never belong to a progression-free extension, and an accepted one preserves the invariant because no pair produces it. This is precisely the greedy construction of S(0,1). The base-3 characterization follows by induction on the ternary digits: numbers with digits 0 and 1 are closed under the relevant averaging argument, and every other residue class is forced out.",
        complexityRationale:
            "For each of t terms the search may test O(t) candidates and each test compares O(t^2) pairs, giving O(t^3) time in the worst case. Only the chosen sequence is stored, so space is O(t).",
        uses: [
            "Combinatorial number theory and Ramsey-type constructions",
            "Generating sets with no arithmetic structure for tests",
            "Teaching greedy algorithms and base representations",
        ],
        references: [
            "Stanley, 'A note on the sequence 0, 1, 3, 4, ...', 1978",
            "Erdos and Graham, Old and New Problems and Results in Combinatorial Number Theory",
        ],
        workedExample:
            "From the seeds 0 and 1, candidate 2 completes 0, 1, 2 and is rejected. Candidate 3 has no equal-gap pair and is accepted. Next, 4 is accepted, 5 is rejected because 1, 3, 5 is a progression, 6 because of 0, 3, 6, 7 because of 1, 4, 7, and 8 because of 0, 4, 8. Candidate 9 is accepted, giving 0, 1, 3, 4, 9.",
    },
};

export default module;
