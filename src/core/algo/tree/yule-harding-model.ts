/**
 * yule-harding-model.ts – The Yule-Harding Pure-Birth Tree Model
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Yule-Harding model grows a random phylogenetic tree one speciation at a
 * time. It starts with a root and two leaves, then repeatedly picks one of the
 * current leaves uniformly at random and replaces it by an internal node with
 * two fresh children. After n - 2 splits the tree has exactly n leaves.
 *
 * The process is the tree-shaped view of a pure-birth process: every living
 * lineage speciates at the same rate, independently of all others. Equivalently
 * it is the genealogy of a critical branching process conditioned on n tips, and
 * it is the tree you get by running the Kingman coalescent backwards.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – one split per internal node
 *   Space: O(n) – the tree itself
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The leaf chosen for the next split is YELLOW (comparing).
 *   - The two new children are BLUE (active) right after they appear.
 *   - Internal nodes and untouched leaves stay ORANGE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The result is always a full binary tree with n leaves and n - 1
 *     internal nodes.
 *   - Every labeled history (ordered sequence of splits) has the same
 *     probability, so the model is uniform on labeled histories.
 *   - Unlike the random recursive tree, growth happens only at the leaves.
 */

import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface YuleInput {
    leaves?: number;
    seed?: number;
}

/** Small, fast, deterministic 32-bit PRNG (mulberry32). */
function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

/**
 * The Yule-Harding generator.
 *
 * @param input `{ leaves, seed }` – target number of leaves and PRNG seed.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as YuleInput | null) ?? {};
    const target = clamp(Math.floor(task.leaves ?? 6), 2, 8);
    const seed = task.seed ?? 20261212;
    const random = mulberry32(seed);

    const parentMap = new Map<string, string | null>([
        ["0", null],
        ["1", "0"],
        ["2", "0"],
    ]);
    const ids = ["0", "1", "2"];
    const leaves = ["1", "2"];
    let nextId = 3;
    let step = 0;

    const snap = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const nodes = makeTreeNodes(parentMap, ids);
        const chosen = typeof extra.chosen === "string" ? extra.chosen : null;
        const fresh = [extra.first, extra.second].filter((id): id is string => typeof id === "string");
        for (const node of nodes) {
            if (chosen !== null && node.label === chosen) {
                node.state = "comparing";
            } else if (fresh.includes(node.label)) {
                node.state = "active";
            } else if (leaves.includes(node.label)) {
                node.state = "unvisited";
            } else {
                node.state = "visited";
            }
        }
        return {
            stepNumber: step++,
            entities: nodes,
            edges: makeTreeEdges(parentMap, ids),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: { leaves: leaves.length, target, seed, ...extra },
        };
    };

    yield snap("Plant the seed: a root with two leaves.", 0);

    while (leaves.length < target) {
        yield snap(`The tree has ${leaves.length} leaves; the target is ${target}.`, 1);

        const index = Math.floor(random() * leaves.length);
        const chosen = leaves[index] ?? "";
        yield snap(`Pick leaf ${chosen} uniformly at random.`, 2, { chosen, index });

        const first = String(nextId++);
        const second = String(nextId++);
        parentMap.set(first, chosen);
        parentMap.set(second, chosen);
        ids.push(first, second);
        yield snap(`Attach two new children ${first} and ${second} to ${chosen}.`, 3, {
            chosen,
            first,
            second,
        });

        leaves.splice(index, 1, first, second);
        yield snap(`Leaf count rises to ${leaves.length}: ${chosen} is now internal.`, 4, {
            chosen,
            leaves: leaves.length,
        });
    }

    yield snap(`Done – ${target} leaves and ${target - 1} internal nodes.`, 5, {
        leaves: target,
        internal: target - 1,
    });
}

/** The Yule-Harding module, registered with the engine. */
const module: AlgorithmModule = {
    id: "yule-harding-model",
    name: "Yule-Harding Model",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { leaves: 6, seed: 20261212 },
    visualType: "tree",
    run,
    pseudocode: [
        "start with a root and two leaves",
        "repeat until the tree has n leaves:",
        "  choose a leaf uniformly at random",
        "  attach two new children to the chosen leaf",
        "  the chosen leaf becomes internal; its children become leaves",
        "return the resulting labeled tree",
    ],
    education: {
        intuition:
            "Imagine every living species splitting into two at the same rate. Time does not matter for the shape: each split just picks one of the current leaves and replaces it with two. Running this until there are n leaves gives the Yule-Harding distribution, the standard null model for phylogenetic trees.",
        invariants: [
            "After every split, the number of leaves equals the number of internal nodes plus one.",
            "Every internal node has exactly two children, so the tree is always full binary.",
            "The parent of a node is created before the node, so the structure is acyclic.",
        ],
        correctness:
            "The loop maintains a valid full binary tree with the current leaf list in sync with the parent map. A split removes one leaf and adds two, so the leaf count grows by exactly one and terminates after n - 2 iterations. Because the chosen leaf is uniform, each ordered sequence of splits has probability 1 / (2 · 3 · … · (n-1)), which is exactly the Yule-Harding distribution on labeled histories.",
        complexityRationale:
            "Each split does constant work apart from appending to the leaves array and the id list, so the total is linear in the number of nodes. The tree, parent map and leaf list each hold O(n) entries, giving O(n) space.",
        uses: [
            "Null model for phylogenetic tree shape",
            "Prior in Bayesian phylogenetics",
            "Generating random histories for diversification analysis",
            "Benchmarking tree comparison and inference methods",
        ],
        references: [
            'G. U. Yule, "A mathematical theory of evolution", Philosophical Transactions of the Royal Society B, 1924',
            'E. F. Harding, "The probabilities of rooted tree-shapes generated by random bifurcation", Advances in Applied Probability, 1971',
            "J. Felsenstein, Inferring Phylogenies, Sinauer, 2004",
        ],
        workedExample:
            "For four leaves, start with root 0 and leaves 1 and 2. Suppose leaf 2 is chosen: it gets children 3 and 4, leaving leaves 1, 3, 4. If leaf 1 is chosen next, it gets children 5 and 6, leaving leaves 3, 4, 5, 6. The result has four leaves and three internal nodes (0, 2, 1).",
    },
};

export default module;
