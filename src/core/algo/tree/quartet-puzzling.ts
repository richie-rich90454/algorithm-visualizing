/**
 * quartet-puzzling.ts - Quartet Puzzling Tree Assembly
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Quartet puzzling builds a phylogenetic tree from a distance matrix by
 * combining the four-taxon trees it implies. For every set of four taxa the
 * three pairwise distance sums are compared; the smallest sum names the split,
 * because the two pairs inside each side of the true quartet are close. The
 * assembly starts from a star on three taxa, inserts each remaining taxon on
 * the edge that satisfies the most quartets, and then polishes the tree with
 * nearest-neighbor interchanges (NNI) that are accepted only when they raise
 * the quartet score. Unlike a single clustering rule, the score counts whole
 * quartet topologies, so the result is judged globally.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^4 + n^5) for quartets and NNI scoring on n taxa
 *   Space: O(n^2) for the distance matrix and O(n^4) quartets in the worst case
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The taxon being inserted is YELLOW (comparing).
 *   - The chosen attachment edge is ORANGE (active).
 *   - Taxa already placed are BLUE (visited).
 *   - The finished tree turns every node GREEN (sorted).
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface TreeTask {
    taxa?: string[];
    distances?: Record<string, Record<string, number>>;
}

const DEFAULT_TAXA = ["A", "B", "C", "D", "E"];
const DEFAULT_DISTANCES: Record<string, Record<string, number>> = {
    A: { A: 0, B: 2, C: 3, D: 4, E: 4 },
    B: { A: 2, B: 0, C: 3, D: 4, E: 4 },
    C: { A: 3, B: 3, C: 0, D: 3, E: 3 },
    D: { A: 4, B: 4, C: 3, D: 0, E: 2 },
    E: { A: 4, B: 4, C: 3, D: 2, E: 0 },
};

type Adjacency = Map<string, Set<string>>;

function canonical(pairA: [string, string], pairB: [string, string]): string {
    const first = [...pairA].sort().join("");
    const second = [...pairB].sort().join("");
    return [first, second].sort().join("|");
}

function splitOf(
    quartet: [string, string, string, string],
    distance: (a: string, b: string) => number,
): string | null {
    const [a, b, c, d] = quartet;
    const s1 = distance(a, b) + distance(c, d);
    const s2 = distance(a, c) + distance(b, d);
    const s3 = distance(a, d) + distance(b, c);
    const min = Math.min(s1, s2, s3);
    const options: string[] = [];
    if (s1 === min) options.push(canonical([a, b], [c, d]));
    if (s2 === min) options.push(canonical([a, c], [b, d]));
    if (s3 === min) options.push(canonical([a, d], [b, c]));
    return options.length === 1 ? (options[0] as string) : null;
}

function cloneAdjacency(adjacency: Adjacency): Adjacency {
    const copy: Adjacency = new Map();
    for (const [node, neighbors] of adjacency) copy.set(node, new Set(neighbors));
    return copy;
}

function addNode(adjacency: Adjacency, id: string): void {
    if (!adjacency.has(id)) adjacency.set(id, new Set());
}

function addEdge(adjacency: Adjacency, u: string, v: string): void {
    addNode(adjacency, u);
    addNode(adjacency, v);
    (adjacency.get(u) as Set<string>).add(v);
    (adjacency.get(v) as Set<string>).add(u);
}

function removeEdge(adjacency: Adjacency, u: string, v: string): void {
    adjacency.get(u)?.delete(v);
    adjacency.get(v)?.delete(u);
}

function treeDistances(adjacency: Adjacency): Map<string, Map<string, number>> {
    const result = new Map<string, Map<string, number>>();
    for (const source of adjacency.keys()) {
        const row = new Map<string, number>([[source, 0]]);
        const queue: string[] = [source];
        while (queue.length > 0) {
            const current = queue.shift() as string;
            for (const next of adjacency.get(current) ?? []) {
                if (row.has(next)) continue;
                row.set(next, (row.get(current) ?? 0) + 1);
                queue.push(next);
            }
        }
        result.set(source, row);
    }
    return result;
}

interface Quartet {
    key: string;
    taxa: [string, string, string, string];
    split: string;
}

function scoreTree(adjacency: Adjacency, quartets: Quartet[]): number {
    const distances = treeDistances(adjacency);
    const distance = (a: string, b: string): number => distances.get(a)?.get(b) ?? 0;
    let score = 0;
    for (const quartet of quartets) {
        if (!quartet.taxa.every((taxon) => adjacency.has(taxon))) continue;
        if (splitOf(quartet.taxa, distance) === quartet.split) score += 1;
    }
    return score;
}

function normalize(input: unknown): { taxa: string[]; distances: Record<string, Record<string, number>> } {
    const task = (input as TreeTask | null) ?? {};
    const distances = task.distances ?? DEFAULT_DISTANCES;
    const taxa = [...new Set(task.taxa ?? Object.keys(distances))].sort();
    return { taxa, distances };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { taxa, distances } = normalize(input);
    const distance = (a: string, b: string): number => distances[a]?.[b] ?? distances[b]?.[a] ?? 1;

    const quartets: Quartet[] = [];
    for (let i = 0; i < taxa.length; i += 1) {
        for (let j = i + 1; j < taxa.length; j += 1) {
            for (let k = j + 1; k < taxa.length; k += 1) {
                for (let l = k + 1; l < taxa.length; l += 1) {
                    const tuple: [string, string, string, string] = [
                        taxa[i] as string,
                        taxa[j] as string,
                        taxa[k] as string,
                        taxa[l] as string,
                    ];
                    const split = splitOf(tuple, distance);
                    if (split) quartets.push({ key: tuple.join(""), taxa: tuple, split });
                }
            }
        }
    }

    const adjacency: Adjacency = new Map();
    let nextInternal = 0;
    const center = `i${nextInternal++}`;
    const first = taxa.slice(0, Math.min(3, taxa.length));
    for (const taxon of first) addEdge(adjacency, center, taxon);

    const placed = new Set<string>(first);
    let currentTaxon: string | null = null;
    let attached: [string, string] | null = null;
    let candidateScore = 0;
    let step = 0;
    let score = taxa.length >= 4 ? scoreTree(adjacency, quartets) : 0;

    const root = center;
    const parentOf = (): Map<string, string | null> => {
        const parent = new Map<string, string | null>([[root, null]]);
        const queue: string[] = [root];
        while (queue.length > 0) {
            const current = queue.shift() as string;
            for (const next of adjacency.get(current) ?? []) {
                if (parent.has(next)) continue;
                parent.set(next, current);
                queue.push(next);
            }
        }
        return parent;
    };

    const treeEdgeText = (): string => {
        const keys: string[] = [];
        for (const [u, neighbors] of adjacency) {
            for (const v of neighbors) if (u < v) keys.push(`${u}-${v}`);
        }
        return keys.sort().join(";");
    };

    const snapshot = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const parent = parentOf();
        const entities: VisualEntity[] = [...adjacency.keys()].map((id) => {
            const isTaxon = taxa.includes(id);
            return {
                id: `node-${id}`,
                type: "node",
                label: id,
                value: id,
                state: (isTaxon && placed.has(id)
                    ? id === currentTaxon
                        ? "comparing"
                        : "visited"
                    : attached && (attached[0] === id || attached[1] === id)
                      ? "active"
                      : "unvisited") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    parentId: parent.get(id) ? `node-${parent.get(id)}` : "root",
                    taxon: isTaxon,
                },
            };
        });
        const edges: VisualEdge[] = [];
        for (const [u, neighbors] of adjacency) {
            for (const v of neighbors) {
                if (u > v) continue;
                edges.push({
                    id: `edge-${u}-${v}`,
                    sourceId: `node-${u}`,
                    targetId: `node-${v}`,
                    label: "",
                    state:
                        attached && [attached[0], attached[1]].sort().join("-") === [u, v].sort().join("-")
                            ? "active"
                            : "idle",
                    directed: false,
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                taxa: taxa.length,
                quartets: quartets.length,
                score,
                total: quartets.length,
                taxon: currentTaxon ?? "",
                candidateScore,
                placed: [...placed].sort().join(","),
                treeEdges: treeEdgeText(),
                ...extra,
            },
        };
    };

    yield snapshot("Read the taxa and the pairwise distance matrix.", 0, {
        taxaList: taxa.join(","),
    });
    yield snapshot(
        `Computed ${quartets.length} quartet split(s): ${quartets.map((quartet) => `${quartet.key}=${quartet.split}`).join(", ")}.`,
        1,
    );
    yield snapshot(`Start with a star on ${first.join(", ")} around ${center}.`, 2);

    for (const taxon of taxa.slice(first.length)) {
        currentTaxon = taxon;
        yield snapshot(`Insert ${taxon} into the tree.`, 3);

        const edges: Array<[string, string]> = [];
        for (const [u, neighbors] of adjacency) {
            for (const v of neighbors) if (u < v) edges.push([u, v]);
        }
        edges.sort((a, b) => (`${a[0]}-${a[1]}` < `${b[0]}-${b[1]}` ? -1 : 1));

        let bestEdge: [string, string] | null = null;
        let bestScore = -1;
        for (const [u, v] of edges) {
            const trial = cloneAdjacency(adjacency);
            const middle = `i${nextInternal}`;
            removeEdge(trial, u, v);
            addEdge(trial, u, middle);
            addEdge(trial, middle, v);
            addEdge(trial, middle, taxon);
            const trialScore = scoreTree(trial, quartets);
            candidateScore = trialScore;
            attached = [u, v];
            yield snapshot(
                `Attach ${taxon} to edge ${u}-${v}: ${trialScore} quartet(s) satisfied.`,
                4,
                { edge: `${u}-${v}` },
            );
            if (trialScore > bestScore) {
                bestScore = trialScore;
                bestEdge = [u, v];
            }
        }

        if (bestEdge) {
            const [u, v] = bestEdge;
            const middle = `i${nextInternal++}`;
            removeEdge(adjacency, u, v);
            addEdge(adjacency, u, middle);
            addEdge(adjacency, middle, v);
            addEdge(adjacency, middle, taxon);
            attached = bestEdge;
        }
        placed.add(taxon);
        score = scoreTree(adjacency, quartets);
        candidateScore = score;
        yield snapshot(
            `Keep the best attachment for ${taxon}: edge ${bestEdge?.join("-") ?? "none"} with score ${score}.`,
            5,
        );
    }

    // NNI polishing: try every internal edge, accept only strict improvements.
    let improved = true;
    let passes = 0;
    while (improved && passes < taxa.length) {
        improved = false;
        passes += 1;
        const internalEdges: Array<[string, string]> = [];
        for (const [u, neighbors] of adjacency) {
            for (const v of neighbors) {
                if (u >= v) continue;
                if ((adjacency.get(u)?.size ?? 0) > 1 && (adjacency.get(v)?.size ?? 0) > 1) {
                    internalEdges.push([u, v]);
                }
            }
        }
        internalEdges.sort((a, b) => (`${a[0]}-${a[1]}` < `${b[0]}-${b[1]}` ? -1 : 1));
        for (const [u, v] of internalEdges) {
            const sideU = [...(adjacency.get(u) ?? [])].filter((node) => node !== v).sort();
            const sideV = [...(adjacency.get(v) ?? [])].filter((node) => node !== u).sort();
            let best: { a: string; b: string; score: number } | null = null;
            for (const a of sideU) {
                for (const b of sideV) {
                    const trial = cloneAdjacency(adjacency);
                    removeEdge(trial, u, a);
                    removeEdge(trial, v, b);
                    addEdge(trial, u, b);
                    addEdge(trial, v, a);
                    const trialScore = scoreTree(trial, quartets);
                    if (trialScore > (best?.score ?? score) && (!best || trialScore > best.score)) {
                        best = { a, b, score: trialScore };
                    }
                }
            }
            attached = [u, v];
            if (best) {
                removeEdge(adjacency, u, best.a);
                removeEdge(adjacency, v, best.b);
                addEdge(adjacency, u, best.b);
                addEdge(adjacency, v, best.a);
                score = best.score;
                improved = true;
                yield snapshot(
                    `NNI on ${u}-${v}: swap ${best.a} and ${best.b} to raise the score to ${score}.`,
                    6,
                    { accepted: true },
                );
            } else {
                yield snapshot(`NNI on ${u}-${v}: no swap improves the score.`, 6, {
                    accepted: false,
                });
            }
        }
    }

    currentTaxon = null;
    attached = null;
    yield snapshot(
        `Done: assembled a tree on ${taxa.length} taxa with quartet score ${score}/${quartets.length}.`,
        7,
        { optimal: false },
    );
}

const module: AlgorithmModule = {
    id: "quartet-puzzling",
    name: "Quartet Puzzling",
    category: "tree",
    complexity: { time: "O(n^4 + n^5)", space: "O(n^2 + n^4)" },
    defaultInput: { taxa: DEFAULT_TAXA, distances: DEFAULT_DISTANCES },
    visualType: "tree",
    run,
    pseudocode: [
        "read the taxa and the distance matrix",
        "compute the quartet split for every four taxa",
        "start with a star on the first three taxa",
        "for each remaining taxon:",
        "  try attaching it to every edge and count satisfied quartets",
        "  keep the best attachment",
        "improve the tree with nearest-neighbor interchanges",
        "done: the assembled tree and its quartet score",
    ],
    education: {
        intuition:
            "Four taxa are easy: compare the three ways to pair them and trust the pairing whose two within-pair distances are smallest. Quartet puzzling treats those four-taxon verdicts as votes. It grows a tree one taxon at a time, testing every edge as a home for the newcomer and keeping the edge that satisfies the most votes, then lets nearest-neighbor interchanges repair local mistakes. No single clustering decision is final, because every candidate is judged against whole quartet topologies.",
        invariants: [
            "Every computed quartet has a unique smallest distance sum; tied quartets are skipped.",
            "Inserting a taxon on an edge subdivides it, so quartets not involving the new taxon keep their topology and their score.",
            "An NNI is accepted only when the quartet score strictly increases, so the score never decreases.",
        ],
        correctness:
            "The quartet split for four taxa follows from the four-point condition: in a tree metric the two largest sums are equal and the smallest identifies the internal split. The insertion step enumerates every edge, so the chosen attachment is the best achievable given the current tree. The NNI step enumerates every rearrangement around each internal edge and accepts only strict improvements. Because the score is bounded above and increases on every accepted move, the polishing loop terminates, and the process is deterministic because ties are broken by sorted edge names.",
        complexityRationale:
            "There are O(n^4) quartets, each costing O(1) to form from the distance matrix. Each of the n insertions scores O(n) candidate edges, and each score walks O(n^4) quartets with an O(n) distance lookup, giving O(n^5) for insertion; NNI adds O(n^2) trials per pass over O(n) passes. The distance matrix is O(n^2) and the quartet list is O(n^4) in the worst case.",
        uses: [
            "Phylogenetic inference from molecular distance data",
            "Ensemble tree estimation where many quartet orders are sampled",
            "Teaching the four-point condition and tree-space local search",
        ],
        references: [
            "Strimmer and von Haeseler, Quartet Puzzling: A Quartet Maximum-Likelihood Method for Reconstructing Tree Topologies, Molecular Biology and Evolution, 1996",
            "Buneman, The recovery of trees from measures of dissimilarity, in Mathematics in the Archaeological and Historical Sciences, 1971",
            "Felsenstein, Inferring Phylogenies, Sinauer Associates, 2004",
        ],
        workedExample:
            "On the tree metric ((A,B),(C,(D,E))) all edges unit, the quartet A,B,C,D has sums AB+CD = 5, AC+BD = 7, AD+BC = 7, so its split is AB|CD. Inserting D into the star on A, B, C therefore prefers the edge toward C, because that is the only attachment making A and B a pair against C and D.",
    },
};

export default module;
