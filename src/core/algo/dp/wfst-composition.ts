/**
 * wfst-composition.ts - Weighted Finite-State Transducer Composition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two weighted transducers compose when the output symbols of the first match
 * the input symbols of the second. The composed machine has states that are
 * pairs (q1, q2), an input alphabet from the first machine, an output alphabet
 * from the second, and arc weights equal to the sum of the matched weights.
 *
 * Epsilon (the empty string) needs a filter. A three-state filter lets an
 * epsilon-output arc of T1 wait for an epsilon-input arc of T2 (filter 1), or
 * the reverse (filter 2), and never allows both machines to take an epsilon
 * step at the same time. After the composed graph is built, a shortest-path
 * relaxation from the start pair gives the best weight to each final pair.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(|Q1| * |Q2| * |A1| * |A2|) to build, then O(V * E) to relax
 *   Space: O(V + E) for the composed graph
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Composed states are nodes labeled (q1, q2, filter).
 *   - Composed arcs are edges; the arc being added is active.
 *   - States reached by relaxation carry their best distance in metadata.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Arc {
    from: number;
    to: number;
    input: string;
    output: string;
    weight: number;
}

interface Wfst {
    states: number;
    start: number;
    finals: number[];
    arcs: Arc[];
}

interface ProductArc {
    from: string;
    to: string;
    input: string;
    output: string;
    weight: number;
}

type Input = { t1?: Wfst; t2?: Wfst };

const DEFAULT_T1: Wfst = {
    states: 3,
    start: 0,
    finals: [2],
    arcs: [
        { from: 0, to: 1, input: "a", output: "x", weight: 1 },
        { from: 1, to: 2, input: "b", output: "y", weight: 2 },
    ],
};

const DEFAULT_T2: Wfst = {
    states: 3,
    start: 0,
    finals: [2],
    arcs: [
        { from: 0, to: 1, input: "x", output: "p", weight: 1 },
        { from: 1, to: 2, input: "y", output: "q", weight: 3 },
    ],
};

function stateId(q1: number, q2: number, filter: number): string {
    return `state-${q1}-${q2}-${filter}`;
}

/** Keep the product construction small and drop malformed arcs. */
function capWfst(w: Wfst): Wfst {
    const states = Math.max(1, Math.min(10, Math.floor(Number(w.states)) || 1));
    return {
        ...w,
        states,
        start: Math.max(0, Math.min(states - 1, Math.floor(Number(w.start)) || 0)),
        finals: (Array.isArray(w.finals) ? w.finals : [])
            .filter((q) => Number.isInteger(q) && q >= 0 && q < states)
            .slice(0, 10),
        arcs: (Array.isArray(w.arcs) ? w.arcs : [])
            .filter((a): a is Arc => !!a && typeof a === "object")
            .slice(0, 10),
    };
}

function buildProductArcs(t1: Wfst, t2: Wfst): ProductArc[] {
    const arcs: ProductArc[] = [];
    for (const a1 of t1.arcs) {
        for (const a2 of t2.arcs) {
            if (a1.output !== "" && a1.output === a2.input) {
                arcs.push({
                    from: stateId(a1.from, a2.from, 0),
                    to: stateId(a1.to, a2.to, 0),
                    input: a1.input,
                    output: a2.output,
                    weight: a1.weight + a2.weight,
                });
            }
        }
    }
    for (const a1 of t1.arcs) {
        if (a1.output !== "") {
            continue;
        }
        for (let q2 = 0; q2 < t2.states; q2 += 1) {
            arcs.push({
                from: stateId(a1.from, q2, 0),
                to: stateId(a1.to, q2, 1),
                input: a1.input,
                output: "",
                weight: a1.weight,
            });
        }
    }
    for (const a2 of t2.arcs) {
        if (a2.input !== "") {
            continue;
        }
        for (let q1 = 0; q1 < t1.states; q1 += 1) {
            arcs.push({
                from: stateId(q1, a2.from, 0),
                to: stateId(q1, a2.to, 2),
                input: "",
                output: a2.output,
                weight: a2.weight,
            });
        }
    }
    for (const a2 of t2.arcs) {
        if (a2.input !== "") {
            continue;
        }
        for (let q1 = 0; q1 < t1.states; q1 += 1) {
            arcs.push({
                from: stateId(q1, a2.from, 1),
                to: stateId(q1, a2.to, 0),
                input: "",
                output: a2.output,
                weight: a2.weight,
            });
        }
    }
    for (const a1 of t1.arcs) {
        if (a1.output !== "") {
            continue;
        }
        for (let q2 = 0; q2 < t2.states; q2 += 1) {
            arcs.push({
                from: stateId(a1.from, q2, 2),
                to: stateId(a1.to, q2, 0),
                input: a1.input,
                output: "",
                weight: a1.weight,
            });
        }
    }
    return arcs;
}

function reachableStates(start: string, arcs: ProductArc[]): string[] {
    const seen = new Set<string>([start]);
    const queue = [start];
    while (queue.length > 0) {
        const current = queue.shift() as string;
        for (const arc of arcs) {
            if (arc.from === current && !seen.has(arc.to)) {
                seen.add(arc.to);
                queue.push(arc.to);
            }
        }
    }
    return [...seen].sort();
}

function parseState(id: string): [number, number, number] {
    const parts = id.split("-");
    return [Number(parts[1]), Number(parts[2]), Number(parts[3])];
}

function makeNodes(
    states: string[],
    distances: Map<string, number>,
    statesMap: Map<string, EntityState>,
): VisualEntity[] {
    return states.map((id, index) => {
        const [q1, q2, filter] = parseState(id);
        const distance = distances.get(id) ?? Infinity;
        return {
            id,
            type: "node" as const,
            label: `(${q1},${q2},${filter})`,
            value: Number.isFinite(distance) ? distance : "inf",
            state: statesMap.get(id) ?? "unvisited",
            x: 80 + (index % 4) * 130,
            y: 70 + Math.floor(index / 4) * 110,
            width: 0,
            height: 0,
            metadata: { q1, q2, filter, distance: Number.isFinite(distance) ? distance : -1 },
        };
    });
}

function makeEdges(arcs: ProductArc[], active: number, visible: string[]): VisualEdge[] {
    const ids = new Set(visible);
    const edges: VisualEdge[] = [];
    arcs.forEach((arc, index) => {
        if (!ids.has(arc.from) || !ids.has(arc.to)) {
            return;
        }
        edges.push({
            id: `arc-${index}`,
            sourceId: arc.from,
            targetId: arc.to,
            label: `${arc.input === "" ? "eps" : arc.input}:${arc.output === "" ? "eps" : arc.output}/${arc.weight}`,
            state: index === active ? "active" : index < active ? "visited" : "idle",
            directed: true,
        });
    });
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const t1 = capWfst(task.t1 ?? DEFAULT_T1);
    const t2 = capWfst(task.t2 ?? DEFAULT_T2);
    const start = stateId(t1.start, t2.start, 0);
    const product: ProductArc[] = [];
    const distances = new Map<string, number>([[start, 0]]);
    const stateStates = new Map<string, EntityState>([[start, "pivot"]]);
    let step = 0;

    yield {
        stepNumber: step++,
        entities: makeNodes([start], distances, stateStates),
        edges: [],
        description: `Compose transducers with ${t1.states} and ${t2.states} states; start at ${start}.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { start },
    };

    const allStates = new Set<string>([start]);
    for (let q1 = 0; q1 < t1.states; q1 += 1) {
        for (let q2 = 0; q2 < t2.states; q2 += 1) {
            for (let filter = 0; filter < 3; filter += 1) {
                allStates.add(stateId(q1, q2, filter));
            }
        }
    }

    yield {
        stepNumber: step++,
        entities: makeNodes([start], distances, stateStates),
        edges: [],
        description: "Product states are triples (q1, q2, filter) with filter in {0, 1, 2}.",
        codeLineNumber: 1,
        layout: "graph",
        meta: { productStates: allStates.size },
    };

    yield {
        stepNumber: step++,
        entities: makeNodes([start], distances, stateStates),
        edges: [],
        description: "Scan pairs of arcs, one from each transducer.",
        codeLineNumber: 2,
        layout: "graph",
        meta: { pairs: t1.arcs.length * t2.arcs.length },
    };

    const candidateArcs = buildProductArcs(t1, t2);
    for (let index = 0; index < candidateArcs.length; index += 1) {
        const arc = candidateArcs[index] as ProductArc;
        const before = reachableStates(start, product);
        yield {
            stepNumber: step++,
            entities: makeNodes(before, distances, stateStates),
            edges: makeEdges(product, -1, before),
            description: `Compatible move ${arc.input === "" ? "eps" : arc.input}:${arc.output === "" ? "eps" : arc.output} costs ${arc.weight}.`,
            codeLineNumber: 3,
            layout: "graph",
            meta: { from: arc.from, to: arc.to, weight: arc.weight },
        };
        product.push(arc);
        const after = reachableStates(start, product);
        yield {
            stepNumber: step++,
            entities: makeNodes(after, distances, stateStates),
            edges: makeEdges(product, index, after),
            description: `Add composed arc ${index} from ${arc.from} to ${arc.to}.`,
            codeLineNumber: 4,
            layout: "graph",
            meta: { arc: index, arcs: product.length },
        };
    }

    const finals = new Set<string>();
    const reachable = reachableStates(start, product);
    for (const id of reachable) {
        const [q1, q2, filter] = parseState(id);
        if (filter === 0 && t1.finals.includes(q1) && t2.finals.includes(q2)) {
            finals.add(id);
            stateStates.set(id, "sorted");
        }
    }

    yield {
        stepNumber: step++,
        entities: makeNodes(reachable, distances, stateStates),
        edges: makeEdges(product, -1, reachable),
        description: `Mark ${finals.size} final product state(s) where both components are final.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: { finals: [...finals] },
    };

    const nodes = reachable;
    for (let round = 0; round < Math.max(0, nodes.length - 1); round += 1) {
        const improved = new Map<string, EntityState>();
        for (const arc of product) {
            const fromDistance = distances.get(arc.from) ?? Infinity;
            if (!Number.isFinite(fromDistance)) {
                continue;
            }
            const candidate = fromDistance + arc.weight;
            if (candidate < (distances.get(arc.to) ?? Infinity) - 1e-12) {
                distances.set(arc.to, candidate);
                improved.set(arc.to, "active");
            }
        }
        yield {
            stepNumber: step++,
            entities: makeNodes(nodes, distances, improved),
            edges: makeEdges(product, -1, nodes),
            description: `Relaxation round ${round + 1}: ${improved.size} distance(s) improved.`,
            codeLineNumber: 6,
            layout: "graph",
            meta: {
                round: round + 1,
                improved: improved.size,
                distances: Object.fromEntries(
                    [...distances.entries()].filter(([, d]) => Number.isFinite(d)),
                ),
            },
        };
    }

    let best = Infinity;
    let bestFinal = "";
    for (const id of finals) {
        const d = distances.get(id) ?? Infinity;
        if (d < best) {
            best = d;
            bestFinal = id;
        }
    }

    const finalStates = new Map<string, EntityState>(stateStates);
    if (bestFinal) {
        finalStates.set(bestFinal, "path");
    }

    yield {
        stepNumber: step,
        entities: makeNodes(nodes, distances, finalStates),
        edges: makeEdges(product, -1, nodes),
        description: Number.isFinite(best)
            ? `Best final state ${bestFinal} has composed weight ${best}.`
            : "No final state is reachable, so the composed weight is infinite.",
        codeLineNumber: 7,
        layout: "graph",
        meta: { distance: Number.isFinite(best) ? best : -1, final: bestFinal },
    };
}

const module: AlgorithmModule = {
    id: "wfst-composition",
    name: "WFST Composition",
    category: "dynamic-programming",
    complexity: { time: "O(V·E)", space: "O(V + E)" },
    defaultInput: { t1: DEFAULT_T1, t2: DEFAULT_T2 },
    visualType: "graph",
    run,
    pseudocode: [
        "read T1 and T2 with start, final states, and arcs",
        "product state <- (q1, q2, filter) with filter in {0, 1, 2}",
        "for each pair of arcs a1 in T1 and a2 in T2",
        "  match output(a1) with input(a2), or take one epsilon at a time",
        "  add the composed arc with weight(a1) + weight(a2)",
        "mark (f1, f2, 0) final when f1 and f2 are final",
        "relax distances from the start for |Q|-1 rounds",
        "report the distance to the best final state",
    ],
    education: {
        intuition:
            "Composition is the transducer equivalent of function composition: the first machine turns one string into an intermediate string, and the second turns that intermediate string into the final output. Pairing a state of the first with a state of the second tracks both machines at once. Weights add because the cost of the combined path is the sum of the two parts.",
        invariants: [
            "Every composed arc consumes one input symbol of T1 and produces one output symbol of T2.",
            "The intermediate string produced by T1 is consumed by T2.",
            "Filter 1 and filter 2 never let both machines take an epsilon step at once.",
            "After r relaxation rounds, each distance is optimal among paths with at most r arcs.",
        ],
        correctness:
            "A path through T1 from its start to a final state maps an input string to an intermediate string, and a path through T2 maps that intermediate string to the output. Concatenating the two gives a path in the product machine with the summed weight. Conversely every product path projects onto such a pair of paths. The epsilon filter is the standard three-state construction that accepts exactly the synchronized epsilon sequences, so no spurious double-epsilon path is added. Bellman-Ford then computes the shortest distance because shortest paths can be chosen simple when there is no negative cycle.",
        complexityRationale:
            "There are at most |Q1|*|Q2|*3 product states. Each pair of arcs is examined once, giving O(|A1|*|A2|) candidate arcs, and relaxation runs up to |V|-1 rounds over E arcs, so the total is O(V*E) after construction. The product graph needs O(V + E) space.",
        uses: [
            "Speech recognition and text processing pipelines built from WFSTs",
            "Composing pronunciation, language, and acoustic models",
            "Weighted automata in string matching and transliteration",
            "A worked example of the epsilon filter in automata theory",
        ],
        references: [
            "Mohri, Pereira, and Riley, Speech Recognition with Weighted Finite-State Transducers, in Springer Handbook of Speech Processing (2008)",
            "Mohri, Weighted Automata Algorithms, in Handbook of Weighted Automata (2009)",
            "Hopcroft, Motwani, and Ullman, Introduction to Automata Theory, Languages, and Computation, Chapter 4",
        ],
        workedExample:
            "If T1 maps a to x with weight 1 and b to y with weight 2, and T2 maps x to p with weight 1 and y to q with weight 3, the composed path maps a to p and b to q with total weight 1 + 1 + 2 + 3 = 7.",
    },
};

export default module;
