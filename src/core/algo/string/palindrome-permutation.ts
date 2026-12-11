/**
 * palindrome-permutation.ts - Can the characters be rearranged into a palindrome?
 *
 * A multiset of characters can form a palindrome exactly when at most one
 * character has an odd frequency: every other character is split into matching
 * pairs on the two ends, and the lone odd character (if any) sits in the middle.
 *
 *   Time:  O(n) over the string
 *   Space: O(k) for the distinct characters
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

function makeText(text: string, states: Map<number, EntityState>): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "carrace";

    const counts = new Map<string, number>();
    let oddCount = 0;
    let step = 0;

    const statesFor = (upto: number, current: number): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (let i = 0; i < text.length; i += 1) {
            states.set(i, i < upto ? "sorted" : i === current ? "comparing" : "idle");
        }
        return states;
    };

    const snapshot = (): Record<string, number> => Object.fromEntries(counts);

    yield {
        stepNumber: step,
        entities: makeText(text, new Map()),
        edges: [],
        description: `Tally the characters of "${text}" to see whether a palindrome is possible.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { text, counts: snapshot(), oddCount },
    };
    step += 1;

    for (let i = 0; i < text.length; i += 1) {
        const char = text[i] as string;
        const next = (counts.get(char) ?? 0) + 1;
        counts.set(char, next);
        oddCount += next % 2 === 1 ? 1 : -1;

        yield {
            stepNumber: step,
            entities: makeText(text, statesFor(i + 1, i)),
            edges: [],
            description: `Read "${char}": its count is now ${next}; ${oddCount} character(s) have an odd count.`,
            codeLineNumber: 1,
            layout: "text",
            meta: { text, char, count: next, counts: snapshot(), oddCount },
        };
        step += 1;

        if (next % 2 === 1) {
            yield {
                stepNumber: step,
                entities: makeText(text, statesFor(i + 1, i)),
                edges: [],
                description: `"${char}" is now unpaired and must wait for a matching partner.`,
                codeLineNumber: 2,
                layout: "text",
                meta: { text, char, count: next, counts: snapshot(), oddCount },
            };
        } else {
            yield {
                stepNumber: step,
                entities: makeText(text, statesFor(i + 1, i)),
                edges: [],
                description: `"${char}" found its partner, so the pair can sit on opposite ends.`,
                codeLineNumber: 3,
                layout: "text",
                meta: { text, char, count: next, counts: snapshot(), oddCount },
            };
        }
        step += 1;
    }

    const canPermute = oddCount <= 1;
    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < text.length; i += 1) finalStates.set(i, "sorted");
    yield {
        stepNumber: step,
        entities: makeText(text, finalStates),
        edges: [],
        description: canPermute
            ? `${oddCount} odd count(s): at most one, so "${text}" can be rearranged into a palindrome.`
            : `${oddCount} odd counts: more than one, so "${text}" cannot be rearranged into a palindrome.`,
        codeLineNumber: 4,
        layout: "text",
        meta: { text, counts: snapshot(), oddCount, canPermute },
    };
}

const module: AlgorithmModule = {
    id: "palindrome-permutation",
    name: "Palindrome Permutation",
    category: "string",
    complexity: { time: "O(n)", space: "O(k)" },
    defaultInput: { text: "carrace" },
    visualType: "text",
    run,
    pseudocode: [
        "tally how often each character appears",
        "count the characters whose frequency is odd",
        "each pair of equal characters can sit on opposite ends of the palindrome",
        "at most one unpaired character can sit in the middle",
        "the string can be rearranged into a palindrome when the odd count is at most one",
    ],
    education: {
        intuition:
            "A palindrome reads the same forward and backward, so almost every character must appear in matching pairs, one copy on each side. Only the middle slot may hold a single unpaired character. Counting frequencies and checking how many are odd answers the question without building any arrangement.",
        invariants: [
            "The tally always equals the exact frequency of each character read so far.",
            "The odd counter equals the number of characters with an odd frequency.",
            "A frequency flips the odd counter by exactly one when it changes parity.",
        ],
        correctness:
            "If a palindrome arrangement exists, every character except possibly the middle one occupies symmetric positions, so at most one character can have an odd count. Conversely, when at most one count is odd, place half of each character's copies on the left, mirror them on the right, and put the single odd copy in the middle. The two directions together show the criterion is exact.",
        complexityRationale:
            "The loop reads each character once and does constant work per character with a hash map lookup, so time is linear. The map holds one entry per distinct character, which is at most the alphabet size, so space is O(k).",
        uses: [
            "Checking whether a word can form a palindrome puzzle",
            "Validating palindromic rearrangements in text games",
            "Teaching frequency counting and parity",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Volume 3, Section 6.1",
            "LeetCode problem 266, Palindrome Permutation",
        ],
        workedExample:
            'For "carrace" the counts are c:2, a:2, r:2, e:1, so only one character is odd and the letters can form "racecar".',
    },
};

export default module;
