/**
 * t9-predictive-text.ts – Decode a phone keypad sequence with a trie.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * T9 maps each digit 2-9 to a group of letters. Given a digit string and a
 * dictionary, this module builds a prefix trie of the dictionary and walks it
 * one digit at a time, keeping only children whose letter belongs to that
 * digit's group. Surviving prefixes are the possible words being typed, and
 * the nodes that end a word after the last digit are the predictions.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(d * w) for d digits and w dictionary characters in the worst case
 *   Space: O(w) for the trie
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The digit string is drawn as boxes with the current digit YELLOW.
 *   - Surviving candidate prefixes are appended after the digits.
 *   - Pruned candidates disappear from the row.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

type Node = {
    prefix: string;
    word: string | null;
    children: Map<string, Node>;
};

const KEYPAD: Record<string, string> = {
    "2": "abc",
    "3": "def",
    "4": "ghi",
    "5": "jkl",
    "6": "mno",
    "7": "pqrs",
    "8": "tuv",
    "9": "wxyz",
};

const DEFAULT_DICTIONARY = ["good", "home", "gone", "hood", "gold", "golf", "hold"];

function newNode(prefix: string): Node {
    return { prefix, word: null, children: new Map() };
}

function insert(root: Node, word: string): void {
    let node = root;
    for (const letter of word) {
        let child = node.children.get(letter);
        if (!child) {
            child = newNode(node.prefix + letter);
            node.children.set(letter, child);
        }
        node = child;
    }
    node.word = word;
}

function row(digits: string, active: number, candidates: string[]): VisualEntity[] {
    const text = `${digits}   ${candidates.join(" ")}`;
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (index < digits.length) {
            if (index === active) state = "comparing";
            else if (index < active) state = "visited";
        } else if (index >= digits.length + 3) {
            state = "highlight";
        }
        return { ...char, state };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { digits?: string; dictionary?: string[] } | null) ?? {};
    const digits =
        typeof task.digits === "string" && /^[2-9]+$/.test(task.digits) ? task.digits : "4663";
    const dictionary = Array.isArray(task.dictionary)
        ? task.dictionary.filter(
              (word): word is string => typeof word === "string" && /^[a-z]+$/.test(word),
          )
        : DEFAULT_DICTIONARY;

    const root = newNode("");
    const nodes: Node[] = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: row(digits, -1, []),
        edges: [],
        description: `Decode ${digits} against a dictionary of ${dictionary.length} words.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { digits, dictionarySize: dictionary.length, candidates: [] },
    };
    step += 1;

    for (const word of dictionary) {
        insert(root, word);
        yield {
            stepNumber: step,
            entities: row(digits, -1, []),
            edges: [],
            description: `Insert "${word}" into the prefix trie.`,
            codeLineNumber: 1,
            layout: "text",
            meta: { inserted: word, dictionarySize: dictionary.length, candidates: [] },
        };
        step += 1;
    }

    nodes.push(root);
    let dead = false;
    for (let position = 0; position < digits.length; position += 1) {
        const digit = digits[position]!;
        const letters = KEYPAD[digit] ?? "";

        yield {
            stepNumber: step,
            entities: row(
                digits,
                position,
                nodes.map((node) => node.prefix || "·"),
            ),
            edges: [],
            description: `Advance to digit ${digit} (letters ${letters}).`,
            codeLineNumber: 2,
            layout: "text",
            meta: { digit, position, letters, candidates: nodes.map((node) => node.prefix) },
        };
        step += 1;

        const next: Node[] = [];
        for (const node of nodes) {
            for (const letter of letters) {
                const child = node.children.get(letter);
                if (child) next.push(child);
            }
        }
        nodes.length = 0;
        nodes.push(...next);

        yield {
            stepNumber: step,
            entities: row(
                digits,
                position,
                nodes.map((node) => node.prefix),
            ),
            edges: [],
            description: `Keep children whose letter is in ${letters}: ${nodes.length} prefix${nodes.length === 1 ? "" : "es"}.`,
            codeLineNumber: 3,
            layout: "text",
            meta: { digit, position, candidates: nodes.map((node) => node.prefix) },
        };
        step += 1;

        const alive = nodes.length > 0;
        yield {
            stepNumber: step,
            entities: row(
                digits,
                position,
                nodes.map((node) => node.prefix),
            ),
            edges: [],
            description: alive
                ? `Record surviving prefixes: ${nodes.map((node) => node.prefix).join(", ")}.`
                : `No word starts with ${digits.slice(0, position + 1)}; stop early.`,
            codeLineNumber: 4,
            layout: "text",
            meta: { digit, position, candidates: nodes.map((node) => node.prefix) },
        };
        step += 1;

        if (!alive) {
            dead = true;
            break;
        }
    }

    const matches = dead
        ? []
        : nodes.filter((node) => node.word !== null).map((node) => node.word!);
    matches.sort((a, b) => dictionary.indexOf(a) - dictionary.indexOf(b));
    yield {
        stepNumber: step,
        entities: row(digits, digits.length - 1, matches),
        edges: [],
        description: `Completed words: ${matches.length > 0 ? matches.join(", ") : "none"}.`,
        codeLineNumber: 5,
        layout: "text",
        meta: { matches, candidates: matches },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: row(digits, -1, matches),
        edges: [],
        description: `Done: ${matches.length} prediction${matches.length === 1 ? "" : "s"} for ${digits}.`,
        codeLineNumber: 6,
        layout: "text",
        meta: { digits, matches, count: matches.length },
    };
}

const module: AlgorithmModule = {
    id: "t9-predictive-text",
    name: "T9 Predictive Text",
    category: "string",
    complexity: { time: "O(d * w)", space: "O(w)" },
    defaultInput: { digits: "4663", dictionary: DEFAULT_DICTIONARY },
    visualType: "text",
    run,
    pseudocode: [
        "start with the digit string, the dictionary, and the keypad map",
        "build a prefix trie from the dictionary words",
        "walk the trie one digit at a time from the surviving nodes",
        "at digit d, keep only children whose letter maps to d",
        "if none remain stop early, otherwise record the surviving prefixes",
        "after the last digit, collect the words ending at surviving nodes",
        "done: return the matching words in dictionary order",
    ],
    education: {
        intuition:
            "Old phone keypads collapse several letters onto one key, so a digit sequence is ambiguous. A trie turns the dictionary into a tree of prefixes: each digit keeps only the branches whose letter sits on that key. After the last digit, the surviving nodes that mark a word end are exactly the possible intended words.",
        invariants: [
            "Every surviving node's prefix is a dictionary prefix spellable by the digits read so far.",
            "Pruning never removes a node that could still lead to a match.",
            "The candidate set only shrinks as more digits are consumed.",
            "A node marked as a word end always stores the complete word.",
        ],
        correctness:
            "Initially the root spells the empty prefix, which every word extends. On digit d the algorithm keeps exactly the children labeled with a letter from d's key group, so by induction each surviving prefix is spellable by the digits read and is a prefix of some dictionary word. After all digits, a surviving node is a complete match exactly when it is marked as a word end.",
        complexityRationale:
            "Building the trie touches each dictionary character once. Each digit then visits the surviving nodes and their at most four keypad children, so the search is bounded by the number of trie nodes reachable along the digit path. The trie stores one node per distinct dictionary prefix.",
        uses: [
            "Predictive text on feature phones and TV remotes",
            "Accessible input where fewer keys are available",
            "Teaching tries and prefix pruning",
            "Decoding numeric codes on phone menus",
        ],
        references: [
            "Arnold, Predictive Text Entry Systems: A Survey, 2002",
            "Knuth, The Art of Computer Programming, Volume 3, Trie searching",
            "Silfverberg et al., Predicting Text Entry Speed on Mobile Phones, CHI 2000",
        ],
        workedExample:
            "With digits 4663 and the words good, home, gone, hood, gold, golf, hold: 4 keeps the g and h branches, both 6s keep o, and 3 keeps d or e, leaving good, home, gone, and hood as completions.",
    },
};

export default module;
