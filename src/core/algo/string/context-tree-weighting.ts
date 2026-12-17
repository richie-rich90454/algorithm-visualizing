/**
 * context-tree-weighting.ts - Context Tree Weighting (CTW).
 *
 * CTW is a universal compressor for binary sources. Every suffix of the recent
 * history up to a fixed depth is a context and becomes a node of a binary
 * tree. Each node keeps the counts of zeros and ones seen after that context
 * and assigns them a Krichevsky-Trofimov probability. A node's weighted
 * probability mixes its own prediction with the product of its children's, so
 * the root is a Bayesian mixture over all pruning depths.
 *
 * Time:  O(n * depth) to collect counts, O(2^depth) to mix them.
 * Space: O(min(n, 2^depth)) nodes.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Counts {
    n0: number;
    n1: number;
}

const DEFAULT_BITS = "010011000111";
const DEFAULT_DEPTH = 3;

/** Log KT probability of n0 zeros and n1 ones under a Beta(1/2, 1/2) prior. */
function logKt(n0: number, n1: number): number {
    let s = 0;
    for (let k = 0; k < n0; k += 1) s += Math.log(k + 0.5);
    for (let k = 0; k < n1; k += 1) s += Math.log(k + 0.5);
    for (let k = 1; k <= n0 + n1; k += 1) s -= Math.log(k);
    return s;
}

function logAdd(a: number, b: number): number {
    if (a === -Infinity) return b;
    if (b === -Infinity) return a;
    const m = Math.max(a, b);
    return m + Math.log(Math.exp(a - m) + Math.exp(b - m));
}

function buildCounts(bits: string, depth: number): Map<string, Counts> {
    const counts = new Map<string, Counts>();
    for (let i = 0; i < bits.length; i += 1) {
        for (let d = 0; d <= Math.min(depth, i); d += 1) {
            const ctx = bits.slice(i - d, i);
            const node = counts.get(ctx) ?? { n0: 0, n1: 0 };
            if (bits[i] === "0") node.n0 += 1;
            else node.n1 += 1;
            counts.set(ctx, node);
        }
    }
    return counts;
}

function weighted(
    counts: Map<string, Counts>,
    ctx: string,
    depth: number,
    maxDepth: number,
): number {
    const node = counts.get(ctx) ?? { n0: 0, n1: 0 };
    const kt = logKt(node.n0, node.n1);
    if (depth === maxDepth) return kt;
    const childSum =
        weighted(counts, `0${ctx}`, depth + 1, maxDepth) +
        weighted(counts, `1${ctx}`, depth + 1, maxDepth);
    return logAdd(Math.log(0.5) + kt, Math.log(0.5) + childSum);
}

function logProbability(bits: string, depth: number): number {
    return weighted(buildCounts(bits, depth), "", 0, depth);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { bits?: string; depth?: number } | null) ?? {};
    const bits = (typeof task.bits === "string" ? task.bits : DEFAULT_BITS)
        .replace(/[^01]/g, "")
        .slice(0, 40);
    const depth = Math.max(
        0,
        Math.min(6, Math.floor(typeof task.depth === "number" ? task.depth : DEFAULT_DEPTH)),
    );
    let step = 0;

    for (let t = 0; t <= bits.length; t += 1) {
        const prefix = bits.slice(0, t);
        const logP = logProbability(prefix, depth);
        const codeLength = -logP / Math.LN2;
        const counts = buildCounts(prefix, depth);
        const entities: VisualEntity[] = [...bits].map((b, i) => ({
            id: `bit-${i}`,
            type: "character",
            label: b,
            value: b,
            state: (i < t ? "sorted" : i === t ? "comparing" : "idle") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index: i },
        }));
        const meta = {
            depth,
            prefix,
            codeLength,
            probability: Math.exp(logP),
            contexts: [...counts.keys()].sort(),
            rootCounts: { ...(counts.get("") ?? { n0: 0, n1: 0 }) },
        };
        if (t === 0) {
            yield {
                stepNumber: step,
                entities,
                edges: [],
                description: `CTW with maximum context depth ${depth}: start with an empty history.`,
                codeLineNumber: 0,
                layout: "text",
                meta,
            };
            step += 1;
            continue;
        }
        if (t === bits.length) {
            yield {
                stepNumber: step,
                entities,
                edges: [],
                description: `After ${t} bit(s) the mixture code length is ${codeLength.toFixed(6)} bits.`,
                codeLineNumber: 4,
                layout: "text",
                meta,
            };
            step += 1;
            continue;
        }

        yield {
            stepNumber: step,
            entities,
            edges: [],
            description: `Bit ${t} '${bits[t - 1]}' extends the history to '${prefix}'; ${counts.size} context(s) have counts.`,
            codeLineNumber: 1,
            layout: "text",
            meta,
        };
        step += 1;

        yield {
            stepNumber: step,
            entities,
            edges: [],
            description: `KT term computed for every node from its zero and one counts.`,
            codeLineNumber: 2,
            layout: "text",
            meta,
        };
        step += 1;

        yield {
            stepNumber: step,
            entities,
            edges: [],
            description: `Mix half the KT term with half the children product: code length now ${codeLength.toFixed(6)} bits.`,
            codeLineNumber: 3,
            layout: "text",
            meta,
        };
        step += 1;
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Predict the next bit from the longest recent context, but do not commit to one context length. Every suffix of the history up to a fixed depth gets a small Bayesian predictor, and each internal node mixes its own prediction with the combined prediction of its two longer-context children. The root therefore behaves like a committee over all pruning depths, weighting each model by how well it explained the data so far.",
        invariants: [
            "A node's counts equal the total zeros and ones observed after its context.",
            "A leaf at maximum depth uses only its KT probability.",
            "Every internal weighted probability is a convex mixture of its KT term and its children's product.",
            "The mixture probability of a prefix is at most one, so its code length is non-negative.",
        ],
        correctness:
            "The KT estimator is the exact Bayesian predictive probability under a Beta(1/2, 1/2) prior, so each node assigns a valid probability to its observed suffix statistics. Multiplying child probabilities corresponds to believing the deeper contexts, while the half weight on the node's own term corresponds to stopping there. Summing these possibilities with their prior weights is a mixture, hence a probability. By the chain rule the ratio of successive root probabilities is the predictive probability of the next bit, and the negative log is a valid code length for the sequence.",
        complexityRationale:
            "Collecting counts touches each bit once per context length, O(n * depth). Mixing visits every node of a binary tree of height depth, at most 2^(depth+1) nodes, and each visit is constant work. The tree stores one count pair per distinct context, bounded by both the number of suffixes and the size of the full tree.",
        uses: [
            "Universal lossless compression without choosing a model order",
            "Modeling DNA and other binary sources with memory",
            "A component in PAQ-style context-mixing compressors",
            "Teaching Bayesian model averaging over context trees",
        ],
        references: [
            "Willems, Shtarkov, and Tjalkens, The Context-Tree Weighting Method, IEEE Transactions on Information Theory, 1995",
            "Krichevsky and Trofimov, The Performance of Universal Encoding, IEEE Transactions on Information Theory, 1981",
            "Cover and Thomas, Elements of Information Theory, Chapter 13",
        ],
        workedExample:
            "For bits 010 with depth 1, the root sees one zero and one one, and the context '0' sees a single one while '1' sees nothing. The KT term at each node is a Beta posterior, and the root combines half of its own term with half of the product of its two children. The negative base-2 log of that mixture is the code length reported after the third bit.",
    },
    id: "context-tree-weighting",
    name: "Context Tree Weighting",
    category: "string",
    complexity: { time: "O(n * depth)", space: "O(2^depth)" },
    defaultInput: { bits: DEFAULT_BITS, depth: DEFAULT_DEPTH },
    visualType: "text",
    run,
    pseudocode: [
        "set maximum depth and an empty context tree",
        "for each bit, append it to every suffix context up to the depth and increment its count",
        "compute the KT probability from each node's counts",
        "mix half the KT term with half the children product at each node",
        "done: the root mixture gives the total code length",
    ],
};

export default module;
