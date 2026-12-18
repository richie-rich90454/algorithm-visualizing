/**
 * synchronizing-automaton-word.ts – Shortest Synchronizing Word
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A deterministic finite automaton is synchronizing when some word sends every
 * state to the same state, no matter where it started. Such a word is found by
 * searching the subset automaton: a node is a set of states, and reading a
 * letter maps the whole set through the transition function. Breadth-first
 * search from the full state set to any singleton gives the shortest word, and
 * the parents along the search tree spell it out. The Černý automaton on n
 * states needs (n−1)^2 letters, which is the conjectured worst case.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n · |Σ| · n) for n states and alphabet Σ
 *   Space: O(2^n) for the visited subsets and parent pointers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current subset is YELLOW (comparing).
 *   - Letter edges leaving the subset are BLUE (active).
 *   - The image subset turns ORANGE (visited); a singleton turns GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A word synchronizes iff the subset automaton reaches a singleton.
 *   - The pair automaton gives the same yes/no answer: merge every pair.
 *   - BFS order guarantees the reported word is shortest.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Meta = Record<string, number | string | boolean | Array<number | string>>;

interface AutomatonInput {
    states?: string[];
    alphabet?: string[];
    transitions?: Record<string, Record<string, string>>;
}

const DEFAULT_INPUT: AutomatonInput = {
    states: ["0", "1", "2", "3"],
    alphabet: ["a", "b"],
    transitions: {
        "0": { a: "1", b: "0" },
        "1": { a: "2", b: "1" },
        "2": { a: "3", b: "2" },
        "3": { a: "0", b: "0" },
    },
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as AutomatonInput | null) ?? {};
    const raw = task.transitions ?? DEFAULT_INPUT.transitions ?? {};
    const states = [
        ...new Set([
            ...(task.states ?? DEFAULT_INPUT.states ?? []),
            ...Object.keys(raw),
            ...Object.values(raw).flatMap((row) => Object.values(row)),
        ]),
    ].sort();
    const alphabet = [...new Set(task.alphabet ?? DEFAULT_INPUT.alphabet ?? ["a", "b"])].sort();
    const delta = (state: string, letter: string): string => raw[state]?.[letter] ?? state;

    const nodes = makeGraphNodes(states.length > 0 ? states : ["0"]);
    const baseEdges: VisualEdge[] = [];
    for (const from of states) {
        for (const letter of alphabet) {
            const to = delta(from, letter);
            baseEdges.push({
                id: `edge-${from}-${to}-${letter}`,
                sourceId: `node-${from}`,
                targetId: `node-${to}`,
                label: letter,
                state: "idle",
                directed: true,
            });
        }
    }

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Meta,
        subset: string[] = [],
        letter?: string,
        image?: string[],
    ): VisualFrame => {
        const entities = nodes.map((node) => {
            let state: EntityState = "unvisited";
            if (image?.includes(node.label)) state = "visited";
            else if (subset.includes(node.label)) state = "comparing";
            return { ...node, state };
        });
        const edges = baseEdges.map((edge) => {
            const from = edge.sourceId.replace("node-", "");
            const active = letter !== undefined && edge.label === letter && subset.includes(from);
            return { ...edge, state: active ? ("active" as EntityState) : ("idle" as EntityState) };
        });
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
    };

    const start = [...states].sort();
    const startKey = start.join(",");
    // shortcut: the subset BFS is 2^n, so cap the number of states; the default has 4.
    const MAX_STATES = 12;
    if (states.length > MAX_STATES) {
        yield snap(
            `Too many states (${states.length}) for the subset BFS; the cap is ${MAX_STATES}.`,
            0,
            { capped: true, states: states.length },
        );
        return;
    }
    const depth = new Map<string, number>([[startKey, 0]]);
    const parent = new Map<string, { previous: string; letter: string }>();
    const queue: string[] = [startKey];
    let goal: string | null = start.length === 1 ? startKey : null;

    const meta = (subset: string[], extra: Meta = {}): Meta => ({
        subset,
        size: subset.length,
        depth: depth.get(subset.join(",")) ?? 0,
        discovered: depth.size,
        ...extra,
    });

    yield snap("Start from the set of all states.", 0, meta(start), start);

    while (queue.length > 0 && goal === null) {
        const key = queue.shift() as string;
        const subset = key.length > 0 ? key.split(",") : [];
        for (const letter of alphabet) {
            yield snap(
                `Apply letter ${letter} to {${subset.join(", ")}}.`,
                1,
                meta(subset),
                subset,
                letter,
            );
            const image = [...new Set(subset.map((state) => delta(state, letter)))].sort();
            const imageKey = image.join(",");
            yield snap(
                `Image is {${image.join(", ")}} after removing duplicates.`,
                2,
                meta(subset, { image }),
                subset,
                letter,
                image,
            );
            if (!depth.has(imageKey)) {
                depth.set(imageKey, (depth.get(key) ?? 0) + 1);
                parent.set(imageKey, { previous: key, letter });
                queue.push(imageKey);
                yield snap(
                    `{${image.join(", ")}} is new: enqueue it at depth ${depth.get(imageKey)}.`,
                    3,
                    meta(subset, { image }),
                    subset,
                    letter,
                    image,
                );
            }
            if (image.length === 1) {
                goal = imageKey;
                yield snap(
                    `Singleton {${image[0]}} reached: a synchronizing word exists.`,
                    4,
                    meta(subset, { image }),
                    subset,
                    letter,
                    image,
                );
                break;
            }
        }
    }

    if (goal === null) {
        yield snap("No singleton is reachable: the automaton is not synchronizing.", 5, {
            synchronizing: false,
            word: "",
        });
        return;
    }

    const letters: string[] = [];
    let cursor = goal;
    while (parent.has(cursor)) {
        const entry = parent.get(cursor) as { previous: string; letter: string };
        letters.push(entry.letter);
        cursor = entry.previous;
    }
    letters.reverse();
    const word = letters.join("");
    yield snap(`Done: the shortest synchronizing word is "${word}" (${word.length} letters).`, 5, {
        synchronizing: true,
        word,
        length: word.length,
    });
}

const module: AlgorithmModule = {
    id: "synchronizing-automaton-word",
    name: "Synchronizing Automaton Word",
    category: "graph",
    complexity: { time: "O(2^n · |Σ| · n)", space: "O(2^n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "graph",
    run,
    pseudocode: [
        "start from the set of all states",
        "for each letter, map every state of the current set through it",
        "deduplicate the images into the next set",
        "if the set is new, record its parent and enqueue it",
        "stop when a singleton set appears",
        "done: read the shortest synchronizing word back from the parents",
    ],
    education: {
        intuition:
            "Instead of tracking one state, track the set of all states the automaton could be in after a word. Reading a letter moves the whole set. The automaton is synchronizing exactly when some word collapses that set to one state, and breadth-first search finds the shortest such word.",
        invariants: [
            "Every enqueued subset is reachable from the full set by the recorded word.",
            "BFS depth equals the length of that word.",
            "Applying a letter to a set is the union of the images of its states.",
        ],
        correctness:
            "The subset automaton has one node per nonempty subset and an edge per letter, so a path from the full set to a singleton is exactly a synchronizing word, and its length is the word length. BFS visits nodes in nondecreasing distance, so the first singleton reached gives a shortest word. The parent pointers reconstruct that word by induction on the depth.",
        complexityRationale:
            "There are at most 2^n subsets. Each is expanded once for each of |Σ| letters, and applying a letter to a subset costs O(n), giving O(2^n · |Σ| · n) time. The visited map and parent pointers use O(2^n) space.",
        uses: [
            "Testing and debugging finite-state machines",
            "Designing reset sequences for industrial controllers",
            "Studying the Černý conjecture on synchronizing words",
        ],
        references: [
            "Černý, A note on homogeneous automata (1964)",
            "Pin, On two combinatorial problems arising from automata theory (1983)",
            "Volkov, Synchronizing automata and the Černý conjecture, in Language and Automata Theory (2008)",
        ],
        workedExample:
            "For the Černý automaton on four states with a the 4-cycle and b merging 3 into 0, the word bbbbabbb has length 9 = (4−1)^2 and sends every state to 0. The subset BFS discovers it layer by layer, keeping only the first parent of each subset.",
    },
};

export default module;
