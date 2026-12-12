/**
 * hierarchical-softmax.ts - Hierarchical Softmax over a Huffman Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Hierarchical softmax replaces a flat softmax over a vocabulary with a walk
 * down a binary Huffman tree. Frequent words get short codes and rare words
 * get long ones, and each internal node owns a small vector. The probability
 * of a target word is the product, over the edges on its root-to-leaf path, of
 * the sigmoid of the context vector dotted with the node vector, taking the
 * left branch for bit 0 and one minus the sigmoid for bit 1. Because the tree
 * has one fewer internal node than leaves, scoring a word costs only O(depth)
 * dot products instead of one per vocabulary entry.
 *
 * Every random vector comes from a seeded generator, so a given seed always
 * produces the same frames.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V log V) to build the tree plus O(depth * d) to score one word
 *   Space: O(V) for the tree and node vectors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Leaves are words; internal nodes are the learned decision points.
 *   - The target's root-to-leaf path is highlighted as it is scored.
 *   - meta records the probability, the code, and each dot product.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface HsInput {
    frequencies?: number[];
    words?: string[];
    target?: number;
    context?: number[];
    seed?: number;
}

interface HsNode {
    id: number;
    freq: number;
    word: number;
    left: number | null;
    right: number | null;
    parent: number | null;
    bit: number;
    depth: number;
}

/** Small, fast, seedable 32-bit generator. */
function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Dot product. */
function dot(a: number[], b: number[]): number {
    let sum = 0;
    for (let i = 0; i < a.length; i += 1) {
        sum += (a[i] ?? 0) * (b[i] ?? 0);
    }
    return sum;
}

/** Sigmoid. */
function sigmoid(z: number): number {
    return 1 / (1 + Math.exp(-z));
}

/** Drawable tree entities for the nodes created so far. */
function makeTree(
    nodes: HsNode[],
    words: string[],
    pathNodes: Set<number>,
    activeNode: number,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = nodes.map((node) => {
        let state: EntityState = "visited";
        if (node.id === activeNode) {
            state = "active";
        } else if (pathNodes.has(node.id)) {
            state = "path";
        } else if (node.word >= 0) {
            state = "idle";
        }
        return {
            id: `node-${node.id}`,
            type: "node" as const,
            label: node.word >= 0 ? (words[node.word] ?? `w${node.word}`) : `f=${node.freq}`,
            value: node.freq,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { depth: node.depth, freq: node.freq, word: node.word, bit: node.bit },
        };
    });
    const edges: VisualEdge[] = [];
    for (const node of nodes) {
        if (node.parent !== null) {
            edges.push({
                id: `edge-${node.parent}-${node.id}`,
                sourceId: `node-${node.parent}`,
                targetId: `node-${node.id}`,
                label: String(node.bit),
                state: pathNodes.has(node.id) && pathNodes.has(node.parent) ? "path" : "idle",
                directed: true,
            });
        }
    }
    return { entities, edges };
}

/** The hierarchical softmax generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HsInput | null) ?? {};
    const frequencies = Array.isArray(task.frequencies) && task.frequencies.length > 1
        ? task.frequencies.map((value) => Math.max(1e-6, Number(value) || 1e-6))
        : [5, 3, 2, 2, 1];
    const words = Array.isArray(task.words) && task.words.length === frequencies.length
        ? task.words
        : frequencies.map((_value, index) => `w${index}`);
    const target = Math.min(frequencies.length - 1, Math.max(0, Math.floor(task.target ?? 0)));
    const seed = typeof task.seed === "number" ? task.seed : 7;

    const rng = mulberry32(seed);
    const dim = 2;
    const context = Array.isArray(task.context) && task.context.length === dim
        ? task.context.slice()
        : Array.from({ length: dim }, () => rng() * 2 - 1);

    const nodes: HsNode[] = frequencies.map((freq, word) => ({
        id: word,
        freq,
        word,
        left: null,
        right: null,
        parent: null,
        bit: -1,
        depth: 0,
    }));
    const vectors: number[][] = frequencies.map(() => Array.from({ length: dim }, () => rng() * 2 - 1));
    const active: number[] = nodes.map((node) => node.id);

    const pathNodes = new Set<number>();
    let step = 0;

    const emit = (
        line: number,
        description: string,
        activeNode: number,
        extra: Record<string, number | string | boolean | number[] | string[]>,
    ): VisualFrame => {
        const view = makeTree(nodes, words, pathNodes, activeNode);
        const frame: VisualFrame = {
            stepNumber: step,
            entities: view.entities,
            edges: view.edges,
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: { nodes: nodes.length, leaves: frequencies.length, target, seed, ...extra },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `Created ${frequencies.length} word leaves weighted by frequency.`, -1, {});

    while (active.length > 1) {
        active.sort((a, b) => {
            const fa = nodes[a]?.freq ?? 0;
            const fb = nodes[b]?.freq ?? 0;
            return fa !== fb ? fa - fb : a - b;
        });
        const first = active[0] ?? 0;
        const second = active[1] ?? 0;
        yield emit(
            1,
            `Two smallest nodes are ${nodes[first]?.freq} and ${nodes[second]?.freq}; ${active.length} nodes remain.`,
            -1,
            { first, second },
        );

        const parent = nodes.length;
        nodes.push({
            id: parent,
            freq: (nodes[first]?.freq ?? 0) + (nodes[second]?.freq ?? 0),
            word: -1,
            left: first,
            right: second,
            parent: null,
            bit: -1,
            depth: 0,
        });
        vectors.push(Array.from({ length: dim }, () => rng() * 2 - 1));
        nodes[first]!.parent = parent;
        nodes[first]!.bit = 0;
        nodes[second]!.parent = parent;
        nodes[second]!.bit = 1;
        active.splice(0, 2);
        active.push(parent);

        yield emit(2, `Merged them into node ${parent} with frequency ${nodes[parent]?.freq}.`, parent, { parent });
    }

    const root = active[0] ?? 0;
    const assignDepth = (id: number, depth: number): void => {
        const node = nodes[id];
        if (!node) {
            return;
        }
        node.depth = depth;
        if (node.left !== null) {
            assignDepth(node.left, depth + 1);
        }
        if (node.right !== null) {
            assignDepth(node.right, depth + 1);
        }
    };
    assignDepth(root, 0);

    const codes: string[] = frequencies.map((_value, word) => {
        let current = word;
        let code = "";
        while (nodes[current]?.parent !== null && nodes[current]?.parent !== undefined) {
            code = String(nodes[current]?.bit ?? 0) + code;
            current = nodes[current]?.parent ?? 0;
        }
        return code;
    });

    yield emit(3, `Assigned bit 0 to every left child and bit 1 to every right child.`, root, { codes });

    let current = target;
    const path: { node: number; bit: number }[] = [];
    while (nodes[current]?.parent !== null && nodes[current]?.parent !== undefined) {
        const parent = nodes[current]?.parent ?? 0;
        path.push({ node: parent, bit: nodes[current]?.bit ?? 0 });
        current = parent;
    }
    path.reverse();
    for (const link of path) {
        pathNodes.add(link.node);
    }
    pathNodes.add(target);

    yield emit(4, `Scoring target "${words[target]}" from the root with probability 1.`, root, { probability: 1, code: codes[target] ?? "" });

    let probability = 1;
    for (const link of path) {
        const nodeVector = vectors[link.node] ?? [0, 0];
        const score = dot(context, nodeVector);
        yield emit(5, `At node ${link.node}: context . vector = ${score.toFixed(4)}.`, link.node, {
            probability,
            dot: score,
            bit: link.bit,
            node: link.node,
        });
        const left = sigmoid(score);
        const factor = link.bit === 0 ? left : 1 - left;
        probability *= factor;
        yield emit(6, `Took bit ${link.bit}; factor ${factor.toFixed(4)} gives probability ${probability.toFixed(6)}.`, link.node, {
            probability,
            dot: score,
            bit: link.bit,
            factor,
            node: link.node,
        });
    }

    yield emit(7, `Finished: target "${words[target]}" has probability ${probability.toFixed(6)} and code ${codes[target] ?? ""}.`, target, {
        probability,
        logProbability: Math.log(Math.max(probability, 1e-300)),
        code: codes[target] ?? "",
        codes,
    });
}

/** The hierarchical softmax module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A flat softmax scores every word in the vocabulary, which is wasteful when the vocabulary is large. Hierarchical softmax arranges the words as leaves of a Huffman tree so that common words sit near the root. Predicting a word becomes a sequence of small binary decisions, one per edge, and the probability is the product of those decisions. Frequent words need only a few decisions, so the average cost drops.",
        invariants: [
            "The tree is full: every internal node has exactly two children, so leaves outnumber internal nodes by one.",
            "The codes form a prefix-free set, so every word has a unique root-to-leaf path.",
            "At each internal node the two branch probabilities sum to one, hence the leaf probabilities over the vocabulary sum to one.",
        ],
        correctness:
            "Each edge contributes a Bernoulli probability from the sigmoid of a dot product, and the product along a path is exactly the model's probability for that leaf. Because the two children of any node use complementary probabilities, the probabilities of all leaves telescope to one by induction on the tree, so the construction is a valid probability distribution. Huffman merging guarantees the minimum expected code length for the given frequencies.",
        complexityRationale:
            "Building the Huffman tree takes O(V log V) with a sorted structure or a heap. Scoring one word touches only the nodes on its path, whose length is at most V but is O(log V) for balanced frequencies, and each step is a dot product of cost O(d).",
        uses: [
            "Speeding up word2vec and other large-vocabulary language models",
            "Class hierarchies where a label is chosen by successive binary decisions",
            "Any softmax over a huge discrete set with skewed frequencies",
        ],
        references: [
            "Morin and Bengio, Hierarchical Probabilistic Neural Network Language Model, AISTATS, 2005",
            "Mikolov et al., Distributed Representations of Words and Phrases, NeurIPS, 2013",
            "Huffman, A Method for the Construction of Minimum-Redundancy Codes, 1952",
        ],
        workedExample:
            "With frequencies 5, 3, 2, 2, 1 the Huffman tree gives the most frequent word a two-edge code. If the first dot product is 0.4 and the branch is left, the factor is sigmoid(0.4) = 0.599; a second left branch with dot -0.2 multiplies by sigmoid(-0.2) = 0.450, for a probability of 0.269.",
    },
    id: "hierarchical-softmax",
    name: "Hierarchical Softmax",
    category: "ml-ai",
    complexity: { time: "O(V log V + depth * d)", space: "O(V)" },
    defaultInput: { frequencies: [5, 3, 2, 2, 1], words: ["a", "b", "c", "d", "e"], target: 0, seed: 7 },
    visualType: "tree",
    run,
    pseudocode: [
        "create a leaf for each word, weighted by its frequency",
        "while more than one node remains",
        "merge the two nodes with the smallest frequencies into a new parent",
        "mark the left child with bit 0 and the right child with bit 1",
        "for the target word, start at the root with probability 1",
        "at each node on its path, take the dot product of the context vector and the node vector",
        "multiply the probability by sigmoid of the dot product, or by one minus it for a right branch",
        "done: report the target probability and its code",
    ],
};

export default module;
