/**
 * houdini-invariant-inference.ts - Houdini Invariant Inference
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Houdini searches for an inductive invariant that is a conjunction of
 * supplied candidate predicates. It starts with every candidate that holds in
 * the initial state, computes the set of states satisfying all of them, and
 * looks for a transition from that set to a state that breaks some candidate.
 * A candidate with such a counterexample is discarded. Discarding a candidate
 * can only enlarge the state set, so the process repeats until a pass removes
 * nothing. What remains is inductive by construction; if it also implies the
 * property, the property is proved.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m^2 * e) for m candidates and e transitions in the naive fixpoint
 *   Space: O(n + m) for the state sets and candidate bit sets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - States inside the current invariant are BLUE (visited).
 *   - The initial state is PINK (highlight).
 *   - States violating the property are RED (error).
 *   - The witness transition is YELLOW: source ACTIVE, target COMPARING.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Sound: a reported invariant really is inductive and really implies the
 *     property.
 *   - Incomplete: failure only means no conjunction of the given candidates
 *     works, not that the property is false.
 *   - Terminates because candidates are only ever removed.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface HoudiniTask {
    states?: number;
    transitions?: number[][];
    init?: number;
    property?: number[];
    candidates?: number[][];
}

const DEFAULT_TASK: HoudiniTask = {
    states: 6,
    transitions: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
        [4, 4],
    ],
    init: 0,
    property: [0, 1, 2, 3, 4],
    candidates: [
        [0, 1, 2, 3, 4],
        [0, 1, 2, 3],
        [0, 1, 2, 3, 4, 5],
        [0, 2, 4],
    ],
};

/** Build one node per state; positions are filled in by the graph layout. */
function makeNodes(count: number, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return Array.from({ length: count }, (_, index) => ({
        id: `node-s${index}`,
        type: "node" as const,
        label: `s${index}`,
        value: index,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** Build the directed edges of the transition graph. */
function makeEdges(
    transitions: Array<[number, number]>,
    witness: [number, number] | null = null,
): VisualEdge[] {
    return transitions.map(([from, to]) => ({
        id: `edge-${from}-${to}`,
        sourceId: `node-s${from}`,
        targetId: `node-s${to}`,
        label: "",
        state: witness && witness[0] === from && witness[1] === to ? "comparing" : "idle",
        directed: true,
    }));
}

/**
 * The Houdini generator.
 *
 * @param input The transition system and the candidate predicates.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HoudiniTask | null) ?? DEFAULT_TASK;
    const stateCount =
        typeof task.states === "number" && task.states >= 1 ? Math.floor(task.states) : 6;
    const rawTransitions = Array.isArray(task.transitions)
        ? task.transitions
        : (DEFAULT_TASK.transitions as number[][]);
    const transitions: Array<[number, number]> = rawTransitions
        .filter(
            (edge) =>
                Array.isArray(edge) &&
                edge.length >= 2 &&
                edge[0]! >= 0 &&
                edge[0]! < stateCount &&
                edge[1]! >= 0 &&
                edge[1]! < stateCount,
        )
        .map((edge) => [edge[0] as number, edge[1] as number]);
    const init =
        typeof task.init === "number" && task.init >= 0 && task.init < stateCount
            ? Math.floor(task.init)
            : 0;
    const property = new Set<number>(
        (Array.isArray(task.property) ? task.property : (DEFAULT_TASK.property as number[])).filter(
            (state) => state >= 0 && state < stateCount,
        ),
    );
    const rawCandidates = Array.isArray(task.candidates)
        ? task.candidates
        : (DEFAULT_TASK.candidates as number[][]);

    let step = 0;

    // Keep only candidates that hold in the initial state.
    const candidates = rawCandidates
        .map((set, index) => ({
            name: `c${index}`,
            states: new Set<number>(set.filter((state) => state >= 0 && state < stateCount)),
        }))
        .filter((candidate) => candidate.states.has(init));
    let remaining = candidates.slice();
    let proven = false;

    const intersection = (): Set<number> => {
        const result = new Set<number>();
        for (let state = 0; state < stateCount; state += 1) {
            if (remaining.every((candidate) => candidate.states.has(state))) {
                result.add(state);
            }
        }
        return result;
    };

    const frame = (
        invariant: Set<number>,
        edges: VisualEdge[],
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | string[]> = {},
        overrides: Map<number, EntityState> = new Map(),
    ): VisualFrame => {
        const states = new Map<number, EntityState>();
        for (let state = 0; state < stateCount; state += 1) {
            const override = overrides.get(state);
            if (override) {
                states.set(state, override);
            } else if (!property.has(state)) {
                states.set(state, "error");
            } else if (invariant.has(state)) {
                states.set(state, "visited");
            } else {
                states.set(state, "idle");
            }
        }
        if (init < stateCount) {
            states.set(init, overrides.get(init) ?? "highlight");
        }
        return {
            stepNumber: step,
            entities: makeNodes(stateCount, states),
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                invariant: [...invariant].sort((a, b) => a - b),
                candidates: remaining.map((candidate) => candidate.name),
                proven,
                ...extra,
            },
        };
    };

    yield frame(
        intersection(),
        makeEdges(transitions),
        `Houdini starts with ${remaining.length} candidate(s) that hold at s${init}.`,
        0,
        {
            candidates: remaining.map((candidate) => candidate.name),
        },
    );
    step += 1;

    let pass = 0;
    let changed = true;
    while (changed) {
        changed = false;
        pass += 1;
        const current = intersection();

        yield frame(
            current,
            makeEdges(transitions),
            `Pass ${pass}: the current invariant covers ${current.size} state(s).`,
            1,
            {
                pass,
            },
        );
        step += 1;

        for (const candidate of [...remaining]) {
            let witness: [number, number] | null = null;
            for (const [from, to] of transitions) {
                if (current.has(from) && candidate.states.has(from) && !candidate.states.has(to)) {
                    witness = [from, to];
                    break;
                }
            }
            if (!witness) {
                continue;
            }

            yield frame(
                current,
                makeEdges(transitions, witness),
                `Witness for ${candidate.name}: s${witness[0]} satisfies it but successor s${witness[1]} does not.`,
                2,
                { candidate: candidate.name },
                new Map<number, EntityState>([
                    [witness[0], "active"],
                    [witness[1], "comparing"],
                ]),
            );
            step += 1;

            yield frame(
                current,
                makeEdges(transitions, witness),
                `${candidate.name} is not preserved by the transition s${witness[0]} -> s${witness[1]}.`,
                3,
                { candidate: candidate.name },
                new Map<number, EntityState>([[witness[1], "comparing"]]),
            );
            step += 1;

            remaining = remaining.filter((entry) => entry.name !== candidate.name);
            changed = true;

            yield frame(
                intersection(),
                makeEdges(transitions),
                `${candidate.name} removed - the invariant may only grow from here.`,
                4,
                { removed: candidate.name },
            );
            step += 1;
        }

        if (changed) {
            yield frame(
                intersection(),
                makeEdges(transitions),
                `Pass ${pass} removed a predicate; recomputing the invariant.`,
                5,
                {
                    pass,
                },
            );
            step += 1;
        }
    }

    const finalInvariant = intersection();
    const impliesProperty = [...finalInvariant].every((state) => property.has(state));
    proven = impliesProperty;

    yield frame(
        finalInvariant,
        makeEdges(transitions),
        proven
            ? `Proved: the inductive invariant {${[...finalInvariant].sort((a, b) => a - b).join(", ")}} implies the property.`
            : `Not proved: the remaining invariant contains a state outside the property.`,
        6,
        { proven },
    );
}

/** The Houdini module, registered with the engine. */
const module: AlgorithmModule = {
    id: "houdini-invariant-inference",
    name: "Houdini Invariant Inference",
    category: "searching",
    complexity: { time: "O(m² · e)", space: "O(n + m)" },
    defaultInput: DEFAULT_TASK,
    visualType: "graph",
    run,
    pseudocode: [
        "C ← candidate predicates that hold in the initial state",
        "S ← states satisfying every predicate in C",
        "for each transition s → t with s in S:",
        "for each c in C with s in c and t not in c:",
        "remove c from C (a counterexample to c's inductiveness)",
        "if any predicate was removed: recompute S and repeat",
        "done: if S ⊆ property report S as an inductive invariant, otherwise report failure",
    ],
    education: {
        intuition:
            "You are handed a pile of guesses about what is always true. Keep every guess that survives a simple test: if a state satisfies all your guesses, its successors must too. Whenever a successor breaks a guess, throw that guess away. Removing a guess lets more states into the picture, so repeat until nothing changes. Whatever survives is a genuine inductive invariant.",
        invariants: [
            "Every candidate in C holds on the initial state.",
            "S is exactly the conjunction of the candidates still in C.",
            "When the loop ends, every transition out of S stays inside S, so S is inductive.",
        ],
        correctness:
            "At termination no transition leaves S while satisfying all of C, which is precisely the definition of S being inductive. Since every candidate held initially, the initial state is in S. Therefore S is an inductive invariant. If S is a subset of the property states, the property holds on every reachable state. If S escapes the property set, the candidate set was too weak and Houdini honestly reports failure rather than claiming a proof.",
        complexityRationale:
            "Each pass scans every candidate against every transition, O(m * e). A pass either removes at least one candidate or ends the loop, so there are at most m + 1 passes, giving O(m^2 * e) worst-case time. Storing the state set and the candidate sets needs O(n + m) space.",
        uses: [
            "Hardware and protocol verification with a library of candidate assertions",
            "Inferring loop invariants from templates in program analysis",
            "Sanity-checking a set of guessed invariants before a heavier prover runs",
        ],
        references: [
            "C. Flanagan and K. R. M. Leino, Houdini, an Annotation Assistant for ESC/Java, FME 2001",
            "A. Bradley, SAT-Based Model Checking without Unrolling (PDR), where Houdini-style generalization is a key subroutine",
        ],
        workedExample:
            "On the default five-state chain 0->1->2->3->4->4 with property {0..4}, the guess c3 = {0,2,4} dies because s0 is followed by s1, which is outside c3. Then c1 = {0,1,2,3} dies because s3 is followed by s4. The survivors describe exactly {0..4}, which proves the property.",
    },
};

export default module;
