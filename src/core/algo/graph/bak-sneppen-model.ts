/**
 * bak-sneppen-model.ts – Bak-Sneppen Self-Organized Criticality
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each vertex of a graph holds a fitness value in [0, 1). One step finds the
 * least-fit vertex and replaces its fitness, together with the fitness of all
 * its neighbors, by fresh random values. Poorly adapted regions therefore
 * trigger avalanches that spread locally. The system drives itself toward a
 * critical state where the distribution of fitness values has a characteristic
 * gap and avalanche sizes follow a power law.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * (V + E))
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The least-fit vertex is YELLOW (comparing).
 *   - Its neighbors about to be refreshed are ORANGE (visited).
 *   - Vertices whose fitness just changed are BLUE (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exactly the closed neighborhood of the minimum is updated each step.
 *   - Fitness values always stay inside [0, 1).
 *   - Avalanche sizes fluctuate but the mean fitness hovers near the critical
 *     threshold once the process has warmed up.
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

type BakSneppenInput = {
    graph?: Record<string, string[]>;
    fitness?: Record<string, number>;
    steps?: number;
    seed?: number;
};

/**
 * The Bak-Sneppen generator.
 *
 * @param input `{ graph, fitness, steps, seed }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BakSneppenInput | null) ?? {};
    const graph = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "D"],
        C: ["A", "E"],
        D: ["B", "F"],
        E: ["C", "F"],
        F: ["D", "E", "G"],
        G: ["F", "H"],
        H: ["G", "A"],
    };
    const ids = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const steps = task.steps ?? 10;
    const rng = makeRng(task.seed ?? 11);

    const fitness: Record<string, number> = {};
    for (const id of ids) {
        const given = task.fitness?.[id];
        fitness[id] = given === undefined ? rng() : given;
    }

    const neighbors = new Map<string, string[]>();
    for (const id of ids) neighbors.set(id, []);
    const pairs: Array<[string, string]> = [];
    const seen = new Set<string>();
    for (const u of ids) {
        for (const raw of [...(graph[u] ?? [])].sort()) {
            const v = String(raw);
            if (!neighbors.has(v) || u === v) continue;
            const key = [u, v].sort().join("|");
            if (seen.has(key)) continue;
            seen.add(key);
            pairs.push(key.split("|") as [string, string]);
            neighbors.get(u)?.push(v);
            neighbors.get(v)?.push(u);
        }
    }

    const nodes: VisualEntity[] = ids.map((id) => ({
        id: `node-${id}`,
        type: "node" as const,
        label: (fitness[id] as number).toFixed(2),
        value: id,
        state: "idle" as const,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { fitness: fitness[id] as number },
    }));
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const edges: VisualEdge[] = pairs.map(([u, v]) => ({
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

    const meanFitness = (): number => {
        let sum = 0;
        for (const id of ids) sum += fitness[id] ?? 0;
        return ids.length === 0 ? 0 : sum / ids.length;
    };
    const fitnessMeta = (): Record<string, number> => {
        const out: Record<string, number> = {};
        for (const id of ids) out[id] = fitness[id] as number;
        return out;
    };

    if (ids.length === 0) {
        yield emit("The graph is empty – there is nothing to evolve.", 0, {
            fitness: {},
            meanFitness: 0,
        });
        yield emit("Final fitness landscape is empty.", 5, { fitness: {}, meanFitness: 0 });
        return;
    }

    yield emit(`Draw an initial fitness for each of the ${ids.length} vertices.`, 0, {
        fitness: fitnessMeta(),
        meanFitness: meanFitness(),
    });

    for (let round = 1; round <= steps; round += 1) {
        for (const node of nodes) node.state = "idle";
        let minId = ids[0] as string;
        for (const id of ids) {
            if ((fitness[id] as number) < (fitness[minId] as number)) minId = id;
        }
        const minNode = nodeById.get(`node-${minId}`);
        if (minNode) minNode.state = "comparing";
        const neighborhood = [minId, ...(neighbors.get(minId) ?? []).sort()];
        yield emit(
            `Round ${round}: vertex ${minId} has the smallest fitness ${(fitness[minId] as number).toFixed(3)}.`,
            1,
            {
                round,
                minNode: minId,
                minFitness: fitness[minId] as number,
                meanFitness: meanFitness(),
            },
        );

        fitness[minId] = rng();
        if (minNode) {
            minNode.state = "swapped";
            minNode.label = (fitness[minId] as number).toFixed(2);
            minNode.metadata = { ...minNode.metadata, fitness: fitness[minId] as number };
        }
        yield emit(`Refresh ${minId} to ${(fitness[minId] as number).toFixed(3)}.`, 2, {
            round,
            minNode: minId,
            minFitness: fitness[minId] as number,
            meanFitness: meanFitness(),
        });

        for (const neighbor of neighbors.get(minId) ?? []) {
            fitness[neighbor] = rng();
            const node = nodeById.get(`node-${neighbor}`);
            if (node) {
                node.state = "swapped";
                node.label = (fitness[neighbor] as number).toFixed(2);
                node.metadata = { ...node.metadata, fitness: fitness[neighbor] as number };
            }
        }
        yield emit(`Refresh the ${neighborhood.length - 1} neighbor(s) of ${minId}.`, 3, {
            round,
            updated: neighborhood,
            avalanche: neighborhood.length,
            meanFitness: meanFitness(),
        });

        yield emit(
            `Avalanche of ${neighborhood.length} vertex/vertices; mean fitness ${meanFitness().toFixed(3)}.`,
            4,
            {
                round,
                avalanche: neighborhood.length,
                meanFitness: meanFitness(),
                fitness: fitnessMeta(),
            },
        );
    }

    yield emit(`Final fitness landscape after ${steps} rounds.`, 5, {
        meanFitness: meanFitness(),
        fitness: fitnessMeta(),
    });
}

/** The Bak-Sneppen module, registered with the engine. */
const module: AlgorithmModule = {
    id: "bak-sneppen-model",
    name: "Bak-Sneppen Model",
    category: "graph",
    complexity: { time: "O(steps * (V + E))", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: ["B", "C"],
            B: ["A", "D"],
            C: ["A", "E"],
            D: ["B", "F"],
            E: ["C", "F"],
            F: ["D", "E", "G"],
            G: ["F", "H"],
            H: ["G", "A"],
        },
        steps: 10,
        seed: 11,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "give every vertex a random fitness between 0 and 1",
        "find the vertex with the smallest fitness",
        "draw a new random fitness for that vertex",
        "draw fresh fitness values for all of its neighbors",
        "record the avalanche size and repeat for the step budget",
        "done: report the final fitness landscape",
    ],
    education: {
        intuition:
            "Badly adapted species drag their neighbors down with them. By always updating the least-fit vertex and its neighborhood, the model lets avalanches of change propagate, and the whole system settles into a self-organized critical state without anyone tuning a parameter.",
        invariants: [
            "Every fitness stays in the half-open interval [0, 1).",
            "Each round updates exactly the closed neighborhood of the current minimum.",
            "The updated set always contains the vertex that was minimal before the round.",
        ],
        correctness:
            "The loop is a direct transcription of the update rule: find the minimum, redraw it and its neighbors, repeat. Because each round consumes a fixed number of random draws, the deterministic PRNG reproduces the same sequence, and the counters (avalanche size, mean fitness) are recomputed from the state rather than tracked by hand.",
        complexityRationale:
            "Finding the minimum scans V vertices, refreshing the neighborhood touches at most E edges in total over a round, and recomputing the mean scans V again. Over the step budget that is O(steps * (V + E)). The graph, fitness map, and frames each take linear space.",
        uses: [
            "Modeling punctuated equilibrium in evolution",
            "Studying self-organized criticality and power-law avalanches",
            "Benchmarking sandpile-like dynamics on networks",
        ],
        references: [
            "Bak, P. and Sneppen, K. (1993). Punctuated equilibrium and criticality in a simple model of evolution. Physical Review Letters 71, 4083.",
            "Paczuski, M., Maslov, S., and Bak, P. (1996). Avalanche dynamics in evolution, growth, and depinning models. Physical Review E 53, 414.",
        ],
        workedExample:
            "On a ring 1-2-3-4 with fitness 0.9, 0.2, 0.7, 0.4, vertex 2 is minimal. Redrawing vertex 2 and its neighbors 1 and 3 gives an avalanche of size 3; vertex 4 keeps its old fitness and is untouched.",
    },
};

export default module;
