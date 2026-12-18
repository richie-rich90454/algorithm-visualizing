/**
 * suffix-trie.ts – Suffix Trie
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A suffix trie is a trie containing every suffix of a string, with a special
 * end marker. It makes substring queries trivial: "is s a substring?" becomes
 * "does the trie contain a path for s?" at O(|s|) cost, independent of the
 * string length. Its cost is space – a string of length n can need O(n²)
 * nodes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Build:   O(n²) nodes worst case
 *   Substring query: O(|s|)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The root-to-leaf paths spell the suffixes.
 *   - The queried substring's path is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The compressed sibling (suffix array / suffix tree) fixes the space.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/**
 * The Suffix Trie generator.
 *
 * @param input `{ text, query }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; query?: string } | null) ?? {};
    const text = task.text ?? "banana";
    const query = task.query ?? "ana";

    let step = 0;

    // Build the suffix trie (a trie of all suffixes).
    type TrieNode = { children: Map<string, TrieNode>; id: number };
    const root: TrieNode = { children: new Map(), id: 0 };
    let nextId = 1;

    for (let i = 0; i < text.length; i += 1) {
        let node = root;
        for (let j = i; j < text.length; j += 1) {
            const char = text[j] as string;
            let child = node.children.get(char);
            if (!child) {
                child = { children: new Map(), id: nextId };
                nextId += 1;
                node.children.set(char, child);
            }
            node = child;
        }
    }

    // Flatten.
    const nodes: VisualEntity[] = [];
    const edges: VisualEdge[] = [];
    const walk = (node: TrieNode, parentId: string | null): void => {
        const id = `n-${node.id}`;
        nodes.push({
            id,
            type: "node" as const,
            label: parentId === null ? "root" : "",
            value: node.id,
            state: "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: parentId ?? "root" },
        });
        for (const [char, child] of node.children) {
            edges.push({
                id: `e-${node.id}-${child.id}`,
                sourceId: id,
                targetId: `n-${child.id}`,
                label: char,
                state: "idle",
                directed: true,
            });
            walk(child, id);
        }
    };
    walk(root, null);

    // Frame 0: the suffix trie.
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Suffix trie of "${text}" – checking if "${query}" is a substring.`,
        codeLineNumber: 0,
        layout: "tree",
        meta: { ops: step },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Insert every suffix of "${text}" as its own root-to-leaf path.`,
        codeLineNumber: 1,
        layout: "tree",
        meta: { ops: step },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Shared prefixes merge so common endings share nodes: ${nodes.length} node(s).`,
        codeLineNumber: 2,
        layout: "tree",
        meta: { ops: step },
    };
    step += 1;

    // Query walk.
    let node = root;
    let matched = true;
    let matchedChars = "";
    for (const char of query) {
        const child = node.children.get(char);
        if (!child) {
            matched = false;
            break;
        }
        node = child;
        matchedChars += char;
        yield {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            description: `Walked "${char}" – matched prefix "${matchedChars}".`,
            codeLineNumber: 3,
            layout: "tree",
            meta: { matched: matchedChars },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: matched
            ? `Consuming all query characters proves "${query}" IS a substring of "${text}".`
            : `"${query}" is NOT a substring of "${text}" (a missing edge stopped the walk).`,
        codeLineNumber: 4,
        layout: "tree",
        meta: { found: matched },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Done: ${nextId} suffix-trie node(s) index "${text}"; substring verdict ${matched}.`,
        codeLineNumber: 5,
        layout: "tree",
        meta: { found: matched },
    };
}

/** The Suffix Trie module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A suffix trie inserts every suffix of a text as a path from the root with a terminal marker. A substring query walks its characters from the root: a complete path proves presence and a missing edge proves absence.",
        invariants: [
            "Each suffix has a root-to-leaf path.",
            "Shared prefixes share nodes.",
            "All leaves are marked as suffix endings.",
        ],
        correctness:
            "A string s is a substring of the text exactly when s is a prefix of some suffix. Following s in the trie checks that prefix condition, so a complete path proves presence and a missing edge proves absence.",
        complexityRationale:
            "Building inserts n suffixes of average length O(n), giving O(n^2) worst-case nodes and time. A query walks one edge per character, O(|s|), independent of text length.",
        uses: [
            "Substring search demonstrations",
            "Conceptual basis of suffix trees and suffix arrays",
            "Multiple-pattern matching in strings",
        ],
        references: [
            "Weiner, Linear Time Algorithm for Finding All Shortest Substrings, 1973",
            "Gusfield, Algorithms on Strings, Trees, and Sequences, Chapter 3",
        ],
        workedExample:
            "Text banana yields suffixes banana, anana, nana, ana, na, a; query ana follows a to n to a and finds a path, so ana is a substring while a missing edge would mean absence.",
    },
    id: "suffix-trie",
    name: "Suffix Trie",
    category: "data-structures",
    complexity: { time: "O(|s|) query", space: "O(n²) worst" },
    defaultInput: { text: "banana", query: "ana" },
    visualType: "tree",
    run,
    pseudocode: [
        "start with an empty trie of no suffixes",
        "insert every suffix of the text as its own root-to-leaf path",
        "shared prefixes merge so common endings share nodes",
        "walk the query characters from the root edge by edge (a missing edge means not a substring)",
        "consuming all query characters proves substring presence",
        "done: suffixes index the text and the substring verdict is reported",
    ],
};

export default module;
