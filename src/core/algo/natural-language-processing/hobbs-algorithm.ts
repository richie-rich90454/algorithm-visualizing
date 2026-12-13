/**
 * hobbs-algorithm.ts - Hobbs Pronoun Resolution
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Hobbs's algorithm resolves a pronoun by walking up the parse tree. From the
 * pronoun it climbs to the nearest noun phrase, searches that subtree left to
 * right and breadth first for a matching noun phrase, and if none agrees it
 * climbs to the next ancestor. At a sentence node it searches the subtrees of
 * the siblings to the left of the branch that contains the pronoun. The first
 * candidate whose gender and number agree is the antecedent.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) for n tree nodes in the worst case, O(n) typical
 *   Space: O(n) for the index, parent links, and frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Tree nodes are laid out by depth; the pronoun is PINK (pivot).
 *   - The ancestor being searched is BLUE (active).
 *   - A candidate under test is YELLOW (comparing); the antecedent turns GREEN.
 *   - meta carries the ancestor, the candidate list, and the chosen antecedent.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Gender = "m" | "f" | "n";
type Num = "sg" | "pl" | "n";

interface Node {
    label: string;
    text?: string;
    gender?: Gender;
    number?: Num;
    children?: Node[];
}

interface Task {
    tree: Node;
    pronoun: string;
    gender: Gender;
    number: Num;
}

const DEFAULT_TASK: Task = {
    tree: {
        label: "S",
        children: [
            { label: "NP", text: "the boy", gender: "m", number: "sg" },
            {
                label: "VP",
                children: [
                    { label: "V", text: "saw" },
                    {
                        label: "NP",
                        children: [
                            { label: "NP", text: "the girl", gender: "f", number: "sg" },
                            {
                                label: "PP",
                                children: [
                                    { label: "P", text: "with" },
                                    { label: "NP", text: "him", gender: "m", number: "sg" },
                                ],
                            },
                        ],
                    },
                ],
            },
        ],
    },
    pronoun: "him",
    gender: "m",
    number: "sg",
};

interface Entry {
    node: Node;
    parent: number;
    children: number[];
    depth: number;
    index: number;
}

/** Flatten the tree in pre-order and record parents, children, and depths. */
function flatten(root: Node): Entry[] {
    const entries: Entry[] = [];
    const visit = (node: Node, parent: number, depth: number): number => {
        const index = entries.length;
        const entry: Entry = { node, parent, children: [], depth, index };
        entries.push(entry);
        for (const child of node.children ?? []) {
            const childIndex = visit(child, index, depth + 1);
            entry.children.push(childIndex);
        }
        return index;
    };
    visit(root, -1, 0);
    return entries;
}

function sanitize(value: unknown, depth = 0): Node | null {
    if (!value || typeof value !== "object" || depth > 12) return null;
    const raw = value as Partial<Node>;
    const label = typeof raw.label === "string" && raw.label.length > 0 ? raw.label.slice(0, 8) : "X";
    const gender = raw.gender === "m" || raw.gender === "f" ? raw.gender : "n";
    const number = raw.number === "sg" || raw.number === "pl" ? raw.number : "n";
    const children = Array.isArray(raw.children)
        ? raw.children
              .map((child) => sanitize(child, depth + 1))
              .filter((child): child is Node => child !== null)
              .slice(0, 8)
        : [];
    return {
        label,
        ...(typeof raw.text === "string" ? { text: raw.text.slice(0, 40) } : {}),
        gender,
        number,
        ...(children.length > 0 ? { children } : {}),
    };
}

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const tree = sanitize(task.tree) ?? DEFAULT_TASK.tree;
    const pronoun = typeof task.pronoun === "string" && task.pronoun.length > 0 ? task.pronoun : DEFAULT_TASK.pronoun;
    const gender: Gender = task.gender === "m" || task.gender === "f" || task.gender === "n" ? task.gender : DEFAULT_TASK.gender;
    const number: Num =
        task.number === "sg" || task.number === "pl" || task.number === "n" ? task.number : DEFAULT_TASK.number;
    return { tree, pronoun, gender, number };
}

function agrees(node: Node, gender: Gender, number: Num): boolean {
    const g = node.gender ?? "n";
    const n = node.number ?? "n";
    const genderOk = g === "n" || gender === "n" || g === gender;
    const numberOk = n === "n" || number === "n" || n === number;
    return genderOk && numberOk;
}

function display(entry: Entry): string {
    return entry.node.text ?? entry.node.label;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = normalize(input);
    const entries = flatten(task.tree);
    const positions: Array<{ x: number; y: number }> = entries.map(() => ({ x: 0, y: 0 }));
    let nextLeaf = 0;
    const place = (index: number): number => {
        const entry = entries[index] as Entry;
        let x: number;
        if (entry.children.length === 0) {
            x = 40 + nextLeaf * 70;
            nextLeaf += 1;
        } else {
            const xs = entry.children.map(place);
            x = xs.reduce((sum, value) => sum + value, 0) / xs.length;
        }
        positions[index] = { x, y: 40 + entry.depth * 70 };
        return x;
    };
    place(0);

    const isPronoun = (entry: Entry): boolean =>
        entry.node.text !== undefined && entry.node.text.toLowerCase() === task.pronoun.toLowerCase();
    const pronounIndex = entries.findIndex(isPronoun);

    const path = new Set<number>();
    for (let index = pronounIndex; index >= 0; index = (entries[index] as Entry).parent) path.add(index);

    let ancestor = -1;
    let candidates: number[] = [];
    let current = -1;
    let antecedent = -1;
    let searched = 0;
    let stepNumber = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = entries.map((entry, index) => {
            let state: EntityState = "idle";
            if (index === pronounIndex) state = "pivot";
            else if (index === antecedent) state = "sorted";
            else if (index === current) state = "comparing";
            else if (index === ancestor) state = "active";
            else if (path.has(index)) state = "visited";
            return {
                id: `node-${index}`,
                type: "node" as const,
                label: entry.node.text ?? entry.node.label,
                value: index,
                state,
                x: positions[index]?.x ?? 0,
                y: positions[index]?.y ?? 0,
                width: 0,
                height: 0,
                metadata: {
                    index,
                    label: entry.node.label,
                    depth: entry.depth,
                    parent: entry.parent,
                    gender: entry.node.gender ?? "n",
                    number: entry.node.number ?? "n",
                },
            };
        });
        const edges: VisualEdge[] = entries
            .filter((entry) => entry.parent >= 0)
            .map((entry) => ({
                id: `edge-${entry.parent}-${entry.index}`,
                sourceId: `node-${entry.parent}`,
                targetId: `node-${entry.index}`,
                label: "",
                state: "idle" as EntityState,
                directed: true,
            }));
        return {
            stepNumber: stepNumber++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: {
                pronoun: task.pronoun,
                pronounIndex,
                ancestor,
                ancestorLabel: ancestor >= 0 ? display(entries[ancestor] as Entry) : "",
                candidates: candidates.map((index) => display(entries[index] as Entry)),
                current,
                currentLabel: current >= 0 ? display(entries[current] as Entry) : "",
                antecedent: antecedent >= 0 ? display(entries[antecedent] as Entry) : null,
                antecedentIndex: antecedent,
                searched,
                ...extra,
            },
        };
    };

    yield frame(`Read a ${entries.length}-node parse tree and resolve "${task.pronoun}" (${task.gender}, ${task.number}).`, 0, {
        nodes: entries.length,
    });

    if (pronounIndex < 0) {
        yield frame(`No node spells "${task.pronoun}", so there is nothing to resolve.`, 8, { found: false });
        return;
    }

    // Climb from the pronoun, considering every NP or S ancestor in turn.
    let childOnPath = pronounIndex;
    let index = (entries[pronounIndex] as Entry).parent;
    while (index >= 0 && antecedent < 0) {
        const entry = entries[index] as Entry;
        const isCandidateAncestor = entry.node.label === "NP" || entry.node.label === "S";
        if (isCandidateAncestor) {
            ancestor = index;
            searched += 1;
            yield frame(`Climb to ancestor ${display(entry)} at depth ${entry.depth}.`, 1, { ancestor: index });
            yield frame(
                entry.node.label === "NP"
                    ? `Search the NP subtree left to right, breadth first.`
                    : `At a sentence node, search the left siblings of the branch holding the pronoun.`,
                entry.node.label === "NP" ? 2 : 6,
                { ancestor: index },
            );

            const collected: number[] = [];
            const bfs = (root: number): void => {
                const queue: number[] = [root];
                while (queue.length > 0) {
                    const at = queue.shift() as number;
                    const candidate = entries[at] as Entry;
                    if (candidate.node.label === "NP") collected.push(at);
                    queue.push(...candidate.children);
                }
            };
            for (const child of entry.children) {
                if (child === childOnPath) break;
                bfs(child);
            }
            candidates = collected;

            for (const candidate of candidates) {
                current = candidate;
                const node = (entries[candidate] as Entry).node;
                yield frame(
                    `Test ${display(entries[candidate] as Entry)} (${node.gender ?? "n"}, ${node.number ?? "n"}) against "${task.pronoun}" (${task.gender}, ${task.number}).`,
                    3,
                    { candidate },
                );
                if (agrees(node, task.gender, task.number)) {
                    antecedent = candidate;
                    yield frame(`Agreement holds: ${display(entries[candidate] as Entry)} is the antecedent.`, 4, {
                        candidate,
                    });
                    break;
                }
            }
            current = -1;
            if (antecedent < 0) {
                yield frame(`No candidate agrees under ${display(entry)}; keep climbing.`, 5, { ancestor: index });
            }
        }
        childOnPath = index;
        index = entry.parent;
    }

    yield frame(
        antecedent >= 0 ? `Stop: an antecedent was found.` : `Stop: the root was passed with no agreeing noun phrase.`,
        7,
        { found: antecedent >= 0 },
    );

    if (antecedent < 0) {
        yield frame(`Done: "${task.pronoun}" has no antecedent in this tree.`, 8, { found: false });
        return;
    }

    yield frame(
        `Done: "${task.pronoun}" resolves to ${display(entries[antecedent] as Entry)} after searching ${searched} ancestor(s).`,
        8,
        { found: true },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A pronoun refers to something mentioned earlier, and earlier usually means to the left in the tree. Hobbs's algorithm encodes that: start at the pronoun, climb until a noun phrase dominates it, look left inside that phrase, and if nothing fits climb again. The gender and number agreement check filters out the obvious mismatches, and the first surviving candidate wins.",
        invariants: [
            "Every candidate lies to the left of the pronoun in the tree's left-to-right order.",
            "The ancestor sequence moves strictly upward and terminates at the root.",
            "A candidate is accepted only if its gender and number agree with the pronoun.",
            "The chosen antecedent is the first agreeing candidate in the search order.",
        ],
        correctness:
            "The search enumerates the left context of the pronoun in the order Hobbs specifies: first the material to the left inside the nearest dominating noun phrase, then the left siblings at each higher ancestor, with a sentence node searching the subtrees to the left of the branch that contains the pronoun. Because the enumeration is complete and the ancestors strictly decrease in depth, every left context is visited once and the loop terminates. Returning the first candidate that passes the agreement filter therefore returns exactly the antecedent Hobbs selects, or none when no candidate agrees.",
        complexityRationale:
            "Flattening the tree is O(n). In the worst case each ancestor search scans a disjoint prefix of the nodes, and summing the prefixes over all ancestors is O(n^2); on a balanced tree the searches are much smaller. Storing the index, the parent links, and one frame per step is O(n).",
        uses: [
            "Coreference and pronoun resolution in dialogue and summarization",
            "Teaching syntax-driven search over a parse tree",
            "A baseline antecedent finder before statistical or neural models",
        ],
        references: [
            "J. Hobbs, Pronoun Resolution, Linguistics and Philosophy, 1978",
            "J. Allen, Natural Language Understanding, Chapter 8",
            "S. Bird, E. Klein, and E. Loper, Natural Language Processing with Python, Chapter 8",
        ],
        workedExample:
            "In the default tree the pronoun him sits inside the prepositional phrase with him, which is inside the noun phrase the girl with him. Climbing finds the girl first, but she is feminine and him is masculine, so the search fails. Climbing to the sentence searches the left sibling the boy, which agrees, so the boy is the antecedent.",
    },
    id: "hobbs-algorithm",
    name: "Hobbs Pronoun Resolution",
    category: "natural-language-processing",
    complexity: { time: "O(n^2) worst case", space: "O(n)" },
    defaultInput: DEFAULT_TASK,
    visualType: "tree",
    run,
    pseudocode: [
        "read the parse tree and the pronoun to resolve",
        "climb from the pronoun to the nearest NP or S ancestor",
        "if it is an NP, search its subtree left to right, breadth first",
        "for each NP candidate before the pronoun, test gender and number agreement",
        "if a candidate agrees, return it as the antecedent",
        "otherwise climb to the next NP or S ancestor",
        "at an S, search the left siblings of the branch holding the pronoun",
        "repeat until an antecedent is found or the root is passed",
        "done: report the antecedent or none",
    ],
};

export default module;
