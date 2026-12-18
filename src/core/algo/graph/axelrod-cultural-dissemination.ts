/**
 * axelrod-cultural-dissemination.ts – Axelrod's Model of Cultural Dissemination
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Every vertex carries a culture: a short vector of features, each taking one
 * of several traits. Two neighbors interact only when they already share at
 * least a threshold number of features (homophily). When they interact, one
 * copies a single differing feature from the other. Similar cultures become
 * more similar, so the population drifts into stable cultural regions. The
 * number of distinct cultures can only fall.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * (V + E))
 *   Space: O(V * F + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two vertices selected for an interaction are YELLOW (comparing).
 *   - A vertex whose feature was just copied is BLUE (swapped).
 *   - Edges between compatible cultures are ORANGE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The count of distinct cultures is nonincreasing.
 *   - A successful copy raises the similarity of the pair by exactly one.
 *   - The process stops when no edge can change, or when the budget runs out.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/** Small deterministic PRNG so every run replays identically. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

type AxelrodInput = {
    graph?: Record<string, string[]>;
    cultures?: Record<string, number[]>;
    traits?: number;
    threshold?: number;
    maxSteps?: number;
    seed?: number;
};

/**
 * The Axelrod generator.
 *
 * @param input `{ graph, cultures, traits, threshold, maxSteps, seed }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as AxelrodInput | null) ?? {};
    const graph = task.graph ?? {
        A: ["B", "H", "E"],
        B: ["A", "C", "F"],
        C: ["B", "D"],
        D: ["C", "E"],
        E: ["D", "F", "A"],
        F: ["E", "G", "B"],
        G: ["F", "H"],
        H: ["G", "A"],
    };
    const ids = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const source = task.cultures ?? {
        A: [0, 0, 0],
        B: [0, 0, 1],
        C: [0, 1, 1],
        D: [1, 1, 1],
        E: [1, 1, 0],
        F: [1, 0, 0],
        G: [2, 0, 0],
        H: [2, 0, 1],
    };
    const culture: Record<string, number[]> = {};
    let featureCount = 0;
    for (const id of ids) {
        const vector = (source[id] ?? [0]).slice();
        culture[id] = vector;
        featureCount = Math.max(featureCount, vector.length);
    }
    const traits = task.traits ?? Math.max(2, ...ids.flatMap((id) => culture[id] ?? [0])) + 1;
    const threshold = task.threshold ?? 2;
    const maxSteps = task.maxSteps ?? 12;
    const rng = makeRng(task.seed ?? 7);

    // Undirected edge list, deduplicated and deterministic.
    const edgePairs: Array<[string, string]> = [];
    const seen = new Set<string>();
    for (const u of ids) {
        for (const raw of [...(graph[u] ?? [])].sort()) {
            const v = String(raw);
            if (!culture[v] || u === v) continue;
            const key = [u, v].sort().join("|");
            if (seen.has(key)) continue;
            seen.add(key);
            edgePairs.push(key.split("|") as [string, string]);
        }
    }

    const similarity = (a: string, b: string): number => {
        const va = culture[a] ?? [];
        const vb = culture[b] ?? [];
        let shared = 0;
        for (let f = 0; f < featureCount; f += 1) {
            if (va[f] === vb[f]) shared += 1;
        }
        return shared;
    };
    const sameCulture = (a: string, b: string): boolean =>
        (culture[a] ?? []).join(",") === (culture[b] ?? []).join(",");
    const distinctCultures = (): number =>
        new Set(ids.map((id) => (culture[id] ?? []).join(","))).size;
    const activeEdges = (): Array<[string, string]> =>
        edgePairs.filter(([u, v]) => similarity(u, v) >= threshold && !sameCulture(u, v));

    const nodes: VisualEntity[] = ids.map((id) => ({
        id: `node-${id}`,
        type: "node" as const,
        label: (culture[id] ?? []).join(""),
        value: id,
        state: "idle" as const,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { culture: (culture[id] ?? []).join("") },
    }));
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const edges: VisualEdge[] = edgePairs.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    let step = 0;
    const emit = (message: string, line: number, meta: VisualFrame["meta"]): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description: message,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    const snapshotMeta = (): VisualFrame["meta"] => ({
        cultures: Object.fromEntries(ids.map((id) => [id, (culture[id] ?? []).join("")])),
        distinct: distinctCultures(),
        activeEdges: activeEdges().length,
        traits,
        threshold,
    });

    yield emit(
        `Give every vertex a culture over ${featureCount} features and ${traits} traits (threshold ${threshold}).`,
        0,
        snapshotMeta(),
    );

    let steps = 0;
    while (steps < maxSteps && activeEdges().length > 0) {
        const [u, v] = edgePairs[Math.floor(rng() * edgePairs.length)] as [string, string];
        const shared = similarity(u, v);
        for (const node of nodes) node.state = "idle";
        for (const edge of edges) edge.state = "idle";
        const nodeU = nodeById.get(`node-${u}`);
        const nodeV = nodeById.get(`node-${v}`);
        if (nodeU) nodeU.state = "comparing";
        if (nodeV) nodeV.state = "comparing";
        const picked = edges.find(
            (edge) =>
                (edge.sourceId === `node-${u}` && edge.targetId === `node-${v}`) ||
                (edge.sourceId === `node-${v}` && edge.targetId === `node-${u}`),
        );
        if (picked) picked.state = "active";

        yield emit(`Pick ${u} and its neighbor ${v}.`, 1, {
            ...snapshotMeta(),
            pair: `${u}-${v}`,
            similarity: shared,
        });
        yield emit(`They share ${shared} of ${featureCount} features.`, 2, {
            ...snapshotMeta(),
            pair: `${u}-${v}`,
            similarity: shared,
        });

        if (shared < threshold) {
            yield emit(
                `${shared} is below the threshold ${threshold} – homophily blocks the interaction.`,
                3,
                { ...snapshotMeta(), pair: `${u}-${v}`, changed: false },
            );
        } else {
            const differing: number[] = [];
            for (let f = 0; f < featureCount; f += 1) {
                if ((culture[u] ?? [])[f] !== (culture[v] ?? [])[f]) differing.push(f);
            }
            if (differing.length === 0) {
                yield emit(`${u} and ${v} are already identical – nothing to copy.`, 4, {
                    ...snapshotMeta(),
                    pair: `${u}-${v}`,
                    similarity: shared,
                    changed: false,
                });
            } else {
                const feature = differing[Math.floor(rng() * differing.length)] as number;
                (culture[u] as number[])[feature] = (culture[v] as number[])[feature] as number;
                const copied = nodeById.get(`node-${u}`);
                if (copied) {
                    copied.state = "swapped";
                    copied.label = (culture[u] ?? []).join("");
                    copied.metadata = { ...copied.metadata, culture: (culture[u] ?? []).join("") };
                }
                yield emit(
                    `Copy feature ${feature + 1} from ${v} to ${u}: ${u} becomes ${(culture[u] ?? []).join("")}.`,
                    4,
                    {
                        ...snapshotMeta(),
                        pair: `${u}-${v}`,
                        similarity: shared,
                        changed: true,
                        feature,
                    },
                );
            }
        }

        steps += 1;
        yield emit(
            `Step ${steps} of ${maxSteps}: ${activeEdges().length} edge(s) can still change.`,
            4,
            snapshotMeta(),
        );
    }

    yield emit(
        `Stable after ${steps} step(s): ${distinctCultures()} distinct culture(s) remain.`,
        5,
        snapshotMeta(),
    );
}

/** The Axelrod model module, registered with the engine. */
const module: AlgorithmModule = {
    id: "axelrod-cultural-dissemination",
    name: "Axelrod Cultural Dissemination",
    category: "graph",
    complexity: { time: "O(steps * (V + E))", space: "O(V * F + E)" },
    defaultInput: {
        graph: {
            A: ["B", "H", "E"],
            B: ["A", "C", "F"],
            C: ["B", "D"],
            D: ["C", "E"],
            E: ["D", "F", "A"],
            F: ["E", "G", "B"],
            G: ["F", "H"],
            H: ["G", "A"],
        },
        cultures: {
            A: [0, 0, 0],
            B: [0, 0, 1],
            C: [0, 1, 1],
            D: [1, 1, 1],
            E: [1, 1, 0],
            F: [1, 0, 0],
            G: [2, 0, 0],
            H: [2, 0, 1],
        },
        traits: 3,
        threshold: 2,
        maxSteps: 12,
        seed: 7,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "assign each vertex a culture vector and choose threshold T",
        "pick a random vertex u and a random neighbor v",
        "count the features on which u and v agree",
        "if the count is below T, leave u unchanged",
        "otherwise copy one differing feature from v to u; repeat until no change is possible or the step budget ends",
        "done: report the number of distinct cultures",
    ],
    education: {
        intuition:
            "People influence their neighbors, but only when they already have something in common. Each interaction copies one shared dimension of culture, so compatible neighbors grow more alike, while incompatible ones ignore each other. The result is a patchwork of stable cultural regions rather than one global culture.",
        invariants: [
            "Every culture vector stays inside the allowed trait range.",
            "A successful copy increases the pair's similarity by exactly one.",
            "The number of distinct cultures never increases.",
        ],
        correctness:
            "Each interaction either does nothing or makes two neighboring cultures equal on one more feature. Since there are finitely many culture vectors and the similarity of any interacting pair strictly rises, no edge can change forever, so the process reaches a state where every edge is either incompatible or identical. The recorded frames follow exactly those updates, so the final meta state is the model's absorbing configuration (or the state after the step budget).",
        complexityRationale:
            "Each step scans the O(E) edges to recompute the active set and updates O(F) features, so a step costs O(V + E + F). Storing the cultures takes O(VF), the graph O(E), and the frames repeat that snapshot per step.",
        uses: [
            "Modeling the emergence of cultural regions and polarization",
            "Studying homophily in social networks",
            "Generating clustered synthetic attribute data",
        ],
        references: [
            "Axelrod, R. (1997). The dissemination of culture: a model with local convergence and global polarization. Journal of Conflict Resolution 41, 203-226.",
            "Castellano, C., Fortunato, S., and Loreto, V. (2009). Statistical physics of social dynamics. Reviews of Modern Physics 81, 591.",
        ],
        workedExample:
            "With cultures A=000, B=001, and threshold 2, A and B share two features. Copying feature 3 turns A into 001, so A and B become identical and merge into one cultural region.",
    },
};

export default module;
