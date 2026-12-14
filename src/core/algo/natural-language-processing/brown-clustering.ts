/**
 * brown-clustering.ts - Brown Word Clustering (Bigram MI)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Words that fill the same slots in a corpus are similar, and Brown clustering
 * turns that idea into a greedy agglomerative hierarchy. Each word starts alone,
 * and the pair whose merge destroys the least mutual information between
 * neighboring words is merged, until one cluster remains.
 *
 * With bigram counts c(u, v), total N, and clusters C_i,
 *
 *   c(i, j) = sum over u in C_i, v in C_j of c(u, v)
 *   p(i, j) = c(i, j) / N,  p(i) = row(i) / N,  p(j) = col(j) / N
 *   MI = sum over pairs with c(i, j) > 0 of p(i, j) · log2(p(i, j) / (p(i)·p(j)))
 *
 * and the loss of merging a and b is MI(before) - MI(after). Greedy merging by
 * minimum loss keeps clusters that are interchangeable in context together and
 * produces a binary tree whose leaves are the words.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^2 · N + V^3) for V words and N bigram tokens
 *   Space: O(V^2) for the counts and clusters
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One node per word leaf and per merge; edges run from child to parent.
 *   - The merge being created is YELLOW (comparing).
 *   - Words already merged are GREEN (sorted); untouched leaves stay GRAY.
 *   - meta carries the count matrix, the merge losses, and the current MI.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Merging never increases mutual information: every loss is nonnegative.
 *   - The clusters partition the vocabulary at every step.
 *   - The merge tree has V - 1 internal nodes and V leaves.
 *   - Ties are broken by the lexicographic cluster key, so the result is unique.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Cluster {
    key: string;
    members: string[];
    nodeId: string;
}

interface TreeNode {
    id: string;
    label: string;
    members: string[];
    parentId: string;
    kind: "word" | "merge";
}

const DEFAULT_SENTENCES = ["the cat sat", "the dog sat", "the cat ran", "the dog ran"];

function tokenize(text: string): string[] {
    return text.toLowerCase().match(/[a-z0-9']+/g) ?? [];
}

function normalize(input: unknown): string[] {
    const task = (input as { sentences?: unknown } | null) ?? {};
    const sentences = Array.isArray(task.sentences)
        ? task.sentences.filter((value): value is string => typeof value === "string")
        : [];
    return sentences.length > 0 ? sentences.slice(0, 8) : [...DEFAULT_SENTENCES];
}

function clusterCounts(clusters: Cluster[], counts: number[][], index: Map<string, number>): number[][] {
    const k = clusters.length;
    const matrix = Array.from({ length: k }, () => new Array<number>(k).fill(0));
    for (let i = 0; i < k; i += 1) {
        for (let j = 0; j < k; j += 1) {
            let sum = 0;
            for (const u of clusters[i]!.members) {
                for (const v of clusters[j]!.members) sum += counts[index.get(u) as number]?.[index.get(v) as number] ?? 0;
            }
            matrix[i]![j] = sum;
        }
    }
    return matrix;
}

function mutualInformation(matrix: number[][]): number {
    const k = matrix.length;
    const total = matrix.reduce((sum, row) => sum + row.reduce((a, b) => a + b, 0), 0);
    if (total <= 0) return 0;
    const rows = matrix.map((row) => row.reduce((a, b) => a + b, 0));
    const cols = Array.from({ length: k }, (_, j) => matrix.reduce((sum, row) => sum + (row[j] ?? 0), 0));
    let mi = 0;
    for (let i = 0; i < k; i += 1) {
        for (let j = 0; j < k; j += 1) {
            const c = matrix[i]![j] as number;
            if (c <= 0) continue;
            const p = c / total;
            const pi = (rows[i] as number) / total;
            const pj = (cols[j] as number) / total;
            if (pi > 0 && pj > 0) mi += p * Math.log2(p / (pi * pj));
        }
    }
    return mi;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const sentences = normalize(input);
    const tokens = sentences.map(tokenize);
    const vocabulary = [...new Set(tokens.flat())].sort().slice(0, 6);
    const index = new Map(vocabulary.map((word, position) => [word, position]));
    const counts: number[][] = Array.from({ length: vocabulary.length }, () => new Array<number>(vocabulary.length).fill(0));
    let bigrams = 0;
    for (const words of tokens) {
        for (let position = 0; position + 1 < words.length; position += 1) {
            const u = index.get(words[position] as string);
            const v = index.get(words[position + 1] as string);
            if (u === undefined || v === undefined) continue;
            counts[u]![v] = (counts[u]![v] as number) + 1;
            bigrams += 1;
        }
    }

    let clusters: Cluster[] = vocabulary.map((word) => ({ key: word, members: [word], nodeId: `w-${word}` }));
    const nodes: TreeNode[] = vocabulary.map((word) => ({
        id: `w-${word}`,
        label: word,
        members: [word],
        parentId: "",
        kind: "word",
    }));
    const merges: string[] = [];
    const losses: number[] = [];
    let mutual = mutualInformation(clusterCounts(clusters, counts, index));
    let currentPair = 0;
    let currentLoss = Number.NaN;
    let mergeCount = 0;
    let step = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = nodes.map((node) => {
            let state: EntityState = "idle";
            if (node.parentId && node.kind === "word") state = "sorted";
            if (node.kind === "merge") state = "sorted";
            return {
                id: node.id,
                type: "node",
                label: node.label,
                value: node.members.length,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    kind: node.kind,
                    members: node.members.join("+"),
                    parentId: node.parentId.length > 0 ? node.parentId : "root",
                },
            };
        });
        const edges: VisualEdge[] = nodes
            .filter((node) => node.parentId.length > 0)
            .map((node) => ({
                id: `edge-${node.id}`,
                sourceId: node.id,
                targetId: node.parentId,
                label: "",
                state: "idle",
                directed: false,
            }));
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: {
                vocabulary,
                bigrams,
                counts: counts.map((row) => [...row]),
                clusters: clusters.map((cluster) => cluster.members.join("+")),
                merges: [...merges],
                losses: losses.map((value) => Number(value.toFixed(9))),
                mutualInformation: Number(mutual.toFixed(9)),
                currentPair,
                currentLoss: Number.isFinite(currentLoss) ? Number(currentLoss.toFixed(9)) : null,
                mergeCount,
                ...extra,
            },
        };
    };

    yield frame(`Read ${sentences.length} sentence(s) and ${tokens.reduce((sum, words) => sum + words.length, 0)} token(s).`, 0);
    yield frame(`Tokenize into lowercase words: ${tokens.map((words) => words.join(" ")).join(" / ")}.`, 1);
    yield frame(`Vocabulary of ${vocabulary.length} word(s): ${vocabulary.join(", ")}.`, 2);
    yield frame(`Count ${bigrams} bigram token(s) between neighboring words.`, 3);
    yield frame(`Start with one cluster per word; the mutual information is ${mutual.toFixed(6)} bits.`, 4);

    while (clusters.length > 1) {
        yield frame(`Round ${mergeCount + 1}: ${clusters.length} cluster(s) remain; try every pair.`, 5);
        let best: { i: number; j: number; loss: number; key: string; after: number } | null = null;
        for (let i = 0; i < clusters.length; i += 1) {
            for (let j = i + 1; j < clusters.length; j += 1) {
                const merged: Cluster = {
                    key: [clusters[i]!.key, clusters[j]!.key].sort().join("+"),
                    members: [...clusters[i]!.members, ...clusters[j]!.members].sort(),
                    nodeId: "",
                };
                const next = clusters.filter((_cluster, position) => position !== i && position !== j).concat(merged);
                const after = mutualInformation(clusterCounts(next, counts, index));
                const loss = Math.max(0, mutual - after);
                currentPair += 1;
                currentLoss = loss;
                const key = `${clusters[i]!.key}|${clusters[j]!.key}`;
                yield frame(
                    `Pair ${clusters[i]!.key} + ${clusters[j]!.key}: MI after merge ${after.toFixed(6)}, loss ${loss.toFixed(6)}.`,
                    6,
                    { pair: key, loss: Number(loss.toFixed(9)), after: Number(after.toFixed(9)) },
                );
                if (
                    best === null ||
                    loss < best.loss - 1e-12 ||
                    (Math.abs(loss - best.loss) <= 1e-12 && key < best.key)
                ) {
                    best = { i, j, loss, key, after };
                }
            }
        }
        if (best === null) break;
        currentLoss = best.loss;
        yield frame(`Keep the pair ${best.key} with the smallest loss ${best.loss.toFixed(6)} (ties by key).`, 7, {
            chosen: best.key,
            loss: Number(best.loss.toFixed(9)),
        });

        const a = clusters[best.i] as Cluster;
        const b = clusters[best.j] as Cluster;
        const mergeNode: TreeNode = {
            id: `m-${mergeCount}`,
            label: `M${mergeCount}`,
            members: [...a.members, ...b.members].sort(),
            parentId: "",
            kind: "merge",
        };
        nodes.push(mergeNode);
        for (const node of nodes) {
            if (node.id === a.nodeId || node.id === b.nodeId) node.parentId = mergeNode.id;
        }
        const merged: Cluster = {
            key: [a.key, b.key].sort().join("+"),
            members: mergeNode.members,
            nodeId: mergeNode.id,
        };
        clusters = clusters.filter((_cluster, position) => position !== best!.i && position !== best!.j);
        clusters.push(merged);
        clusters.sort((x, y) => x.key.localeCompare(y.key));
        mutual = best.after;
        merges.push(`${a.key}+${b.key}`);
        losses.push(best.loss);
        mergeCount += 1;
        yield frame(`Merge ${a.key} and ${b.key} into ${merged.key}; MI is now ${mutual.toFixed(6)} bits.`, 8, {
            merge: `${a.key}+${b.key}`,
            mutualInformation: Number(mutual.toFixed(9)),
        });
    }

    yield frame(`Done: one root cluster ${clusters[0]?.members.join("+") ?? ""} with final MI ${mutual.toFixed(6)} bits.`, 9, {
        finalClusters: clusters.map((cluster) => cluster.members.join("+")),
        finalMutualInformation: Number(mutual.toFixed(9)),
    });
}

const module: AlgorithmModule = {
    id: "brown-clustering",
    name: "Brown Clustering (Bigram MI)",
    category: "natural-language-processing",
    complexity: { time: "O(V^2·N + V^3)", space: "O(V^2)" },
    defaultInput: { sentences: [...DEFAULT_SENTENCES] },
    visualType: "tree",
    run,
    pseudocode: [
        "read the corpus of sentences",
        "tokenize each sentence into lowercase words",
        "build the sorted vocabulary of distinct words",
        "count bigrams (u, v) between neighboring words",
        "start with one cluster per vocabulary word",
        "while more than one cluster remains",
        "  for each candidate pair: loss <- MI(before) - MI(after merging)",
        "  keep the pair with the smallest loss, ties by cluster key",
        "  merge the pair, link both nodes to a new parent, and record it",
        "done: report the final mutual information and the clusters",
    ],
    education: {
        intuition:
            "In a corpus, similar words appear next to similar words. If two words can be swapped without changing how predictable their neighbors are, merging them costs almost no information, so the greedy algorithm merges them first. Repeating this builds a hierarchy: broad classes merge late, fine distinctions merge early, and the tree is a soft thesaurus derived only from counts.",
        invariants: [
            "The clusters partition the vocabulary at every step.",
            "The mutual information never increases, so every loss is nonnegative.",
            "The merge tree stays binary: each merge creates one parent for two nodes.",
            "Ties are resolved by the lexicographic cluster key, so the run is unique.",
        ],
        correctness:
            "Mutual information is a function of the joint distribution over cluster pairs, and merging two clusters replaces their rows and columns by their sum, which cannot increase it by convexity of the log. Therefore the computed losses are nonnegative and the chosen pair is the exact minimum among all candidates for that round. Each round reduces the cluster count by one, so after V - 1 rounds a single cluster remains and the tree has exactly V leaves and V - 1 internal nodes. Because the selection key orders every tie strictly, the sequence of merges is deterministic.",
        complexityRationale:
            "For each candidate pair the module rebuilds the cluster count matrix, which costs O(V^2) plus the work of summing member bigrams, and it evaluates O(V^2) pairs over O(V) rounds, giving the stated cubic term. Counting bigrams is linear in the number of tokens N. Space stores the V×V count matrix and at most V clusters.",
        uses: [
            "Inducing word classes for language modeling",
            "Feature enrichment for dependency parsers and taggers",
            "Domain-specific thesaurus construction",
            "Teaching distributional semantics without embeddings",
        ],
        references: [
            "P. F. Brown, P. V. deSouza, R. L. Mercer, V. J. Della Pietra, J. C. Lai, 'Class-Based n-gram Models of Natural Language', Computational Linguistics 18 (1992)",
            "J. Uszkoreit and T. Brants, 'Distributed Word Clustering for Large Scale Class-Based Language Modeling', ACL 2008",
            "C. D. Manning and H. Schütze, Foundations of Statistical Natural Language Processing, Chapter 5",
        ],
        workedExample:
            "On the corpus 'the cat sat / the dog sat / the cat ran / the dog ran' the words cat and dog have identical bigram rows and columns: each follows the twice and precedes sat and ran once. Merging them leaves the mutual information unchanged, so that pair has loss zero and is chosen first. The remaining clusters then merge by increasing loss until the root joins the class {cat, dog} with the function words.",
    },
};

export default module;
