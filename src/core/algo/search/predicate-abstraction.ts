/**
 * predicate-abstraction.ts – Predicate Abstraction
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Predicate abstraction replaces an infinite (or very large) concrete state
 * space with a finite one: each abstract state is a truth vector over a chosen
 * set of predicates. The abstract transition relation is computed by asking,
 * for every concrete state that matches an abstract state, where its concrete
 * successors land. Exploring that graph gives an over-approximation of the
 * reachable concrete states, so an unreachable bad state proves safety while a
 * reachable one is only a candidate. This module builds the graph for a tiny
 * counter and reports every abstract state it reaches.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(|S| · |T| · |P|), |S| concrete states, |T| transitions, |P| predicates
 *   Space: O(2^|P|) abstract states
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The abstract state being expanded is YELLOW (comparing).
 *   - Abstract states already reached are PINK (visited).
 *   - The abstract image of a bad concrete state is RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Sound for safety: if no bad abstract state is reachable, no bad concrete
 *     state is reachable either.
 *   - Incomplete: a reachable bad abstract state may be spurious.
 *   - The abstraction is exact when the predicates separate every concrete
 *     state, as they do in this example.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

const CONCRETE_STATES = [0, 1, 2, 3];
const BAD_STATE = 3;

const PREDICATES: { label: string; test: (x: number) => boolean }[] = [
    { label: "x=0", test: (x) => x === 0 },
    { label: "x=1", test: (x) => x === 1 },
    { label: "x=2", test: (x) => x === 2 },
    { label: "x≥3", test: (x) => x >= 3 },
];

function successors(x: number): number[] {
    return x < 3 ? [x + 1] : [0];
}

function alpha(x: number): string {
    return PREDICATES.map((predicate) => (predicate.test(x) ? "1" : "0")).join("");
}

function labelOf(bits: string): string {
    const parts = PREDICATES.filter((_, index) => bits[index] === "1").map(
        (predicate) => predicate.label,
    );
    return parts.length > 0 ? parts.join(" & ") : "none";
}

const ABSTRACT_STATES = [...new Set(CONCRETE_STATES.map(alpha))].sort();

interface Edge {
    from: string;
    to: string;
}

function makeNodes(states: Map<string, EntityState>): VisualEntity[] {
    return ABSTRACT_STATES.map((bits) => ({
        id: `abs-${bits}`,
        type: "node" as const,
        label: labelOf(bits),
        value: bits,
        state: states.get(bits) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { bits },
    }));
}

function makeEdges(edges: Edge[], states: Map<string, EntityState> = new Map()): VisualEdge[] {
    return edges.map((edge) => ({
        id: `edge-${edge.from}-${edge.to}`,
        sourceId: `abs-${edge.from}`,
        targetId: `abs-${edge.to}`,
        label: "",
        state: states.get(`${edge.from}->${edge.to}`) ?? "unvisited",
        directed: true,
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const config = (input as { initial?: number } | null) ?? {};
    const initialConcrete =
        typeof config.initial === "number" && CONCRETE_STATES.includes(config.initial)
            ? config.initial
            : 0;
    const initial = alpha(initialConcrete);
    const bad = alpha(BAD_STATE);

    let step = 0;
    const visited = new Set<string>();
    const worklist: string[] = [];
    const edges: Edge[] = [];
    const edgeKeys = new Set<string>();

    const frame = (
        description: string,
        codeLineNumber: number,
        stateOverrides: Map<string, EntityState> = new Map(),
        edgeOverrides: Map<string, EntityState> = new Map(),
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const states = new Map<string, EntityState>();
        for (const bits of ABSTRACT_STATES) {
            if (bits === bad) states.set(bits, "error");
            else if (visited.has(bits)) states.set(bits, "visited");
            else states.set(bits, "unvisited");
        }
        for (const [bits, state] of stateOverrides) states.set(bits, state);
        return {
            stepNumber: step,
            entities: makeNodes(states),
            edges: makeEdges(edges, edgeOverrides),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                reachable: [...visited].sort(),
                badReachable: visited.has(bad),
                edges: edges.length,
                ...extra,
            },
        };
    };

    yield frame(
        `Predicates: ${PREDICATES.map((predicate) => predicate.label).join(", ")}; initial concrete state ${initialConcrete}.`,
        0,
    );
    step += 1;

    visited.add(initial);
    worklist.push(initial);
    yield frame(
        `Seed the worklist with the abstract initial state ${initial}.`,
        1,
        new Map([[initial, "highlight"]]),
    );
    step += 1;

    while (worklist.length > 0) {
        const current = worklist.shift()!;
        yield frame(`Pop ${current} and expand it.`, 2, new Map([[current, "comparing"]]));
        step += 1;

        const concretizations = CONCRETE_STATES.filter((state) => alpha(state) === current);
        yield frame(
            `Concrete states ${concretizations.length > 0 ? concretizations.join(", ") : "none"} satisfy ${current}.`,
            3,
            new Map([[current, "comparing"]]),
            new Map(),
            { concretizations: concretizations.length },
        );
        step += 1;

        for (const concrete of concretizations) {
            for (const next of successors(concrete)) {
                const target = alpha(next);
                yield frame(
                    `Concrete ${concrete} -> ${next}, which abstracts to ${target}.`,
                    4,
                    new Map([
                        [current, "comparing"],
                        [target, "highlight"],
                    ]),
                );
                step += 1;

                const key = `${current}->${target}`;
                if (!edgeKeys.has(key)) {
                    edgeKeys.add(key);
                    edges.push({ from: current, to: target });
                }
                yield frame(
                    `Record abstract edge ${current} -> ${target}.`,
                    5,
                    new Map([
                        [current, "comparing"],
                        [target, "highlight"],
                    ]),
                    new Map([[key, "path"]]),
                );
                step += 1;

                if (!visited.has(target)) {
                    visited.add(target);
                    worklist.push(target);
                    yield frame(
                        `${target} is new; add it to the worklist.`,
                        6,
                        new Map([[target, "highlight"]]),
                    );
                    step += 1;
                }
            }
        }
    }

    yield frame(
        `Done: ${visited.size} abstract state(s) reachable; bad state ${bad} is ${visited.has(bad) ? "reachable" : "unreachable"}.`,
        7,
        new Map([[bad, visited.has(bad) ? "error" : "unvisited"]]),
    );
}

const module: AlgorithmModule = {
    id: "predicate-abstraction",
    name: "Predicate Abstraction",
    category: "searching",
    complexity: { time: "O(|S|·|T|·|P|)", space: "O(2^|P|)" },
    defaultInput: { initial: 0 },
    visualType: "graph",
    run,
    pseudocode: [
        "start: predicates P, initial abstract state α(I)",
        "worklist ← [α(I)]; visited ← {α(I)}",
        "while worklist is not empty:",
        "  pop state s and find concrete states c with α(c) = s",
        "  for each concrete successor c' of c:",
        "    t ← α(c'); record the abstract edge s → t",
        "    if t is not visited: add t to worklist and visited",
        "done: report reachable abstract states and whether a bad state is reachable",
    ],
    education: {
        intuition:
            "A program can have astronomically many states, but most distinctions do not matter for a given property. Predicate abstraction keeps only the truth of a few chosen predicates, groups every concrete state with the same truth vector, and connects two groups when some concrete transition connects them. The resulting graph is small enough to explore exhaustively, and it over-approximates the real behavior.",
        invariants: [
            "Every concrete state maps to exactly one abstract state, its predicate truth vector.",
            "Every concrete transition is represented by an abstract edge between the images of its endpoints.",
            "The visited abstract states contain the images of all reachable concrete states.",
        ],
        correctness:
            "The abstract transition relation is the existential image of the concrete one, so by induction over path length every reachable concrete state has a reachable abstract image. If no abstract state satisfying the bad predicate is reachable, no bad concrete state can be reachable, which is the safety guarantee. The converse fails in general because an abstract path may mix transitions from different concrete states, producing a spurious counterexample.",
        complexityRationale:
            "There are at most 2^|P| abstract states. Expanding one state scans the concrete states that satisfy it and their transitions, so the total work is bounded by O(|S|·|T|·|P|) when the concretization and predicate evaluation are charged per transition. The graph uses O(2^|P|) space.",
        uses: [
            "Software model checking with CEGAR",
            "Proving assertions in device drivers and protocols",
            "Teaching the difference between soundness and completeness in abstraction",
        ],
        references: [
            "Graf and Saidi, Construction of Abstract State Graphs with PVS, CAV, 1997",
            "Ball, Podelski, and Rajamani, Boolean Programs: A Model and Process for Software Analysis, Technical Report, 2000",
            "Clarke, Grumberg, Jha, Lu, and Veith, Counterexample-Guided Abstraction Refinement, CAV, 2000",
        ],
        workedExample:
            "The counter x advances 0 -> 1 -> 2 -> 3 and wraps 3 -> 0, with predicates x=0, x=1, x=2, and x≥3. Each concrete state has a unique truth vector, so the abstract graph is the same four-state cycle. The bad abstract state x≥3 is reachable, matching the concrete fact that x = 3 is reached after three steps.",
    },
};

export default module;
