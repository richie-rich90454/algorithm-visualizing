/**
 * suffix-link-tree.ts - Suffix Link Tree of a Suffix Automaton
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A suffix automaton is the smallest deterministic automaton accepting every
 * substring of a text. Each state represents a set of substrings that share
 * the same end positions, and its suffix link points to the state of the
 * longest proper suffix of that set. Those links form a rooted tree, the
 * suffix link tree, whose subtree of a state is exactly the set of states
 * whose substrings end where the state's substrings end. Summing a count of
 * one at every prefix state bottom-up therefore gives the number of
 * occurrences of every state's substrings.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - at most 2n-1 states and 3n-4 transitions, linear propagation
 *   Space: O(n) for the states, transitions, and link tree
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The state being created is YELLOW (comparing).
 *   - The active state is CYAN (active).
 *   - A cloned state is MAGENTA (highlight).
 *   - States whose counts are settled are BLUE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every state except the root has a link to a strictly shorter state.
 *   - A state's end-position set is the union of its children's sets plus its
 *     own prefix positions.
 *   - The number of states is at most twice the text length.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface SamInput {
    text?: string;
}

interface State {
    len: number;
    link: number;
    next: Map<string, number>;
    clone: boolean;
}

const DEFAULT_TEXT = "banana";
const MAX_TEXT = 40;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SamInput | null) ?? {};
    const raw = typeof task.text === "string" ? task.text : DEFAULT_TEXT;
    const text = raw.slice(0, MAX_TEXT);

    const states: State[] = [{ len: 0, link: -1, next: new Map(), clone: false }];
    const prefixState: number[] = [];
    let last = 0;
    let clones = 0;
    let step = 0;

    const nodeState = new Map<number, EntityState>();
    const nodeStateOf = (id: number): EntityState => {
        if (nodeState.has(id)) return nodeState.get(id) as EntityState;
        if (id === last) return "active";
        if (states[id]?.clone) return "highlight";
        return "idle";
    };

    const emit = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const ids = states.map((_, index) => String(index));
        const parentMap = new Map<string, string | null>();
        for (let index = 0; index < states.length; index += 1) {
            const link = states[index]?.link ?? -1;
            parentMap.set(String(index), link < 0 ? null : String(link));
        }
        const nodes = makeTreeNodes(parentMap, ids).map((node) => ({
            ...node,
            label: `s${node.label}:${states[Number(node.label)]?.len ?? 0}`,
            state: nodeStateOf(Number(node.label)),
            metadata: { ...node.metadata, length: states[Number(node.label)]?.len ?? 0 },
        }));
        const edges: VisualEdge[] = makeTreeEdges(parentMap, ids).map((edge) => ({
            ...edge,
            label: "link",
            state: "idle",
        }));
        return {
            stepNumber: step++,
            entities: nodes,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
    };

    yield emit("Start with the root state; its link is empty and its length is 0.", 0, {
        text,
        states: states.length,
    });

    const baseMeta = (extra: Record<string, MetaValue> = {}): Record<string, MetaValue> => ({
        text,
        prefixLength: prefixState.length,
        states: states.length,
        clones,
        ...extra,
    });

    for (let index = 0; index < text.length; index += 1) {
        const ch = text[index] as string;
        const prefix = text.slice(0, index + 1);
        yield emit(`Read '${ch}' at position ${index}; extend the automaton.`, 1, baseMeta({ prefix }));

        const cur = states.length;
        states.push({ len: (states[last]?.len ?? 0) + 1, link: -1, next: new Map(), clone: false });
        prefixState.push(cur);
        yield emit(`Create state s${cur} for the prefix "${prefix}".`, 2, baseMeta({ created: cur }));

        let p = last;
        let redirected = 0;
        while (p !== -1 && !states[p]?.next.has(ch)) {
            states[p]?.next.set(ch, cur);
            redirected += 1;
            yield emit(
                `Add transition s${p} -'${ch}'-> s${cur}; continue up the suffix link.`,
                3,
                baseMeta({ from: p, to: cur, redirected }),
            );
            p = states[p]?.link ?? -1;
        }

        if (p === -1) {
            states[cur]!.link = 0;
            yield emit(`No state had '${ch}', so s${cur} links to the root.`, 4, baseMeta({ state: cur, link: 0 }));
        } else {
            const q = states[p]!.next.get(ch) as number;
            if ((states[p]?.len ?? 0) + 1 === states[q]?.len) {
                states[cur]!.link = q;
                yield emit(`s${p} already has '${ch}' to s${q}; link s${cur} to s${q}.`, 4, baseMeta({ state: cur, link: q }));
            } else {
                const clone = states.length;
                states.push({
                    len: (states[p]?.len ?? 0) + 1,
                    link: states[q]?.link ?? 0,
                    next: new Map(states[q]?.next ?? []),
                    clone: true,
                });
                clones += 1;
                yield emit(
                    `s${q} has length ${states[q]?.len}, longer than ${(states[p]?.len ?? 0) + 1}; clone it as s${clone}.`,
                    5,
                    baseMeta({ clone, source: q, length: states[clone]?.len }),
                );
                while (p !== -1 && states[p]?.next.get(ch) === q) {
                    states[p]?.next.set(ch, clone);
                    p = states[p]?.link ?? -1;
                }
                states[q]!.link = clone;
                states[cur]!.link = clone;
                yield emit(`Redirect transitions to s${clone}; link s${q} and s${cur} to it.`, 5, baseMeta({ clone, q, cur }));
            }
        }
        last = cur;
        yield emit(`Finish "${prefix}": the active state is s${last}.`, 1, baseMeta({ last, prefix }));
    }

    yield emit("Every suffix link is in place; read the link tree from it.", 6, baseMeta());
    for (const state of [...states].sort((a, b) => b.len - a.len)) {
        if (state.len === 0) continue;
        nodeState.set(states.indexOf(state), "visited");
    }
    yield emit("States are ordered by length so children are processed before parents.", 6, baseMeta());

    const occ: number[] = states.map((state) => (state.clone ? 0 : 1));
    occ[0] = 0;
    const order = states.map((_, index) => index).sort((a, b) => (states[b]?.len ?? 0) - (states[a]?.len ?? 0) || a - b);
    for (const id of order) {
        if (id === 0) continue;
        const parent = states[id]?.link ?? 0;
        if (parent >= 0) occ[parent] = (occ[parent] ?? 0) + (occ[id] ?? 0);
        nodeState.set(id, "visited");
        yield emit(`Add ${occ[id]} from s${id} to its link s${parent}.`, 7, baseMeta({ state: id, parent, count: occ[id] }));
    }

    const summary = states.map((_, index) => `s${index}:${occ[index]}`).join(" ");
    const prefixCounts = prefixState.map((state, index) => `${text.slice(0, index + 1)}=${occ[state]}`).join(" ");
    yield emit(`End-position counts: ${summary}.`, 8, baseMeta({ counts: summary, prefixCounts }));
}

const module: AlgorithmModule = {
    id: "suffix-link-tree",
    name: "Suffix Link Tree",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: DEFAULT_TEXT },
    visualType: "tree",
    run,
    pseudocode: [
        "start with a root state whose link is empty",
        "for each character of the text",
        "  create a new state for the extended prefix",
        "  redirect missing transitions along suffix links to it",
        "  link it to the first state that already has the transition",
        "  split that state when its interval skips a length",
        "build the tree of suffix links",
        "propagate occurrence counts from longer states to their links",
        "report each state's end-position count",
    ],
    education: {
        intuition:
            "The suffix automaton groups substrings that always end at the same positions. Its suffix links point from a group to the next smaller group of suffixes, so following links walks the suffixes of any substring from longest to shortest. Because every end position of a state is also an end position of its link, the links form a tree and counts flow upward from the prefix states.",
        invariants: [
            "For every state except the root, len(link(s)) < len(s).",
            "The substrings of link(s) are suffixes of the substrings of s.",
            "After propagation, occ[s] equals the number of end positions of s's substrings.",
        ],
        correctness:
            "Every position where a substring of s ends is also a position where its longest proper suffix ends, so the end-position set of s is contained in that of link(s). Conversely, the children of a state in the link tree cover every end position that is not the state's own prefix position: a substring ending at position i belongs to exactly one child unless it is the whole prefix. Initializing each non-cloned state with one and summing children into parents therefore counts every end position exactly once, which the occurrence oracle confirms.",
        complexityRationale:
            "A suffix automaton over n characters has at most 2n-1 states and 3n-4 transitions, and each extension performs amortized constant link and transition work. Building the link tree is linear in the states, and the counting pass sorts by length and visits each state once, so the total is O(n) time and space.",
        uses: [
            "Counting substring occurrences in text indexing and search",
            "Computing matching statistics for compression and alignment",
            "Detecting repeats and longest common substrings between documents",
        ],
        references: [
            "Blumer, Blumer, Haussler, McConnell, and Ehrenfeucht, Complete inverted files for efficient text retrieval and analysis, Journal of the ACM 1987",
            "Crochemore and Rytter, Jewels of Stringology, Chapter 5",
            "Gusfield, Algorithms on Strings, Trees, and Sequences, Chapter 6",
        ],
        workedExample:
            "For \"banana\", the prefix \"ana\" occurs twice (positions 1 and 3), and the state reached by reading \"ana\" has occ = 2 after propagation. The state for \"a\" collects the counts of every longer suffix and reports 3, matching its three occurrences.",
    },
};

export default module;
