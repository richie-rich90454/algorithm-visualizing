/**
 * sabre-routing.ts - SABRE Qubit Routing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A quantum circuit is written for logical qubits, but a device only lets
 * two-qubit gates act on physically coupled qubits. Routing inserts SWAP gates
 * until every two-qubit gate can be executed. SABRE scores each candidate swap
 * on a coupling edge by how much it shortens the weighted distances of the
 * gates waiting in the front layer, then greedily applies the best swap. It
 * uses a lookahead window and a decay factor so near-term gates dominate the
 * score while later gates still break ties sensibly.
 *
 * ---------------------------------------------------------------------------
 * Scope of the model
 * ---------------------------------------------------------------------------
 * This is the routing heuristic only: it assumes unlimited connectivity per
 * qubit, ignores gate durations and calibration errors, and does not optimize
 * the initial layout. The front layer is the next few gates in program order,
 * not a full dependency DAG. The distance matrix is exact all-pairs shortest
 * paths on the coupling graph.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E * F) per inserted swap for E coupling edges and F front gates
 *   Space: O(P^2) for the distance matrix of P physical qubits
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Coupling graphs are drawn as nodes with undirected edges.
 *   - Node labels show the physical qubit and the logical qubit mapped to it.
 *   - The current gate or swap edge is highlighted; meta reports the cost.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface SabreInput {
    coupling?: Array<[number, number]>;
    circuit?: Array<[number, number]>;
    lookahead?: number;
    decay?: number;
}

const DEFAULT_COUPLING: Array<[number, number]> = [
    [0, 1],
    [1, 2],
    [2, 3],
];
const DEFAULT_CIRCUIT: Array<[number, number]> = [
    [0, 3],
    [1, 2],
    [0, 2],
    [1, 3],
    [2, 3],
];

function buildDistance(nodeCount: number, coupling: Array<[number, number]>): number[][] {
    const distance: number[][] = Array.from({ length: nodeCount }, (_, i) =>
        Array.from({ length: nodeCount }, (_, j) => (i === j ? 0 : Infinity)),
    );
    for (const [u, v] of coupling) {
        if (u < nodeCount && v < nodeCount) {
            (distance[u] as number[])[v] = 1;
            (distance[v] as number[])[u] = 1;
        }
    }
    for (let k = 0; k < nodeCount; k += 1) {
        for (let i = 0; i < nodeCount; i += 1) {
            for (let j = 0; j < nodeCount; j += 1) {
                const through = (distance[i]?.[k] ?? Infinity) + (distance[k]?.[j] ?? Infinity);
                if (through < (distance[i]?.[j] ?? Infinity)) {
                    (distance[i] as number[])[j] = through;
                }
            }
        }
    }
    return distance;
}

function inverseOf(mapping: number[], nodeCount: number): number[] {
    const inverse: number[] = Array.from({ length: nodeCount }, () => -1);
    mapping.forEach((physical, logical) => {
        if (physical >= 0 && physical < nodeCount) (inverse as number[])[physical] = logical;
    });
    return inverse;
}

function makeEntities(
    nodeCount: number,
    coupling: Array<[number, number]>,
    inverse: number[],
    highlightNodes: number[],
    highlightEdge: [number, number] | null,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = [];
    for (let physical = 0; physical < nodeCount; physical += 1) {
        const logical = inverse[physical] ?? -1;
        const state: EntityState = highlightNodes.includes(physical) ? "active" : "idle";
        entities.push({
            id: `node-${physical}`,
            type: "node" as const,
            label: `p${physical} L${logical}`,
            value: physical,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { physical, logical },
        });
    }
    const edges: VisualEdge[] = coupling.map(([u, v]) => {
        const highlighted =
            highlightEdge !== null &&
            ((highlightEdge[0] === u && highlightEdge[1] === v) ||
                (highlightEdge[0] === v && highlightEdge[1] === u));
        return {
            id: `edge-${u}-${v}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: "",
            state: highlighted ? ("path" as EntityState) : ("idle" as EntityState),
            directed: false,
        };
    });
    return { entities, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SabreInput | null) ?? {};
    const coupling: Array<[number, number]> = Array.isArray(task.coupling)
        ? task.coupling
              .filter((edge) => Array.isArray(edge) && edge.length >= 2)
              .map((edge) => [
                  Math.max(0, Math.floor(Number(edge[0]))),
                  Math.max(0, Math.floor(Number(edge[1]))),
              ])
        : DEFAULT_COUPLING;
    let nodeCount = 1;
    for (const [u, v] of coupling) nodeCount = Math.max(nodeCount, u + 1, v + 1);
    const circuit: Array<[number, number]> = (
        Array.isArray(task.circuit) && task.circuit.length > 0 ? task.circuit : DEFAULT_CIRCUIT
    )
        .filter((gate) => Array.isArray(gate) && gate.length >= 2)
        .map(
            (gate) =>
                [
                    Math.max(0, Math.floor(Number(gate[0]))),
                    Math.max(0, Math.floor(Number(gate[1]))),
                ] as [number, number],
        )
        .filter(([a, b]) => a < nodeCount && b < nodeCount);
    const lookahead = Math.max(1, Math.min(8, Math.floor(Number(task.lookahead ?? 3)) || 3));
    const decay = Math.max(0.1, Math.min(1, Number(task.decay ?? 0.6) || 0.6));

    const distance = buildDistance(nodeCount, coupling);
    let mapping: number[] = Array.from({ length: nodeCount }, (_, i) => i);

    const scoreSwap = (edge: [number, number], frontStart: number): number => {
        const trial = mapping.slice();
        const inverse = inverseOf(trial, nodeCount);
        const logicalU = inverse[edge[0]] ?? -1;
        const logicalV = inverse[edge[1]] ?? -1;
        if (logicalU >= 0) (trial as number[])[logicalU] = edge[1];
        if (logicalV >= 0) (trial as number[])[logicalV] = edge[0];
        let cost = 0;
        let weight = 1;
        for (let offset = 0; offset < lookahead; offset += 1) {
            const gate = circuit[frontStart + offset];
            if (!gate) break;
            const [a, b] = gate;
            const da = trial[a] ?? 0;
            const db = trial[b] ?? 0;
            const d = distance[da]?.[db] ?? Infinity;
            cost += weight * (Number.isFinite(d) ? d : nodeCount * 4);
            weight *= decay;
        }
        return cost;
    };

    let step = 0;
    let pointer = 0;
    let swaps = 0;
    const executed: Array<[number, number]> = [];
    const inverse = inverseOf(mapping, nodeCount);
    const start = makeEntities(nodeCount, coupling, inverse, [], null);
    yield {
        stepNumber: step,
        entities: start.entities,
        edges: start.edges,
        description: `Start from the trivial mapping on ${nodeCount} physical qubits with ${circuit.length} two-qubit gate(s) to route.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { nodeCount, gateIndex: 0, executed: 0, swaps: 0, mapping: mapping.slice(), cost: 0 },
    };
    step += 1;

    let guard = 0;
    const guardLimit = 20 * circuit.length + 100;
    while (pointer < circuit.length && guard < guardLimit) {
        guard += 1;
        const gate = circuit[pointer]!;
        const [a, b] = gate;
        const front = circuit.slice(pointer, pointer + lookahead);
        const inv = inverseOf(mapping, nodeCount);
        const pa = mapping[a] ?? a;
        const pb = mapping[b] ?? b;

        yield {
            stepNumber: step,
            entities: makeEntities(nodeCount, coupling, inv, [pa, pb], null).entities,
            edges: makeEntities(nodeCount, coupling, inv, [pa, pb], null).edges,
            description: `Front gate ${pointer}: logical ${a} and ${b} currently sit on physical ${pa} and ${pb}.`,
            codeLineNumber: 1,
            layout: "graph",
            meta: {
                nodeCount,
                gateIndex: pointer,
                executed: executed.length,
                swaps,
                mapping: mapping.slice(),
                frontSize: front.length,
                distance: distance[pa]?.[pb] === Infinity ? -1 : distance[pa]?.[pb],
                cost: 0,
            },
        };
        step += 1;

        if (a === b || (distance[pa]?.[pb] ?? Infinity) <= 1) {
            executed.push([a, b]);
            pointer += 1;
            const invAfter = inverseOf(mapping, nodeCount);
            const executedFrame = makeEntities(nodeCount, coupling, invAfter, [pa, pb], [pa, pb]);
            yield {
                stepNumber: step,
                entities: executedFrame.entities,
                edges: executedFrame.edges,
                description: `Physical ${pa} and ${pb} are adjacent, so gate ${a}-${b} executes and the front advances.`,
                codeLineNumber: 2,
                layout: "graph",
                meta: {
                    nodeCount,
                    gateIndex: pointer,
                    executed: executed.length,
                    swaps,
                    mapping: mapping.slice(),
                    executedPair: [a, b],
                    cost: 0,
                },
            };
            step += 1;
            continue;
        }

        let bestEdge: [number, number] = coupling[0] ?? [0, 1];
        let bestCost = Infinity;
        for (const edge of coupling) {
            const cost = scoreSwap(edge, pointer);
            if (cost < bestCost - 1e-12) {
                bestCost = cost;
                bestEdge = edge;
            }
        }
        const invBefore = inverseOf(mapping, nodeCount);
        const scored = makeEntities(
            nodeCount,
            coupling,
            invBefore,
            [bestEdge[0], bestEdge[1]],
            bestEdge,
        );
        yield {
            stepNumber: step,
            entities: scored.entities,
            edges: scored.edges,
            description: `No adjacency yet; the best coupling-edge swap is ${bestEdge[0]}-${bestEdge[1]} with weighted front cost ${bestCost.toFixed(3)}.`,
            codeLineNumber: 3,
            layout: "graph",
            meta: {
                nodeCount,
                gateIndex: pointer,
                executed: executed.length,
                swaps,
                mapping: mapping.slice(),
                swapEdge: [bestEdge[0], bestEdge[1]],
                cost: bestCost,
            },
        };
        step += 1;

        const logicalU = invBefore[bestEdge[0]] ?? -1;
        const logicalV = invBefore[bestEdge[1]] ?? -1;
        if (logicalU >= 0) (mapping as number[])[logicalU] = bestEdge[1];
        if (logicalV >= 0) (mapping as number[])[logicalV] = bestEdge[0];
        swaps += 1;
        const invAfter = inverseOf(mapping, nodeCount);
        const applied = makeEntities(
            nodeCount,
            coupling,
            invAfter,
            [bestEdge[0], bestEdge[1]],
            bestEdge,
        );
        yield {
            stepNumber: step,
            entities: applied.entities,
            edges: applied.edges,
            description: `Swap the logical qubits on physical ${bestEdge[0]} and ${bestEdge[1]}, updating the mapping.`,
            codeLineNumber: 4,
            layout: "graph",
            meta: {
                nodeCount,
                gateIndex: pointer,
                executed: executed.length,
                swaps,
                mapping: mapping.slice(),
                swapEdge: [bestEdge[0], bestEdge[1]],
                cost: bestCost,
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: applied.entities,
            edges: applied.edges,
            description: `Record the inserted SWAP and retry gate ${a}-${b} at the next front position.`,
            codeLineNumber: 5,
            layout: "graph",
            meta: {
                nodeCount,
                gateIndex: pointer,
                executed: executed.length,
                swaps,
                mapping: mapping.slice(),
                insertedSwap: [bestEdge[0], bestEdge[1]],
                cost: bestCost,
            },
        };
        step += 1;
    }

    const invFinal = inverseOf(mapping, nodeCount);
    const finalFrame = makeEntities(nodeCount, coupling, invFinal, [], null);
    yield {
        stepNumber: step,
        entities: finalFrame.entities,
        edges: finalFrame.edges,
        description: `Routing complete: ${executed.length} gate(s) executed after ${swaps} inserted SWAP(s).`,
        codeLineNumber: 6,
        layout: "graph",
        meta: {
            nodeCount,
            gateIndex: pointer,
            executed: executed.length,
            swaps,
            mapping: mapping.slice(),
            history: executed.map((gate) => [gate[0], gate[1]]),
            complete: pointer === circuit.length,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Real quantum chips only couple certain pairs of qubits, but a circuit can ask any two logical qubits to interact. Swapping the contents of neighboring physical qubits changes who sits next to whom. SABRE keeps a short list of the gates coming up, scores every possible swap by how much shorter those gates would become, and takes the best one. A decay factor makes the very next gate count more than the ones after it.",
        invariants: [
            "The mapping is always a permutation of logical qubits onto physical qubits.",
            "A two-qubit gate is executed only when its physical qubits are coupled.",
            "The routed gate sequence preserves the order of the original circuit.",
            "Each inserted swap exchanges exactly the contents of one coupling edge.",
        ],
        correctness:
            "The loop maintains the invariant that every gate before the pointer has been executed and every gate after it is untouched. If the front gate is already adjacent it is executed and the pointer advances. Otherwise some coupling edge swap is applied, which is a legal reversible operation on the mapping, and the front gate is retried. Since a connected coupling graph lets any permutation be reached by edge swaps, and the score never rejects an improving swap forever, the pointer strictly advances within a bounded number of swaps for each gate. The guard only protects against a pathological disconnected input, which is reported by complete being false.",
        complexityRationale:
            "Building the distance matrix is O(P^3) with Floyd-Warshall. Each swap decision tries E edges and, for each, scores F front gates, so O(E F) work per insertion. The mapping and inverse cost O(P) to rebuild, and the distance matrix is the dominant O(P^2) storage.",
        uses: [
            "Compiling quantum circuits onto devices with limited connectivity",
            "Inserting swaps in superconducting and trapped-ion architectures",
            "A benchmark for routing heuristics before hardware-aware scheduling",
        ],
        references: [
            "Li, Ding, and Xie, Tackling the Qubit Mapping Problem for NISQ-Era Quantum Devices, 2019",
            "Cowtan, Dilkes, Duncan, Krajenbrink, Lahav, Simmons, and Sivarajah, On the Qubit Routing Problem, 2019",
            "Nielsen and Chuang, Quantum Computation and Quantum Information (2010), Section 4.5",
        ],
        workedExample:
            "On a line 0-1-2-3 the gate 0-3 is far apart. The front also contains 1-2, which is already adjacent. A swap on edge 1-2 would break that gate, while a swap on edge 2-3 brings logical 3 one step closer to logical 0. SABRE weighs both effects with the decay factor, applies the better swap, and repeats until 0 and 3 become neighbors.",
    },
    id: "sabre-routing",
    name: "SABRE Qubit Routing",
    category: "quantum",
    complexity: { time: "O(E F) per swap", space: "O(P^2)" },
    defaultInput: { lookahead: 3, decay: 0.6 },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize the trivial mapping and the coupling distance matrix",
        "take the first unresolved gate and the next few gates as the front",
        "if the front gate's qubits are adjacent, execute it and advance",
        "otherwise score every coupling-edge swap by the weighted front distances",
        "pick the lowest-scoring swap and update the mapping",
        "insert the swap into the routed circuit and retry the gate",
        "done: every gate executed on adjacent physical qubits",
    ],
};

export default module;
