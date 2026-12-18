/**
 * ic3-pdr.ts – IC3 / Property-Directed Reachability
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * IC3 (also called PDR) proves that a finite-state system can never reach a bad
 * state, or finds a concrete path to one. It maintains a sequence of frames
 *
 *     Init = F0 ⊆ F1 ⊆ F2 ⊆ ... ⊆ Fk
 *
 * where each Fi over-approximates the states reachable in at most i steps and
 * every frame except the newest excludes the bad states. A frame is a set of
 * clauses. If Fk still contains a bad state, IC3 tries to reach it backward
 * through F(k-1), ..., F0:
 *
 *   - If the chain reaches an initial state, the path is a real counterexample.
 *   - If some state has no predecessor left, it is "blocked": IC3 generalizes a
 *     clause that excludes it and is inductive relative to the previous frame,
 *     then adds that clause to all frames up to the current one.
 *
 * When two consecutive frames become equal, the smaller one is closed under the
 * transition relation, so it is an inductive invariant containing Init and
 * excluding Bad. That proves safety. Because every blocked state is removed
 * from a finite set, the process terminates.
 *
 * This module runs IC3 on an explicit small transition system so every query is
 * a simple enumeration, but the frame-and-clause structure is the real one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  exponential in the worst case; each block removes states or finds a
 *          path, and the state space is finite
 *   Space: O(k * |states|) for the frames, plus the clause lists
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A grid with one row per frame F0 ... Fk and one column per state.
 *   - A filled cell means the state is still in that frame; an empty cell means
 *     a learned clause removed it.
 *   - Bad states are RED (error), the state being blocked is YELLOW
 *     (comparing), and a counterexample path is BLUE (path).
 *   - Meta reports k, the verdict, the number of blocked states, and the path.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Sound: SAFE is backed by an inductive invariant, UNSAFE by a real path.
 *   - Complete for finite systems: it terminates with a verdict.
 *   - Clause generalization is what makes it practical, not just correct.
 * ---------------------------------------------------------------------------
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Literal {
    v: number;
    pos: boolean;
}

interface BlockResult {
    unsafe: boolean;
    path?: number[];
    unknown?: boolean;
}

function stateList(value: unknown, fallback: number[], size: number): number[] {
    if (!Array.isArray(value)) return fallback.filter((state) => state >= 0 && state < size);
    const out = new Set<number>();
    for (const entry of value) {
        const state = Math.floor(Number(entry));
        if (Number.isFinite(state) && state >= 0 && state < size) out.add(state);
    }
    return [...out];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            variables?: number;
            init?: number[];
            bad?: number[];
            transitions?: Array<[number, number]>;
            maxSteps?: number;
        } | null) ?? {};
    const vars = Math.max(
        1,
        Math.min(5, Math.floor(typeof task.variables === "number" ? task.variables : 3)),
    );
    const size = 1 << vars;
    const init = stateList(task.init, [0], size);
    const bad = stateList(task.bad, [size - 1], size);
    const rawTransitions = Array.isArray(task.transitions)
        ? task.transitions
        : ([
              [0, 1],
              [0, 2],
              [1, 3],
              [2, 3],
              [3, 1],
              [3, 2],
          ] as Array<[number, number]>);
    const succ: number[][] = Array.from({ length: size }, () => []);
    const pred: number[][] = Array.from({ length: size }, () => []);
    for (const edge of rawTransitions) {
        if (!Array.isArray(edge) || edge.length < 2) continue;
        const u = Math.floor(Number(edge[0]));
        const v = Math.floor(Number(edge[1]));
        if (u < 0 || v < 0 || u >= size || v >= size) continue;
        if (!succ[u]!.includes(v)) succ[u]!.push(v);
        if (!pred[v]!.includes(u)) pred[v]!.push(u);
    }
    const maxSteps = Math.max(
        20,
        Math.min(2000, Math.floor(typeof task.maxSteps === "number" ? task.maxSteps : 400)),
    );
    const allStates = Array.from({ length: size }, (_, state) => state);

    const litTrue = (state: number, literal: Literal): boolean =>
        (((state >> literal.v) & 1) === 1) === literal.pos;
    const satClause = (state: number, clause: Literal[]): boolean =>
        clause.some((literal) => litTrue(state, literal));
    const satFrame = (state: number, clauses: Literal[][]): boolean =>
        clauses.every((clause) => satClause(state, clause));
    const showClause = (clause: Literal[]): string =>
        clause.length === 0
            ? "false"
            : clause.map((literal) => `${literal.pos ? "" : "¬"}x${literal.v}`).join(" ∨ ");

    const frameStates: Array<Set<number>> = [];
    const frameClauses: Array<Literal[][]> = [];
    frameStates[0] = new Set(init);
    frameStates[1] = new Set(allStates);
    frameClauses[1] = [];
    let k = 1;
    let step = 0;
    let visits = 0;
    let blocked = 0;
    let verdict = "UNKNOWN";
    let counterexample: number[] = [];
    let focus = -1;

    const snap = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const pathSet = new Set(counterexample);
        const entities: VisualEntity[] = [];
        for (let row = 0; row <= k; row += 1) {
            for (const state of allStates) {
                const present =
                    row === 0 ? init.includes(state) : Boolean(frameStates[row]?.has(state));
                let cellState: EntityState = present ? "visited" : "idle";
                if (bad.includes(state)) cellState = "error";
                if (state === focus) cellState = "comparing";
                if (pathSet.has(state)) cellState = "path";
                entities.push({
                    id: `cell-${row}-${state}`,
                    type: "cell" as const,
                    label: `${state}`,
                    value: state,
                    state: cellState,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col: state, frame: row, present, bad: bad.includes(state) },
                });
            }
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                k,
                verdict,
                blocked,
                clauses: frameClauses.reduce((total, clauses) => total + (clauses?.length ?? 0), 0),
                path: [...counterexample],
                init,
                bad,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield snap("Initialize F0 with the initial states and F1 with all states.", 0, {
        states: size,
    });

    const addClause = (clause: Literal[], level: number): void => {
        for (let j = 1; j <= level; j += 1) {
            frameClauses[j]!.push(clause);
            const states = frameStates[j] as Set<number>;
            for (const state of [...states]) if (!satClause(state, clause)) states.delete(state);
        }
    };

    const inductive = (clause: Literal[], level: number): boolean => {
        for (const state of frameStates[level] as Set<number>) {
            if (!satClause(state, clause)) continue;
            for (const next of succ[state] as number[]) if (!satClause(next, clause)) return false;
        }
        return true;
    };

    const generalize = (state: number, level: number): Literal[] => {
        let clause: Literal[] = [];
        for (let v = 0; v < vars; v += 1) clause.push({ v, pos: ((state >> v) & 1) === 0 });
        let improved = true;
        while (improved) {
            improved = false;
            for (let index = 0; index < clause.length; index += 1) {
                const candidate = clause.filter((_, position) => position !== index);
                const keepsInit = init.every((initial) => satClause(initial, candidate));
                if (keepsInit && inductive(candidate, level)) {
                    clause = candidate;
                    improved = true;
                    break;
                }
            }
        }
        return clause;
    };

    const block = function* (
        state: number,
        level: number,
    ): Generator<VisualFrame, BlockResult, unknown> {
        visits += 1;
        if (visits > maxSteps) return { unsafe: false, unknown: true };
        if (level === 0) {
            return { unsafe: true, path: [state] };
        }
        focus = state;
        yield snap(`Search backward from state ${state} through F${level - 1}.`, 2, {
            level,
            state,
        });

        const predecessor = (pred[state] as number[]).find((candidate) =>
            frameStates[level - 1]?.has(candidate),
        );
        if (predecessor === undefined) {
            yield snap(
                `No predecessor of state ${state} is left in F${level - 1}: the chain cannot reach Init.`,
                3,
                { level, state },
            );
            yield snap(`Generalize a clause that excludes state ${state}.`, 4, { level, state });
            const clause = generalize(state, level - 1);
            yield snap(`Drop literals while the clause stays inductive and keeps Init inside.`, 5, {
                level,
                clause: showClause(clause),
                width: clause.length,
            });
            yield snap(`Add ${showClause(clause)} to frames F1 ... F${level}.`, 6, {
                level,
                clause: showClause(clause),
            });
            addClause(clause, level);
            blocked += 1;
            focus = -1;
            return { unsafe: false };
        }

        yield snap(`Predecessor ${predecessor} lies in F${level - 1}; block it first.`, 4, {
            level,
            state,
            predecessor,
        });
        const result = yield* block(predecessor, level - 1);
        if (result.unsafe) {
            return { unsafe: true, path: [...(result.path ?? []), state] };
        }
        if (result.unknown) return result;
        return yield* block(state, level);
    };

    let steps = 0;
    while (steps < maxSteps) {
        steps += 1;
        yield snap(`Check the newest frame F${k} for a bad state.`, 1, { level: k });

        const badState = bad.find((state) => frameStates[k]?.has(state));
        if (badState !== undefined) {
            if (init.includes(badState)) {
                verdict = "UNSAFE";
                counterexample = [badState];
                focus = -1;
                yield snap(
                    `State ${badState} is both initial and bad: it is reachable in zero steps.`,
                    3,
                    { pathLength: 1 },
                );
                break;
            }
            const result = yield* block(badState, k);
            if (result.unsafe) {
                verdict = "UNSAFE";
                counterexample = result.path ?? [];
                focus = -1;
                yield snap(`The backward chain reaches Init: state ${badState} is reachable.`, 3, {
                    pathLength: counterexample.length,
                });
                break;
            }
            if (result.unknown) {
                verdict = "UNKNOWN";
                focus = -1;
                yield snap("The step budget ran out before a verdict.", 3, { exhausted: true });
                break;
            }
            continue;
        }

        yield snap(`F${k} has no bad state; check whether F${k} ⊆ F${k - 1}.`, 7, { level: k });
        let subset = true;
        for (const state of frameStates[k] as Set<number>) {
            if (!frameStates[k - 1]?.has(state)) {
                subset = false;
                break;
            }
        }
        if (subset) {
            verdict = "SAFE";
            yield snap(`F${k} ⊆ F${k - 1}: F${k - 1} is an inductive invariant excluding Bad.`, 8, {
                level: k,
            });
            break;
        }
        k += 1;
        frameStates[k] = new Set(allStates);
        frameClauses[k] = [];
        yield snap(`Frames differ; open frame F${k} and continue.`, 9, { level: k });
    }

    if (verdict === "UNKNOWN" && steps >= maxSteps) {
        yield snap("The step budget ran out before a verdict.", 3, { exhausted: true });
    }

    yield snap(
        verdict === "SAFE"
            ? "Done: SAFE, the bad states are unreachable."
            : verdict === "UNSAFE"
              ? `Done: UNSAFE, path ${counterexample.join(" -> ")}.`
              : "Done: UNKNOWN within the step budget.",
        10,
        { final: true },
    );
}

const module: AlgorithmModule = {
    id: "ic3-pdr",
    name: "IC3 (PDR)",
    category: "searching",
    complexity: { time: "exponential worst case", space: "O(k · |states|)" },
    defaultInput: {
        variables: 3,
        init: [0],
        bad: [7],
        transitions: [
            [0, 1],
            [0, 2],
            [1, 3],
            [2, 3],
            [3, 1],
            [3, 2],
        ],
        maxSteps: 400,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize F0 = Init and F1 = all states",
        "repeat: look for a bad state in the newest frame Fk",
        "if one exists, search backward from it through F(k-1) ... F0",
        "decide: if the backward chain reaches Init, report UNSAFE with the path",
        "otherwise take the earliest state with no predecessor and generalize a clause",
        "drop literals one at a time while the clause stays inductive and keeps Init inside",
        "add the surviving clause to every frame up to the current level",
        "after blocking, check whether Fk ⊆ F(k-1) (a fixpoint)",
        "decide: if it is, report SAFE with F(k-1) as an inductive invariant",
        "otherwise add a new frame and repeat",
        "done: report the verdict",
    ],
    education: {
        intuition:
            "Model checking by unrolling explodes with the number of steps. IC3 instead keeps a ladder of over-approximations: F0 is exactly the initial states, and Fi is everything reachable in i steps or fewer, described by a growing conjunction of clauses. When a bad state appears too high on the ladder, the algorithm tries to trace it back to an initial state. If that fails because some state has no predecessor, the state is blocked with a clause that is proved inductive relative to the frame below. Ladder rungs that become equal certify safety without ever unrolling the whole state space.",
        invariants: [
            "F0 is exactly Init and F(i-1) ⊆ Fi for every i.",
            "Every Fi is an over-approximation of the states reachable in at most i steps.",
            "Every clause added to Fi is inductive relative to F(i-1): F(i-1) ∧ c ∧ T ⇒ c'.",
            "For i < k, Fi contains no bad state.",
        ],
        correctness:
            "The frame invariant is maintained by construction: init states satisfy every accepted clause, and clauses are only added when the previous frame proves them inductive. If IC3 reports SAFE because Fk ⊆ F(k-1), then F(k-1) is closed under the transition relation (any successor of a state satisfying the frame clauses must satisfy them), contains Init, and excludes Bad, so no bad state is reachable. If it reports UNSAFE, the recursive blocking returned a chain of states linked by real transitions from an initial state to a bad state, so the path is a genuine counterexample. Clause generalization only removes literals while preserving inductiveness and the init invariant, so it cannot turn a sound clause into an unsound one.",
        complexityRationale:
            "The state space is finite, and every successful block either removes at least one state from the current frame or shortens the path, so the loop cannot run forever without a verdict. In the worst case IC3 can still be exponential, like any complete model checker, but it avoids enumerating all reachable states: it only explores the neighborhood of the bad states. Frames store a set of states per level, giving O(k · |states|) space, and each clause check scans the current frame and its successors.",
        uses: [
            "Hardware and protocol verification",
            "Proving unreachability of assertions in software models",
            "Finding short counterexamples in finite-state systems",
            "The engine inside industrial property checkers",
        ],
        references: [
            "A. R. Bradley, SAT-Based Model Checking without Unrolling, VMCAI, 2011",
            "N. Eén and N. Sörensson, An Extensible SAT-solver, SAT, 2003",
            "A. R. Bradley, Understanding IC3, SAT, 2012",
        ],
        workedExample:
            "In the default three-bit system, F1 starts as all eight states and 7 is bad. Since 7 has no predecessor, IC3 generalizes the clause ¬x0 (every successor of the initial state has x0 = 0) and adds it to F1. F1 is now {0,1,2,3}, which is not a subset of F0 = {0}, so a new frame F2 opens. Blocking 7 again adds the same clause to F2, making F2 equal to F1. The fixpoint proves that {0,1,2,3} is inductive and excludes 7, so the verdict is SAFE.",
    },
};

export default module;
