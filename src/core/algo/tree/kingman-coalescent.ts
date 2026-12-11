/**
 * kingman-coalescent.ts – Random genealogy of n lineages under the coalescent.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Kingman n-coalescent runs time backward: each lineage has an ancestor, so
 * lineages merge as we look further into the past. With k lineages alive, each
 * pair merges at rate 1, so the next merge waits an exponential time with rate
 * k choose 2, and the merging pair is uniform among all pairs.
 *
 * Repeating until one lineage remains produces a random rooted tree with
 * labeled leaves and increasing node heights. It is the standard null model for
 * genealogies in population genetics.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) – enumerating pairs at each of n - 1 merges
 *   Space: O(n)   – the tree and the active lineage list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two lineages being merged are YELLOW (comparing).
 *   - The new ancestor node is ORANGE (active).
 *   - Finished lineages are BLUE (visited), and the final root is GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface CoalescentInput {
    leaves?: string[];
    seed?: number;
    rate?: number;
}

const DEFAULT_LEAVES = ["A", "B", "C", "D", "E", "F"];
const DEFAULT_SEED = 42;
const DEFAULT_RATE = 1;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as CoalescentInput | null) ?? {};
    const leaves =
        Array.isArray(task.leaves) && task.leaves.length > 0
            ? task.leaves.map(String)
            : [...DEFAULT_LEAVES];
    const seedValue = Number(task.seed);
    let rng = Number.isFinite(seedValue) ? Math.trunc(seedValue) >>> 0 : DEFAULT_SEED;
    const seed = rng;
    const rateValue = Number(task.rate);
    const rate = Number.isFinite(rateValue) && rateValue > 0 ? rateValue : DEFAULT_RATE;

    const next = (): number => {
        rng = (rng + 0x9e3779b9) >>> 0;
        let z = rng;
        z = Math.imul(z ^ (z >>> 16), 0x21f0aaad) >>> 0;
        z = Math.imul(z ^ (z >>> 15), 0x735a2d97) >>> 0;
        z = (z ^ (z >>> 15)) >>> 0;
        return z / 4294967296;
    };

    const order: string[] = [...leaves];
    const parent = new Map<string, string | null>(leaves.map((leaf) => [leaf, null]));
    const height = new Map<string, number>(leaves.map((leaf) => [leaf, 0]));
    const label = new Map<string, string>(leaves.map((leaf) => [leaf, leaf]));
    const state = new Map<string, EntityState>(leaves.map((leaf) => [leaf, "idle"]));
    let clusters = [...leaves];
    let time = 0;
    let internal = 0;
    let step = 0;

    const nodes = (): VisualEntity[] =>
        order.map((id) => ({
            id: `node-${id}`,
            type: "node" as const,
            label: label.get(id) ?? id,
            value: height.get(id) ?? 0,
            state: state.get(id) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                parentId: parent.get(id) ?? "root",
                height: Number((height.get(id) ?? 0).toFixed(4)),
            },
        }));

    const edges = (): VisualEdge[] => {
        const out: VisualEdge[] = [];
        for (const id of order) {
            const p = parent.get(id);
            if (p !== null) {
                out.push({
                    id: `edge-${p}-${id}`,
                    sourceId: `node-${p}`,
                    targetId: `node-${id}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
            }
        }
        return out;
    };

    const emit = (description: string, line: number, meta: VisualFrame["meta"]): VisualFrame => ({
        stepNumber: step,
        entities: nodes(),
        edges: edges(),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    yield emit(
        `Read ${leaves.length} sample leaves ${leaves.join(", ")} with seed ${seed} and rate ${rate}.`,
        0,
        { leaves, seed, rate },
    );
    step += 1;

    yield emit(`Start with ${clusters.length} singleton lineages.`, 1, {
        clusters: [...clusters],
        height: 0,
    });
    step += 1;

    let guard = 0;
    while (clusters.length > 1 && guard < leaves.length + 1) {
        guard += 1;
        const k = clusters.length;
        yield emit(`There are ${k} lineages, so continue merging.`, 2, {
            clusters: [...clusters],
            lineages: k,
        });
        step += 1;

        const pairs: Array<[string, string]> = [];
        for (let a = 0; a < clusters.length; a += 1) {
            for (let b = a + 1; b < clusters.length; b += 1) {
                pairs.push([clusters[a] ?? "", clusters[b] ?? ""]);
            }
        }
        const pick = Math.min(pairs.length - 1, Math.floor(next() * pairs.length));
        const chosen = pairs[Math.max(0, pick)] ?? [clusters[0] ?? "", clusters[1] ?? ""];
        for (const id of clusters) state.set(id, "idle");
        state.set(chosen[0], "comparing");
        state.set(chosen[1], "comparing");
        yield emit(`Choose lineage pair ${chosen[0]} and ${chosen[1]} uniformly from ${pairs.length}.`, 3, {
            pair: chosen,
            pairs: pairs.length,
        });
        step += 1;

        const draw = Math.max(1e-12, next());
        const waiting = -Math.log(1 - draw) / ((k * (k - 1)) / 2) / rate;
        time += waiting;
        yield emit(
            `Draw an exponential wait of ${waiting.toFixed(4)} from rate ${(k * (k - 1)) / 2} times ${rate}.`,
            4,
            { waiting: Number(waiting.toFixed(6)), time: Number(time.toFixed(6)) },
        );
        step += 1;

        internal += 1;
        const fresh = `c${internal}`;
        order.push(fresh);
        parent.set(fresh, null);
        height.set(fresh, time);
        label.set(fresh, `c${internal}`);
        state.set(fresh, "active");
        for (const child of chosen) {
            parent.set(child, fresh);
            state.set(child, "visited");
        }
        clusters = clusters.filter((id) => !chosen.includes(id));
        clusters.push(fresh);
        yield emit(
            `Merge ${chosen[0]} and ${chosen[1]} under ${fresh} at height ${time.toFixed(4)}.`,
            5,
            { merged: chosen, ancestor: fresh, height: Number(time.toFixed(6)) },
        );
        step += 1;

        yield emit(`Cluster count drops to ${clusters.length}.`, 6, {
            clusters: [...clusters],
            lineages: clusters.length,
        });
        step += 1;
    }

    const root = clusters[0] ?? order[order.length - 1] ?? "";
    for (const id of order) state.set(id, "sorted");
    yield emit(
        `Coalescent complete: root ${root} at height ${(height.get(root) ?? 0).toFixed(4)} with ${leaves.length} leaves.`,
        7,
        {
            root,
            height: Number((height.get(root) ?? 0).toFixed(6)),
            leaves,
            internalNodes: internal,
        },
    );
}

const module: AlgorithmModule = {
    id: "kingman-coalescent",
    name: "Kingman Coalescent",
    category: "tree",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { leaves: DEFAULT_LEAVES, seed: DEFAULT_SEED, rate: DEFAULT_RATE },
    visualType: "tree",
    run,
    pseudocode: [
        "read the sample of n leaves and the seed",
        "start with n clusters, each a single leaf",
        "while more than one cluster remains",
        "choose a uniformly random pair of clusters",
        "draw an exponential wait with rate k choose 2",
        "merge the pair under a new parent at that time",
        "decrease the cluster count by one",
        "return the rooted tree with merge heights",
    ],
    education: {
        intuition:
            "Looking backward in time, every individual has one parent, so separate lineages must eventually share an ancestor. With k lineages there are k choose 2 possible pairs, each merging at rate one, so the total merge rate is k choose 2 and the next pair is uniform. Repeating this gives the genealogy of a sample.",
        invariants: [
            "The number of lineages decreases by exactly one at each merge.",
            "Every active cluster is one node of the growing tree with no parent yet.",
            "Node heights strictly increase toward the root.",
        ],
        correctness:
            "The coalescent is the limit of a Wright-Fisher population with large size: in one generation the chance that a given pair shares a parent is about 1/N, so scaled time gives pairwise rate one, and simultaneous triple merges vanish in the limit. Merging pairs repeatedly therefore samples exactly the ancestral tree distribution, and stopping at one lineage produces a single rooted tree covering every sample leaf.",
        complexityRationale:
            "There are n - 1 merges. At merge with k lineages, enumerating the k choose 2 pairs costs O(k^2), and the sum over k from n down to 2 is O(n^2). The tree holds 2n - 1 nodes and the active list holds at most n entries, so space is O(n).",
        uses: [
            "Simulating genealogies in population genetics",
            "Deriving expected genetic diversity and time to common ancestor",
            "Prior distributions for Bayesian phylogenetics",
        ],
        references: [
            "Kingman, The coalescent, Stochastic Processes and their Applications 13 (1982)",
            "Wakeley, Coalescent Theory: An Introduction, Roberts and Company, 2009",
            "Hein, Schierup, Wiuf, Gene Genealogies, Variation and Evolution, Oxford University Press, 2005",
        ],
        workedExample:
            "For three leaves A, B, C, the first merge picks one of AB, AC, or BC uniformly, say AB, after an exponential wait with rate 3. Two lineages remain, so the next merge waits with rate 1 and joins AB with C. The result is the rooted tree ((A, B), C) with increasing heights.",
    },
};

export default module;
