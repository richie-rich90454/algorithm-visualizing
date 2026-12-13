/**
 * lyndon-tree.ts - The Standard Factorization Tree of a Lyndon Word
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Lyndon word is strictly smaller than every proper suffix of itself. Every
 * Lyndon word of length at least two factors uniquely as u v, where u and v
 * are Lyndon and u is smaller than v; v is the longest proper Lyndon suffix.
 * Applying the split recursively turns the word into a binary tree whose
 * leaves are its characters. This is the Lyndon tree, the structure behind
 * run enumeration and many suffix-order algorithms.
 *
 * The module accepts only Lyndon words. Other input falls back to the default
 * so that every frame stays meaningful.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) with naive suffix comparisons at each of O(n) nodes
 *   Space: O(n) nodes and O(n) edges for a word of length n
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The segment being split is YELLOW (comparing).
 *   - Finished subtrees are BLUE (visited).
 *   - The chosen suffix is PINK (highlight).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface Task {
    word?: string;
}

const DEFAULT_WORD = "ababb";

function isLyndon(word: string): boolean {
    if (word.length === 0) return false;
    for (let start = 1; start < word.length; start += 1) {
        if (word >= word.slice(start)) return false;
    }
    return true;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const raw = typeof task.word === "string" && task.word.length > 0 ? task.word : DEFAULT_WORD;
    const word = isLyndon(raw) ? raw : DEFAULT_WORD;

    const parentMap = new Map<string, string | null>();
    const ids: string[] = [];
    const built = new Set<string>();
    const intervals: string[] = [];
    let leaves = 0;
    let internal = 0;
    let height = 0;
    let step = 0;
    let active: string | null = null;
    let activeSuffix = "";

    const idOf = (lo: number, hi: number): string => `${lo}-${hi}`;

    const snapshot = (description: string, codeLineNumber: number, meta: MetaValue = {}): VisualFrame => {
        const entities = makeTreeNodes(parentMap, ids).map((node) => {
            const key = node.id.slice("node-".length);
            const [lo, hi] = key.split("-").map(Number) as [number, number];
            let state: EntityState = built.has(key) ? "visited" : "unvisited";
            if (key === active) state = "comparing";
            if (activeSuffix !== "" && word.slice(lo, hi) === activeSuffix) state = "highlight";
            return {
                ...node,
                state,
                metadata: { ...node.metadata, lo, hi, length: hi - lo },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: makeTreeEdges(parentMap, ids).map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                word,
                leaves,
                internal,
                height,
                ...((meta as Record<string, MetaValue>) ?? {}),
            },
        };
    };

    const rootKey = idOf(0, word.length);
    ids.push(rootKey);
    parentMap.set(rootKey, null);
    intervals.push(rootKey);
    yield snapshot(`The word "${word}" is a Lyndon word: it is smaller than every proper suffix.`, 0, {
        length: word.length,
    });

    // Replay the recursion as an explicit stack so each phase can emit frames.
    const stack: Array<{ lo: number; hi: number; parent: string | null; phase: number; split?: number }> = [
        { lo: 0, hi: word.length, parent: null, phase: 0 },
    ];
    const heights = new Map<string, number>();
    while (stack.length > 0) {
        const frame = stack.pop() as { lo: number; hi: number; parent: string | null; phase: number; split?: number };
        const key = idOf(frame.lo, frame.hi);
        if (frame.phase === 0) {
            if (!parentMap.has(key)) {
                ids.push(key);
                parentMap.set(key, frame.parent);
                intervals.push(key);
            }
            active = key;
            activeSuffix = "";
            yield snapshot(`Build the segment [${frame.lo}, ${frame.hi}) = "${word.slice(frame.lo, frame.hi)}".`, 1, {
                segment: word.slice(frame.lo, frame.hi),
            });
            if (frame.hi - frame.lo === 1) {
                leaves += 1;
                built.add(key);
                heights.set(key, 1);
                yield snapshot(`One character: create the leaf "${word[frame.lo]}".`, 2, {
                    leaf: word[frame.lo],
                });
                continue;
            }
            let split = -1;
            for (let start = frame.lo + 1; start < frame.hi; start += 1) {
                const suffix = word.slice(start, frame.hi);
                const prefix = word.slice(frame.lo, start);
                activeSuffix = suffix;
                yield snapshot(
                    `Is "${suffix}" a Lyndon suffix with Lyndon prefix "${prefix}"?`,
                    3,
                    { suffix, prefix },
                );
                if (isLyndon(suffix) && isLyndon(prefix)) {
                    split = start;
                    break;
                }
            }
            if (split < 0) split = frame.hi - 1;
            activeSuffix = word.slice(split, frame.hi);
            yield snapshot(
                `Split "${word.slice(frame.lo, frame.hi)}" into "${word.slice(frame.lo, split)}" and "${word.slice(split, frame.hi)}".`,
                4,
                { split, left: word.slice(frame.lo, split), right: word.slice(split, frame.hi) },
            );
            stack.push({ ...frame, phase: 1, split });
            stack.push({ lo: split, hi: frame.hi, parent: key, phase: 0 });
            stack.push({ lo: frame.lo, hi: split, parent: key, phase: 0 });
        } else {
            const split = frame.split ?? frame.hi - 1;
            yield snapshot(`Both children of "${word.slice(frame.lo, frame.hi)}" are ready; attach them.`, 5, {
                split,
            });
            const leftHeight = heights.get(idOf(frame.lo, split)) ?? 1;
            const rightHeight = heights.get(idOf(split, frame.hi)) ?? 1;
            const ownHeight = 1 + Math.max(leftHeight, rightHeight);
            heights.set(key, ownHeight);
            height = Math.max(height, ownHeight);
            internal += 1;
            built.add(key);
            active = key;
            activeSuffix = "";
            yield snapshot(
                `Internal node [${frame.lo}, ${frame.hi}) has height ${ownHeight}.`,
                6,
                { height: ownHeight },
            );
        }
    }

    active = null;
    activeSuffix = "";
    yield snapshot(
        `Done: the root "${word}" covers the whole word with ${leaves} leaves and ${internal} internal nodes.`,
        7,
        { root: rootKey, intervals: [...intervals].sort(), height },
    );
}

const module: AlgorithmModule = {
    id: "lyndon-tree",
    name: "Lyndon Tree",
    category: "tree",
    complexity: { time: "O(n^3)", space: "O(n)" },
    defaultInput: { word: DEFAULT_WORD },
    visualType: "tree",
    run,
    pseudocode: [
        "read the word and confirm it is Lyndon",
        "build the tree for the segment [lo, hi)",
        "if the segment is one character, create a leaf",
        "otherwise scan proper suffixes for the longest Lyndon one",
        "split the segment into prefix u and suffix v",
        "build the left tree for u and the right tree for v",
        "attach both trees under a new internal node",
        "done: the root spans the whole word",
    ],
    education: {
        intuition:
            "Lyndon words are the atoms of lexicographic order: they are smaller than all their suffixes. Their standard factorization peels off the longest Lyndon suffix, and repeating the split produces a binary tree. The tree records the self-similar structure of the word and is the backbone of algorithms that enumerate runs and build suffix arrays.",
        invariants: [
            "Every node of the tree represents a Lyndon factor of the whole word.",
            "An internal node's word is the concatenation of its left and right children.",
            "The left child is lexicographically smaller than the right child.",
        ],
        correctness:
            "The standard factorization theorem states that a Lyndon word of length at least two has a unique split into Lyndon words u and v with u smaller than v, and that v is the longest proper Lyndon suffix. The scan picks exactly that suffix, so each recursive call receives Lyndon words and the leaves are single characters. Induction on the length shows the tree covers the word without overlap, and the parent of every node is the segment that produced it.",
        complexityRationale:
            "There are 2n-1 nodes in the binary tree. At each internal node the scan compares suffixes, and each comparison costs O(n), giving O(n^2) per level and O(n^3) overall in the worst case. Storing the nodes, parent pointers, and edges costs O(n), and the explicit stack adds O(n).",
        uses: [
            "Enumerating maximal repetitions (runs) in a string",
            "Building suffix arrays and Lyndon-array structures",
            "Combinatorics on words and free group normal forms",
        ],
        references: [
            "Lyndon, On Burnside's problem, Transactions of the AMS 1954",
            "Bannai et al., The number of runs in a string: improved bounds via the Lyndon tree, Theoretical Computer Science 2015",
            "Duval, Factorizing words over an ordered alphabet, Journal of Algorithms 1983",
        ],
        workedExample:
            "For \"ababb\", the longest proper Lyndon suffix is \"abb\", so the root splits into \"ab\" and \"abb\". \"ab\" splits into \"a\" and \"b\", while \"abb\" splits into \"ab\" and \"b\", and that \"ab\" splits again into \"a\" and \"b\". The tree has five leaves and four internal nodes.",
    },
};

export default module;
