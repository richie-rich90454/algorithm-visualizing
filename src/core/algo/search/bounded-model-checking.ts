/**
 * bounded-model-checking.ts – Bounded Model Checking
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Bounded model checking (BMC) asks whether a bad state is reachable within a
 * fixed number of steps k. It unrolls the transition relation into k+1 copies
 * of the state variables, constrains the first copy to the initial state and
 * each consecutive pair to one transition, then hands the resulting Boolean
 * formula to a SAT solver. A model is a concrete counterexample trace; an
 * UNSAT answer proves only that no violation exists within the bound.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k * |T|) clauses to build, plus SAT solving, which is
 *          NP-complete in the worst case
 *   Space: O(k * |S|) variables and O(k * |T|) clauses
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The time step being unrolled or checked is YELLOW (comparing).
 *   - A step whose bad-state check is unsatisfiable is PINK (visited).
 *   - The first bad state in a counterexample is RED (error).
 *   - The counterexample path turns GREEN (sorted) at the end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Sound: any reported trace really starts in the initial state and follows
 *     the transition relation.
 *   - Bounded: UNSAT at bound k says nothing about paths longer than k.
 *   - The encoding grows linearly in k, which is why BMC scales to deep bugs
 *     but not to unbounded proofs.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const BITS = 2;
const STATE_COUNT = 1 << BITS;
const INITIAL = 0;
const BAD = 3;
const TRANSITIONS: number[][] = [[1], [2], [3], [3]];
const DEFAULT_BOUND = 3;

type Clause = number[];

function bitVar(time: number, bit: number): number {
    return time * BITS + bit + 1;
}

function bitOf(state: number, bit: number): number {
    return (state >> bit) & 1;
}

function decode(model: number[], time: number): number {
    let state = 0;
    for (let bit = 0; bit < BITS; bit += 1) {
        if (model[bitVar(time, bit)] === 1) state |= 1 << bit;
    }
    return state;
}

function solve(clauses: Clause[], numVars: number): number[] | null {
    const assignment = new Array<number>(numVars + 1).fill(0);

    const propagate = (): boolean => {
        let changed = true;
        while (changed) {
            changed = false;
            for (const clause of clauses) {
                let satisfied = false;
                let unassigned = 0;
                let lastLiteral = 0;
                for (const literal of clause) {
                    const variable = Math.abs(literal);
                    const value = assignment[variable] ?? 0;
                    if (value === 0) {
                        unassigned += 1;
                        lastLiteral = literal;
                    } else if ((value === 1 && literal > 0) || (value === -1 && literal < 0)) {
                        satisfied = true;
                        break;
                    }
                }
                if (satisfied) continue;
                if (unassigned === 0) return false;
                if (unassigned === 1) {
                    assignment[Math.abs(lastLiteral)] = lastLiteral > 0 ? 1 : -1;
                    changed = true;
                }
            }
        }
        return true;
    };

    const search = (): boolean => {
        if (!propagate()) return false;
        let variable = 1;
        while (variable <= numVars && assignment[variable] !== 0) variable += 1;
        if (variable > numVars) return true;
        const saved = assignment.slice();
        assignment[variable] = 1;
        if (search()) return true;
        assignment.splice(0, assignment.length, ...saved);
        assignment[variable] = -1;
        if (search()) return true;
        assignment.splice(0, assignment.length, ...saved);
        return false;
    };

    if (!search()) return null;
    for (let variable = 1; variable <= numVars; variable += 1) {
        if (assignment[variable] === 0) assignment[variable] = 1;
    }
    return assignment;
}

function makeTimeline(
    bound: number,
    model: number[] | null,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return Array.from({ length: bound + 1 }, (_, time) => {
        const state = model ? decode(model, time) : null;
        return {
            id: `time-${time}`,
            type: "bar" as const,
            label: state === null ? `t=${time}` : `t=${time}:s${state}`,
            value: state === null ? time : state,
            state: states.get(time) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { time, state: state ?? -1 },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { bound?: number } | null) ?? {};
    const bound =
        typeof task.bound === "number" &&
        Number.isFinite(task.bound) &&
        task.bound >= 0 &&
        task.bound <= 5
            ? Math.floor(task.bound)
            : DEFAULT_BOUND;
    const times = bound + 1;
    const numVars = times * BITS;

    let step = 0;
    let clauses = 0;
    let satisfiable: boolean | null = null;
    let counterexampleDepth: number | null = null;
    let trace: string | null = null;

    const frame = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState>,
        model: number[] | null = null,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeTimeline(bound, model, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            bound,
            variables: numVars,
            clauses,
            satisfiable,
            counterexampleDepth,
            trace,
            ...extra,
        },
    });

    yield frame(
        `Bounded model checking with bound k=${bound} over ${STATE_COUNT} states; bad states are {${BAD}}.`,
        0,
        new Map(),
    );
    step += 1;

    const base: Clause[] = [];
    for (let bit = 0; bit < BITS; bit += 1) {
        const variable = bitVar(0, bit);
        base.push([bitOf(INITIAL, bit) === 0 ? -variable : variable]);
    }
    clauses = base.length;
    yield frame(
        `Asserting the initial state ${INITIAL} at time 0 with ${clauses} unit clause(s).`,
        1,
        new Map([[0, "highlight"]]),
    );
    step += 1;

    for (let time = 0; time < bound; time += 1) {
        for (let from = 0; from < STATE_COUNT; from += 1) {
            for (let to = 0; to < STATE_COUNT; to += 1) {
                if (TRANSITIONS[from]?.includes(to)) continue;
                const clause: Clause = [];
                for (let bit = 0; bit < BITS; bit += 1) {
                    clause.push(bitOf(from, bit) === 0 ? bitVar(time, bit) : -bitVar(time, bit));
                }
                for (let bit = 0; bit < BITS; bit += 1) {
                    clause.push(
                        bitOf(to, bit) === 0 ? bitVar(time + 1, bit) : -bitVar(time + 1, bit),
                    );
                }
                base.push(clause);
            }
        }
        clauses = base.length;
        yield frame(
            `Unrolled transition ${time} to ${time + 1}; the formula now has ${clauses} clauses.`,
            2,
            new Map([[time + 1, "comparing"]]),
        );
        step += 1;
    }

    for (let time = 0; time <= bound; time += 1) {
        yield frame(
            `Asserting the property at time ${time}: the state must not be ${BAD}.`,
            3,
            new Map([[time, "comparing"]]),
        );
        step += 1;

        const badUnits: Clause[] = [];
        for (let bit = 0; bit < BITS; bit += 1) {
            const variable = bitVar(time, bit);
            badUnits.push([bitOf(BAD, bit) === 0 ? -variable : variable]);
        }
        const checking = [...base, ...badUnits];
        yield frame(
            `Running the SAT solver on the unrolling plus the bad-state units for time ${time}.`,
            4,
            new Map([[time, "comparing"]]),
            null,
            { checkedClauses: checking.length },
        );
        step += 1;

        const model = solve(checking, numVars);
        if (!model) {
            yield frame(
                `No violation at time ${time}: the bad-state check is unsatisfiable.`,
                5,
                new Map([[time, "visited"]]),
                null,
                { depth: time },
            );
            step += 1;
            continue;
        }

        satisfiable = true;
        const states = Array.from({ length: times }, (_, index) => decode(model, index));
        const firstBad = states.findIndex((state) => state === BAD);
        counterexampleDepth = firstBad === -1 ? time : firstBad;
        trace = states.join(" -> ");
        yield frame(
            `Satisfiable at time ${time}: the model is a counterexample trace.`,
            6,
            new Map([[time, "error"]]),
            model,
            { depth: time },
        );
        step += 1;
        yield frame(
            `Scanning the model: the first bad state is ${BAD} at depth ${counterexampleDepth}.`,
            7,
            new Map(
                states.map(
                    (state, index) =>
                        [index, state === BAD ? "error" : "sorted"] as [number, EntityState],
                ),
            ),
            model,
            { depth: time },
        );
        step += 1;
        break;
    }

    if (satisfiable === null) {
        satisfiable = false;
        yield frame(
            `No bad state is reachable within ${bound} step(s); the system is safe up to this bound.`,
            8,
            new Map(
                Array.from(
                    { length: times },
                    (_, time) => [time, "visited"] as [number, EntityState],
                ),
            ),
            null,
        );
        return;
    }

    yield frame(
        `Done: counterexample ${trace} reaches the bad state at depth ${counterexampleDepth}.`,
        8,
        new Map(
            Array.from({ length: times }, (_, time) => [time, "sorted"] as [number, EntityState]),
        ),
        null,
    );
}

/** The Bounded Model Checking module, registered with the engine. */
const module: AlgorithmModule = {
    id: "bounded-model-checking",
    name: "Bounded Model Checking",
    category: "searching",
    complexity: { time: "O(k·|T|) + SAT", space: "O(k·|S|)" },
    defaultInput: { bound: 3 },
    visualType: "array",
    run,
    pseudocode: [
        "start: initial state I, transition relation T, bad states B, bound k",
        "create state variables s_0 … s_k and assert s_0 = I",
        "for t ← 0 to k-1: assert T(s_t, s_{t+1}) as clauses",
        "for t ← 0 to k: assert that s_t is not a bad state",
        "run the SAT solver on the unrolled formula",
        "if UNSAT: no bad state is reachable within k steps",
        "if SAT: read the model as a trace s_0, s_1, …, s_k",
        "scan the trace for the first bad state and report its depth",
        "done: report the counterexample or the bounded safety proof",
    ],
    education: {
        intuition:
            "A bug in a running system is a path from a legal start to a forbidden state. BMC guesses a path length k, writes down every state along the path as a Boolean variable, and asks a SAT solver whether some path of that length ends badly. A satisfying assignment is the bug report; an unsatisfiable answer says the bug needs more than k steps.",
        invariants: [
            "Every satisfying assignment of the unrolling is a legal path of length k from the initial state.",
            "The bad-state units are added only for the time step being checked, so each check is independent.",
            "Increasing k only adds variables and transition clauses; earlier checks remain embedded.",
        ],
        correctness:
            "The initial-state clauses pin s_0 to I, and the transition clauses forbid exactly the pairs that are not in T, so any model projects to a real execution. If the model also satisfies the bad-state units at time t, its prefix of length t is a genuine counterexample. Conversely, any real counterexample of length t extends to a model of the unrolling with those units, so a SAT answer exists exactly when such a path does. UNSAT is only a statement about paths up to the bound, because paths longer than k are not represented.",
        complexityRationale:
            "Each of the k transition steps contributes at most |S|^2 clauses of constant width, so the formula has O(k·|T|) clauses and O(k·|S|) variables. Building it is linear, but deciding satisfiability is NP-complete; the small unrolling here is handled by unit propagation plus branching.",
        uses: [
            "Finding deep counterexamples in hardware and protocol designs",
            "Generating test inputs that reach an error state",
            "Checking a safety property before attempting a full inductive proof",
        ],
        references: [
            "Biere, Cimatti, Clarke, and Zhu, Symbolic Model Checking without BDDs, TACAS, 1999",
            "Clarke, Grumberg, and Peled, Model Checking, MIT Press",
            "Marques-Silva and Sakallah, GRASP: A Search Algorithm for Propositional Satisfiability, IEEE Transactions on Computers, 1999",
        ],
        workedExample:
            "The two-bit system starts at 0 and moves 0 -> 1 -> 2 -> 3, where 3 is bad. With k=3 the unrolling has four state copies. The checks at times 0, 1, and 2 are unsatisfiable, while the check at time 3 is satisfied by 0 -> 1 -> 2 -> 3, so the counterexample depth is 3.",
    },
};

export default module;
