/**
 * bremer-support.ts - Bremer Support (Decay Index)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Bremer support measures how many extra steps a clade costs when it is forced
 * out of the tree. All unrooted binary trees on the taxa are enumerated, each
 * is scored with the Fitch parsimony algorithm, and two minima are tracked:
 * the best score overall and the best score among trees that do not contain
 * the clade. Their difference is the support: a clade with support one survives
 * one extra step, a clade with support zero is not uniquely favored.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T * n * k) - T trees, each scored over n nodes and k characters
 *   Space: O(n + k) per tree plus the current tree list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The newly inserted taxon is YELLOW (comparing).
 *   - Edges of the current tree are BLUE (active).
 *   - Taxa of the target clade are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every enumerated tree is binary and has n - 3 nontrivial splits.
 *   - The split set identifies the tree, so duplicates are discarded.
 *   - Support is nonnegative because the constrained minimum is a minimum
 *     over a subset of the trees.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface BremerInput {
    taxa?: string[];
    states?: Record<string, number[]>;
    clade?: string[];
}

const DEFAULT_TAXA = ["A", "B", "C", "D", "E"];
const DEFAULT_STATES: Record<string, number[]> = {
    A: [0, 1, 0, 1],
    B: [0, 1, 0, 1],
    C: [1, 0, 1, 0],
    D: [1, 0, 1, 0],
    E: [1, 1, 0, 0],
};
const DEFAULT_CLADE = ["A", "B"];

type Adj = Map<string, Set<string>>;

const cloneAdj = (adj: Adj): Adj =>
    new Map([...adj].map(([node, neighbors]) => [node, new Set(neighbors)]));

const addEdge = (adj: Adj, u: string, v: string): void => {
    if (!adj.has(u)) adj.set(u, new Set());
    if (!adj.has(v)) adj.set(v, new Set());
    adj.get(u)?.add(v);
    adj.get(v)?.add(u);
};

const removeEdge = (adj: Adj, u: string, v: string): void => {
    adj.get(u)?.delete(v);
    adj.get(v)?.delete(u);
};

/** Every nontrivial bipartition of the leaves, canonicalized and sorted. */
function splitsOf(adj: Adj, leaves: Set<string>): string[] {
    const splits = new Set<string>();
    for (const [u, neighbors] of adj) {
        for (const v of neighbors) {
            if (u > v) continue;
            const side = new Set<string>();
            const stack = [u];
            const seen = new Set<string>([v]);
            while (stack.length > 0) {
                const node = stack.pop() as string;
                if (seen.has(node)) continue;
                seen.add(node);
                if (leaves.has(node)) side.add(node);
                for (const next of adj.get(node) ?? []) stack.push(next);
            }
            const a = [...side].sort();
            const b = [...leaves].filter((leaf) => !side.has(leaf)).sort();
            if (a.length < 2 || b.length < 2) continue;
            const key = a.join(",") <= b.join(",") ? a.join(",") : b.join(",");
            splits.add(key);
        }
    }
    return [...splits].sort();
}

/** Fitch parsimony score of one tree over all characters. */
function fitchScore(
    adj: Adj,
    taxa: string[],
    states: Record<string, number[]>,
    count: number,
): number {
    const root = taxa[0] as string;
    const parent = new Map<string, string | null>([[root, null]]);
    const order: string[] = [];
    const queue = [root];
    for (let head = 0; head < queue.length; head += 1) {
        const u = queue[head] as string;
        order.push(u);
        for (const v of adj.get(u) ?? []) {
            if (!parent.has(v)) {
                parent.set(v, u);
                queue.push(v);
            }
        }
    }
    let total = 0;
    for (let k = 0; k < count; k += 1) {
        const sets = new Map<string, Set<number>>();
        for (const u of [...order].reverse()) {
            const kids = [...(adj.get(u) ?? [])].filter((v) => parent.get(v) === u);
            if (kids.length === 0) {
                const value = states[u]?.[k] ?? 0;
                sets.set(u, new Set([value]));
                continue;
            }
            let current: Set<number> | null = null;
            let cost = 0;
            for (const child of kids) {
                const childSet = sets.get(child) ?? new Set<number>();
                if (current === null) {
                    current = new Set(childSet);
                    continue;
                }
                const inter: Set<number> = new Set([...current].filter((x) => childSet.has(x)));
                if (inter.size > 0) {
                    current = inter;
                } else {
                    current = new Set([...current, ...childSet]);
                    cost += 1;
                }
            }
            sets.set(u, current ?? new Set());
            total += cost;
        }
    }
    return total;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BremerInput | null) ?? {};
    // shortcut: taxa capped at 7 because all-tree enumeration is super-exponential; raise the cap if needed.
    const taxa =
        Array.isArray(task.taxa) && task.taxa.length >= 3
            ? task.taxa.filter((t): t is string => typeof t === "string").slice(0, 7)
            : DEFAULT_TAXA;
    const states = task.states ?? DEFAULT_STATES;
    const clade = Array.isArray(task.clade) && task.clade.length > 0 ? task.clade : DEFAULT_CLADE;
    const cladeKey = [...clade].sort().join(",");
    const leafSet = new Set(taxa);
    const characters = Math.max(0, ...taxa.map((t) => states[t]?.length ?? 0));

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        adj: Adj,
        meta: Record<string, MetaValue> = {},
        active: string | null = null,
    ): VisualFrame => {
        const root = taxa[0] as string;
        const ids: string[] = [];
        const parentMap = new Map<string, string | null>([[root, null]]);
        const queue = [root];
        for (let head = 0; head < queue.length; head += 1) {
            const u = queue[head] as string;
            ids.push(u);
            for (const v of adj.get(u) ?? []) {
                if (!parentMap.has(v)) {
                    parentMap.set(v, u);
                    queue.push(v);
                }
            }
        }
        const nodes = makeTreeNodes(parentMap, ids);
        const edges = makeTreeEdges(parentMap, ids);
        const entities = nodes.map((node) => {
            const id = node.label;
            let state: EntityState = "idle";
            if (clade.includes(id)) state = "sorted";
            if (id === active) state = "comparing";
            return {
                ...node,
                state,
                metadata: { ...node.metadata, inClade: clade.includes(id) },
            };
        });
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta: { taxa: taxa.length, characters, ...meta },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Read ${taxa.length} taxa, ${characters} character(s), target clade {${clade.join(",")}}.`,
        0,
        new Map(),
        {
            clade: cladeKey,
        },
    );

    let adj: Adj = new Map();
    const [a, b, c] = taxa;
    const base = "I0";
    addEdge(adj, a as string, base);
    addEdge(adj, b as string, base);
    addEdge(adj, c as string, base);
    yield emit(`Start from the unique tree on ${a}, ${b}, ${c}.`, 1, adj, { trees: 1 });

    let trees: Adj[] = [adj];
    let edgeSerial = 0;
    for (let index = 3; index < taxa.length; index += 1) {
        const leaf = taxa[index] as string;
        const next: Adj[] = [];
        const nextSeen = new Set<string>();
        for (const tree of trees) {
            const pairs: Array<[string, string]> = [];
            for (const [u, neighbors] of tree) {
                for (const v of neighbors) {
                    if (u < v) pairs.push([u, v]);
                }
            }
            for (const [u, v] of pairs) {
                edgeSerial += 1;
                const middle = `W${edgeSerial}`;
                const candidate = cloneAdj(tree);
                removeEdge(candidate, u, v);
                addEdge(candidate, u, middle);
                addEdge(candidate, v, middle);
                yield emit(
                    `Subdivide edge ${u}-${v} to make room for ${leaf}.`,
                    2,
                    candidate,
                    {
                        edge: `${u}-${v}`,
                    },
                    leaf,
                );

                addEdge(candidate, middle, leaf);
                const key = splitsOf(candidate, leafSet).join("|");
                const fresh = !nextSeen.has(key);
                yield emit(
                    `Attach ${leaf} to the new node ${middle}.`,
                    3,
                    candidate,
                    {
                        edge: `${u}-${v}`,
                        leaf,
                    },
                    leaf,
                );
                if (fresh) {
                    nextSeen.add(key);
                    next.push(candidate);
                    yield emit(
                        `The split set is new, so keep this tree.`,
                        4,
                        candidate,
                        {
                            kept: true,
                            trees: next.length,
                        },
                        leaf,
                    );
                } else {
                    yield emit(
                        `The split set already exists, so discard this tree.`,
                        4,
                        candidate,
                        {
                            kept: false,
                            trees: next.length,
                        },
                        leaf,
                    );
                }
            }
        }
        trees = next;
    }

    let best = Infinity;
    let bestWithout = Infinity;
    let bestWith = Infinity;
    for (let index = 0; index < trees.length; index += 1) {
        const tree = trees[index] as Adj;
        const score = fitchScore(tree, taxa, states, characters);
        const splits = splitsOf(tree, leafSet);
        const hasClade =
            splits.includes(cladeKey) ||
            splits.includes(
                [...leafSet]
                    .filter((l) => !clade.includes(l))
                    .sort()
                    .join(","),
            );
        yield emit(`Tree ${index + 1} (${splits.join(" | ")}) scores ${score}.`, 5, tree, {
            tree: index + 1,
            score,
            hasClade,
            splits: splits.length,
        });
        if (score < best) best = score;
        if (hasClade) {
            if (score < bestWith) bestWith = score;
        } else if (score < bestWithout) {
            bestWithout = score;
        }
        yield emit(
            `Best overall ${best === Infinity ? "-" : best}; best without the clade ${bestWithout === Infinity ? "-" : bestWithout}.`,
            6,
            tree,
            {
                tree: index + 1,
                best: Number.isFinite(best) ? best : -1,
                bestWithout: Number.isFinite(bestWithout) ? bestWithout : -1,
                bestWith: Number.isFinite(bestWith) ? bestWith : -1,
            },
        );
    }

    const support = bestWithout === Infinity ? 0 : bestWithout - best;
    yield emit(
        `Bremer support for {${clade.join(",")}} is ${bestWithout} - ${best} = ${support}.`,
        7,
        new Map(),
        {
            best,
            bestWithout: Number.isFinite(bestWithout) ? bestWithout : -1,
            bestWith: Number.isFinite(bestWith) ? bestWith : -1,
            support,
            clade: cladeKey,
        },
    );
}

const module: AlgorithmModule = {
    id: "bremer-support",
    name: "Bremer Support",
    category: "tree",
    complexity: { time: "O(T * n * k)", space: "O(n + k)" },
    defaultInput: { taxa: DEFAULT_TAXA, states: DEFAULT_STATES, clade: DEFAULT_CLADE },
    visualType: "tree",
    run,
    pseudocode: [
        "read the taxa, characters, and target clade",
        "start from the unique tree on the first three taxa",
        "for each remaining taxon, subdivide each edge in turn",
        "attach the taxon to the new internal node",
        "keep the tree only if its split set is new",
        "score every tree with the Fitch algorithm",
        "track the best score overall and the best score without the clade",
        "Bremer support = best without clade - best overall",
    ],
    education: {
        intuition:
            "A clade's support is how much worse the data fit once that clade is forbidden. Enumerate every possible tree, score each by parsimony, and compare the best tree that has the clade with the best tree that lacks it. One extra step means the clade is worth one step of evidence; zero means some tree without the clade fits equally well. The decay index is a direct, interpretable measure of how strongly the characters pull the clade together.",
        invariants: [
            "The enumerated set contains every unrooted binary tree exactly once.",
            "Each tree has exactly n - 3 nontrivial splits.",
            "The constrained minimum is at least the unconstrained minimum.",
        ],
        correctness:
            "Inserting each new leaf on every edge of every tree, then deduplicating by split set, generates all unrooted binary trees: any tree on i+1 leaves arises by deleting a leaf and suppressing its degree-2 neighbor, which is the inverse of one insertion. The Fitch algorithm computes the exact parsimony score because it keeps all optimal state sets at each node and adds one step precisely when the children's optimal sets are disjoint. Taking minima over the full set and over the clade-free subset and subtracting therefore gives the exact number of extra steps caused by forbidding the clade.",
        complexityRationale:
            "There are T unrooted binary trees, and each is scored by a post-order pass over n nodes for each of k characters, giving O(T * n * k) time. A single tree needs O(n) storage for adjacency and O(k) for the per-character state sets, while the frontier of trees holds the current level's list.",
        uses: [
            "Reporting branch support in parsimony analyses",
            "Comparing clade strength across data sets",
            "Teaching the link between tree search and support values",
        ],
        references: [
            "K. Bremer, The limits of amino acid sequence data in angiosperm phylogenetic reconstruction, Evolution 42 (1988), 795-803",
            "P. A. Goloboff and J. S. Farris, Decay index, in Parsimony, Phylogeny, and Genomics, Oxford University Press, 2005",
            "J. Felsenstein, Inferring Phylogenies, Sinauer, 2004",
        ],
        workedExample:
            "On five taxa there are 15 unrooted binary trees. Suppose the best parsimony score is 4 and the best tree that lacks clade {A,B} scores 5. Then the Bremer support of {A,B} is 5 - 4 = 1: forcing the clade out costs exactly one additional step.",
    },
};

export default module;
