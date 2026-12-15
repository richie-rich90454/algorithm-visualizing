/**
 * neat.ts - Neuroevolution of Augmenting Topologies
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * NEAT evolves neural networks whose topology grows over time. It starts from
 * a minimal network, mutates connection weights, occasionally adds a
 * connection or splits one with a new node, and protects innovation by
 * grouping similar genomes into species. Each species competes for offspring
 * slots in proportion to its adjusted fitness, so a new topological idea can
 * mature inside a small species before it has to beat the whole population.
 * This demo evolves a tiny network for the XOR problem with a seeded random
 * number generator so every run replays identically.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(generations * population * connections)
 *   Space: O(population * connections)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Nodes are neurons: inputs on the left, hidden nodes in the middle,
 *     the output on the right.
 *   - Directed edges are connections labeled with their weight; disabled
 *     connections are drawn idle.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type NodeKind = "input" | "hidden" | "output";

interface Conn {
    from: number;
    to: number;
    weight: number;
    enabled: boolean;
}

interface Genome {
    nodes: number[];
    kind: Record<number, NodeKind>;
    conns: Conn[];
    fitness: number;
}

interface Rng {
    s: number;
}

function nextUniform(rng: Rng): number {
    rng.s = (Math.imul(1664525, rng.s) + 1013904223) >>> 0;
    return (rng.s + 0.5) / 4294967296;
}

function sigmoid(z: number): number {
    return 1 / (1 + Math.exp(-z));
}

function initialGenome(rng: Rng): Genome {
    return {
        nodes: [0, 1, 2],
        kind: { 0: "input", 1: "input", 2: "output" },
        conns: [
            { from: 0, to: 2, weight: nextUniform(rng) - 0.5, enabled: true },
            { from: 1, to: 2, weight: nextUniform(rng) - 0.5, enabled: true },
        ],
        fitness: 0,
    };
}

function cloneGenome(g: Genome): Genome {
    return { nodes: [...g.nodes], kind: { ...g.kind }, conns: g.conns.map((c) => ({ ...c })), fitness: g.fitness };
}

/** Kahn topological order over the enabled connections. */
function topoOrder(g: Genome): number[] {
    const enabled = g.conns.filter((c) => c.enabled);
    const indegree = new Map<number, number>();
    for (const n of g.nodes) indegree.set(n, 0);
    for (const c of enabled) indegree.set(c.to, (indegree.get(c.to) ?? 0) + 1);
    const queue = g.nodes.filter((n) => (indegree.get(n) ?? 0) === 0);
    const order: number[] = [];
    while (queue.length > 0) {
        const n = queue.shift()!;
        order.push(n);
        for (const c of enabled) {
            if (c.from !== n) continue;
            const d = (indegree.get(c.to) ?? 0) - 1;
            indegree.set(c.to, d);
            if (d === 0) queue.push(c.to);
        }
    }
    return order;
}

const XOR = [
    [0, 0, 0],
    [0, 1, 1],
    [1, 0, 1],
    [1, 1, 0],
];

function evaluate(g: Genome): { outputs: number[]; fitness: number } {
    const order = topoOrder(g);
    const outputs: number[] = [];
    let error = 0;
    for (const [a, b, target] of XOR) {
        const value = new Map<number, number>();
        for (const node of order) {
            const kind = g.kind[node] ?? "hidden";
            if (kind === "input") {
                value.set(node, node === 0 ? a ?? 0 : b ?? 0);
                continue;
            }
            let sum = 0;
            for (const c of g.conns) {
                if (c.enabled && c.to === node) sum += (value.get(c.from) ?? 0) * c.weight;
            }
            value.set(node, kind === "output" ? sigmoid(sum) : Math.tanh(sum));
        }
        const out = value.get(2) ?? 0;
        outputs.push(out);
        error += (out - (target ?? 0)) ** 2;
    }
    return { outputs, fitness: 4 - error };
}

function hasPath(g: Genome, from: number, to: number): boolean {
    const seen = new Set([from]);
    const stack = [from];
    while (stack.length > 0) {
        const n = stack.pop()!;
        if (n === to) return true;
        for (const c of g.conns) {
            if (c.enabled && c.from === n && !seen.has(c.to)) {
                seen.add(c.to);
                stack.push(c.to);
            }
        }
    }
    return false;
}

function addConnection(g: Genome, rng: Rng): boolean {
    for (let attempt = 0; attempt < 100; attempt += 1) {
        const from = g.nodes[Math.floor(nextUniform(rng) * g.nodes.length)] ?? 0;
        const to = g.nodes[Math.floor(nextUniform(rng) * g.nodes.length)] ?? 0;
        if (from === to) continue;
        if (g.kind[from] === "output" || g.kind[to] === "input") continue;
        if (g.conns.some((c) => c.from === from && c.to === to)) continue;
        if (hasPath(g, to, from)) continue;
        g.conns.push({ from, to, weight: nextUniform(rng) - 0.5, enabled: true });
        return true;
    }
    return false;
}

function addNode(g: Genome, rng: Rng, next: { id: number }): boolean {
    const enabled = g.conns.filter((c) => c.enabled);
    if (enabled.length === 0) return false;
    const conn = enabled[Math.floor(nextUniform(rng) * enabled.length)]!;
    conn.enabled = false;
    const id = next.id;
    next.id += 1;
    g.nodes.push(id);
    g.kind[id] = "hidden";
    g.conns.push({ from: conn.from, to: id, weight: 1, enabled: true });
    g.conns.push({ from: id, to: conn.to, weight: conn.weight, enabled: true });
    return true;
}

function mutateWeights(g: Genome, rng: Rng): void {
    for (const c of g.conns) {
        if (nextUniform(rng) < 0.8) c.weight += (nextUniform(rng) - 0.5) * 0.6;
    }
}

function compatibility(a: Genome, b: Genome): number {
    const key = (c: Conn) => `${c.from}-${c.to}`;
    const aMap = new Map(a.conns.map((c) => [key(c), c]));
    const bMap = new Map(b.conns.map((c) => [key(c), c]));
    let disjoint = 0;
    let shared = 0;
    let weightDiff = 0;
    for (const [k, c] of aMap) {
        const other = bMap.get(k);
        if (other) {
            shared += 1;
            weightDiff += Math.abs(c.weight - other.weight);
        } else {
            disjoint += 1;
        }
    }
    for (const k of bMap.keys()) if (!aMap.has(k)) disjoint += 1;
    const scale = Math.max(1, aMap.size, bMap.size);
    return disjoint / scale + 0.4 * (shared > 0 ? weightDiff / shared : 0);
}

interface Species {
    rep: Genome;
    members: Genome[];
    adjustedSum: number;
}

function speciate(population: Genome[], threshold: number): Species[] {
    const species: Species[] = [];
    for (const g of population) {
        const home = species.find((s) => compatibility(g, s.rep) < threshold);
        if (home) home.members.push(g);
        else species.push({ rep: g, members: [g], adjustedSum: 0 });
    }
    for (const s of species) {
        s.adjustedSum = s.members.reduce((sum, m) => sum + m.fitness / s.members.length, 0);
    }
    return species;
}

function bestOf(genomes: Genome[]): Genome {
    return genomes.reduce((best, g) => (g.fitness > best.fitness ? g : best), genomes[0]!);
}

function makeEntities(g: Genome): VisualEntity[] {
    const layer: Record<NodeKind, number> = { input: 0, hidden: 1, output: 2 };
    const counts = new Map<number, number>();
    const positions = new Map<number, { x: number; y: number }>();
    for (const node of g.nodes) {
        const kind = g.kind[node] ?? "hidden";
        const x = layer[kind];
        const y = counts.get(x) ?? 0;
        counts.set(x, y + 1);
        positions.set(node, { x, y });
    }
    return g.nodes.map((node) => {
        const pos = positions.get(node) ?? { x: 0, y: 0 };
        const kind = g.kind[node] ?? "hidden";
        const state: EntityState = kind === "input" ? "visited" : kind === "output" ? "sorted" : "comparing";
        return {
            id: `n-${node}`,
            type: "node",
            label: `${kind === "input" ? "in" : kind === "output" ? "out" : "h"}${node}`,
            value: node,
            state,
            x: pos.x,
            y: pos.y,
            width: 0,
            height: 0,
            metadata: { kind, layer: pos.x },
        };
    });
}

function makeEdges(g: Genome): VisualEdge[] {
    return g.conns.map((c) => ({
        id: `e-${c.from}-${c.to}`,
        sourceId: `n-${c.from}`,
        targetId: `n-${c.to}`,
        label: c.weight.toFixed(2),
        state: c.enabled ? "active" : "idle",
        directed: true,
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { population?: number; generations?: number; seed?: number } | null) ?? {};
    const popSize = Math.max(4, Math.min(16, Math.floor(Number(task.population ?? 8)) || 8));
    const generations = Math.max(1, Math.min(20, Math.floor(Number(task.generations ?? 10)) || 10));
    const rng: Rng = { s: Math.max(1, Math.floor(Number(task.seed ?? 12345)) || 12345) >>> 0 };
    const next = { id: 3 };
    let population = Array.from({ length: popSize }, () => initialGenome(rng));
    for (const g of population) g.fitness = evaluate(g).fitness;
    let step = 0;

    const emit = (g: Genome, line: number, description: string, generation = 0, extra: Record<string, number | string | boolean | number[]> = {}): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeEntities(g),
            edges: makeEdges(g),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                generation,
                bestFitness: Number(g.fitness.toFixed(6)),
                nodes: g.nodes.length,
                connections: g.conns.length,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    let best = bestOf(population);
    yield emit(best, 0, `Initialize ${popSize} minimal genomes with two inputs, one output, and random weights.`);

    for (let generation = 1; generation <= generations; generation += 1) {
        best = bestOf(population);
        const scored = evaluate(best);
        yield emit(best, 1, `Generation ${generation}: evaluate fitness on XOR; best is ${best.fitness.toFixed(3)} with outputs (${scored.outputs.map((o) => o.toFixed(2)).join(", ")}).`, generation);

        const species = speciate(population, 0.8);
        yield emit(best, 2, `Group genomes into ${species.length} species by compatibility distance: sizes (${species.map((s) => s.members.length).join(", ")}).`, generation, {
            speciesCount: species.length,
            speciesSizes: species.map((s) => s.members.length),
        });

        const totalAdjusted = species.reduce((sum, s) => sum + s.adjustedSum, 0);
        const room = popSize - species.length;
        const quotas = species.map((s) => (totalAdjusted > 0 ? (room * s.adjustedSum) / totalAdjusted : room / species.length));
        const counts = species.map((_, i) => 1 + Math.floor(quotas[i] ?? 0));
        let leftover = popSize - counts.reduce((a, b) => a + b, 0);
        const byFraction = species
            .map((_, i) => ({ i, frac: (quotas[i] ?? 0) - Math.floor(quotas[i] ?? 0) }))
            .sort((a, b) => b.frac - a.frac);
        for (const entry of byFraction) {
            if (leftover <= 0) break;
            counts[entry.i] = (counts[entry.i] ?? 0) + 1;
            leftover -= 1;
        }
        yield emit(best, 3, `Allocate ${popSize} offspring slots by adjusted fitness: (${counts.join(", ")}).`, generation, {
            speciesCount: species.length,
            offspring: counts,
        });

        const weightCopy = cloneGenome(best);
        mutateWeights(weightCopy, rng);
        weightCopy.fitness = evaluate(weightCopy).fitness;
        yield emit(weightCopy, 4, `Weight mutation perturbs a copy of the champion; its fitness becomes ${weightCopy.fitness.toFixed(3)}.`, generation);

        const structureCopy = cloneGenome(weightCopy);
        const addedNode = nextUniform(rng) < 0.5;
        const changed = addedNode ? addNode(structureCopy, rng, next) : addConnection(structureCopy, rng);
        structureCopy.fitness = evaluate(structureCopy).fitness;
        yield emit(structureCopy, 5, `${changed ? (addedNode ? "Split a connection with a new hidden node" : "Added a new connection") : "Structural mutation found no valid edit"}; fitness ${structureCopy.fitness.toFixed(3)}.`, generation);

        const nextPopulation: Genome[] = [];
        for (let i = 0; i < species.length; i += 1) {
            const members = [...species[i]!.members].sort((a, b) => b.fitness - a.fitness);
            nextPopulation.push(cloneGenome(members[0]!));
            for (let k = 1; k < (counts[i] ?? 1) && nextPopulation.length < popSize; k += 1) {
                const parent = members[Math.floor(nextUniform(rng) * members.length)] ?? members[0]!;
                const child = cloneGenome(parent);
                mutateWeights(child, rng);
                if (nextUniform(rng) < 0.3) addConnection(child, rng);
                if (nextUniform(rng) < 0.25) addNode(child, rng, next);
                nextPopulation.push(child);
            }
        }
        while (nextPopulation.length < popSize) {
            const parent = population[Math.floor(nextUniform(rng) * population.length)] ?? best;
            const child = cloneGenome(parent);
            mutateWeights(child, rng);
            nextPopulation.push(child);
        }
        population = nextPopulation.slice(0, popSize).map((g) => ({ ...g, fitness: evaluate(g).fitness }));
        const newBest = bestOf(population);
        yield emit(newBest, 6, `Keep each species champion and refill: the new best fitness is ${newBest.fitness.toFixed(3)} with ${newBest.nodes.length} nodes.`, generation);
    }

    const champion = bestOf(population);
    const finalEval = evaluate(champion);
    yield {
        stepNumber: step,
        entities: makeEntities(champion),
        edges: makeEdges(champion),
        description: `Done: champion fitness ${champion.fitness.toFixed(3)} with ${champion.nodes.length} nodes and ${champion.conns.length} connections.`,
        codeLineNumber: 7,
        layout: "graph",
        meta: {
            generation: generations,
            bestFitness: Number(champion.fitness.toFixed(6)),
            nodes: champion.nodes.length,
            connections: champion.conns.length,
            championNodes: [...champion.nodes],
            championKinds: champion.nodes.map((n) => champion.kind[n] ?? "hidden"),
            championConns: champion.conns.map((c) => ({ from: c.from, to: c.to, weight: c.weight, enabled: c.enabled })),
            xorOutputs: finalEval.outputs,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Fixed architectures force a human to guess how big a network should be. NEAT instead starts small and grows only when a mutation turns out to be useful. The hard part is that a brand-new structural mutation usually makes fitness worse at first, so NEAT protects it inside a species: genomes are grouped by similarity, and each species gets offspring in proportion to its average fitness rather than competing directly with the whole population.",
        invariants: [
            "The network stays acyclic because a connection is only added when it cannot close a cycle.",
            "Splitting a connection disables the old edge and inserts a node with the old weight on the outgoing edge.",
            "Every genome belongs to exactly one species, and each species contributes at least its champion.",
        ],
        correctness:
            "Speciation uses a compatibility distance that counts disjoint connections and averages weight differences, so a newly added node or edge puts a genome in its own group until mutation and selection bring descendants closer to an existing group. Adjusted fitness divides a genome's fitness by its species size, which prevents a large species from monopolizing the population. The champion of each species is always copied unchanged, so no discovered topology is lost, and the remaining slots are filled by mutated copies of fit parents.",
        complexityRationale:
            "Evaluating one genome sorts nodes topologically and runs four XOR patterns over all connections, O(connections) per genome. Speciation compares each genome with each species representative, and the population is evaluated once per generation, giving O(generations * population * connections) time and O(population * connections) space.",
        uses: [
            "Evolving network topologies for control and reinforcement learning tasks",
            "Symbolic regression and automatic discovery of small neural circuits",
            "A teaching example of speciation and protection of innovation",
        ],
        references: [
            "Stanley and Miikkulainen, Evolving Neural Networks through Augmenting Topologies, Evolutionary Computation 2002",
            "Stanley, D'Ambrosio, and Gauci, A Hypercube-Based Encoding for Evolving Large-Scale Neural Networks, Artificial Life 2009",
        ],
        workedExample:
            "The minimal XOR network has two inputs wired straight to the output, so it cannot separate the patterns 0,1 and 1,0 from 0,0 and 1,1. A split mutation inserts a hidden node on one of those edges. That genome initially scores no better, but if it lands in its own species its adjusted fitness is large and it gets offspring. Further weight mutation pushes the hidden unit into a threshold that makes XOR separable, and the improved species then dominates.",
    },
    id: "neat",
    name: "NEAT (Neuroevolution of Augmenting Topologies)",
    category: "ml-ai",
    complexity: { time: "O(generations * population * connections)", space: "O(population * connections)" },
    defaultInput: { population: 8, generations: 10, seed: 12345 },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize minimal genomes with random connection weights",
        "evaluate every genome on the task and record its fitness",
        "group genomes into species by compatibility distance",
        "allocate offspring slots in proportion to adjusted fitness",
        "perturb the connection weights of a copy",
        "add a connection or split one with a new hidden node",
        "keep each species champion and refill the population",
        "done: report the champion topology and its fitness",
    ],
};

export default module;
