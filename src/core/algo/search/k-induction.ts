/**
 * k-induction.ts – k-Induction for Safety Properties
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Proves or refutes a safety property of a finite transition system. The base
 * case searches every path of at most k steps from an initial state for a
 * violation. The inductive step assumes k consecutive good states and checks
 * that the next state is good too; if that holds, every reachable state is
 * good. When the base case finds a violation it reports the path, and when
 * induction fails the bound k must be raised.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(|S|^(k+1)) worst case for path exploration, far less with sharing
 *   Space: O(number of explored path nodes)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The state being expanded is YELLOW (comparing).
 *   - A violating state is RED (error); proven states turn GREEN (sorted).
 *   - The unrolled path tree grows one level per step.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Sound: a proof means no reachable violation exists.
 *   - Incomplete: failure to prove does not imply a violation.
 *   - Larger k proves more properties but costs exponentially more.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface InductionTask {
    states: number[];
    initial: number[];
    transitions: Array<[number, number]>;
    bad: number[];
    k: number;
}

interface NodeInfo {
    parent: string;
    label: string;
}

function makeEntities(
    nodes: Map<string, NodeInfo>,
    states: Map<string, EntityState>,
): VisualEntity[] {
    return [...nodes.entries()].map(([path, info]) => ({
        id: `node-${path}`,
        type: "node" as const,
        label: info.label,
        value: path,
        state: states.get(path) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { parentId: info.parent },
    }));
}

function pathStates(path: string, nodes: Map<string, NodeInfo>): number[] {
    const out: number[] = [];
    let cursor: string | undefined = path;
    while (cursor && cursor !== "root") {
        const info = nodes.get(cursor);
        if (!info) break;
        out.push(Number(info.label.split("@")[0]));
        cursor = info.parent;
    }
    return out.reverse();
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<InductionTask> | null) ?? {};
    const states: number[] =
        Array.isArray(task.states) && task.states.length > 0
            ? task.states.map(Number)
            : [0, 1, 2, 3, 4, 5, 6, 7];
    const initial: number[] =
        Array.isArray(task.initial) && task.initial.length > 0 ? task.initial.map(Number) : [0];
    const transitions: Array<[number, number]> =
        Array.isArray(task.transitions) && task.transitions.length > 0
            ? task.transitions.map((edge) => [Number(edge[0]), Number(edge[1])] as [number, number])
            : [
                  [0, 1],
                  [0, 2],
                  [1, 3],
                  [2, 3],
                  [3, 4],
                  [4, 5],
                  [5, 1],
                  [5, 6],
              ];
    const bad = new Set<number>(
        Array.isArray(task.bad) && task.bad.length > 0 ? task.bad.map(Number) : [7],
    );
    const k = typeof task.k === "number" ? Math.max(1, Math.floor(task.k)) : 2;

    const successors = new Map<number, number[]>();
    for (const state of states) successors.set(state, []);
    for (const [from, to] of transitions) {
        const list = successors.get(from);
        if (list && !list.includes(to)) list.push(to);
    }
    const good = (state: number): boolean => !bad.has(state);

    const nodes = new Map<string, NodeInfo>();
    const nodeStates = new Map<string, EntityState>();
    let step = 0;
    let explored = 0;
    let counterexample: number[] = [];
    let proven = false;
    let exhausted = false;
    let phase = "base";

    const frame = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeEntities(nodes, nodeStates),
        edges: [],
        description,
        codeLineNumber,
        layout: "tree",
        meta: { k, proven, phase, explored, counterexample: [...counterexample], ...extra },
    });

    const addNode = (parent: string, label: string): string => {
        const path = `n${nodes.size}`;
        nodes.set(path, { parent, label });
        return path;
    };

    yield frame(`Checking a safety property with k-induction at k = ${k}.`, 0);

    let baseOk = true;
    function* base(
        state: number,
        depth: number,
        parent: string,
    ): Generator<VisualFrame, void, unknown> {
        if (!baseOk) return;
        if (explored > 220) {
            exhausted = true;
            return;
        }
        explored += 1;
        const path = addNode(parent, `${state}@${depth}`);
        const ok = good(state);
        nodeStates.set(path, ok ? "comparing" : "error");
        yield frame(`Base case: reached state ${state} at depth ${depth}.`, 1, { state, depth });
        yield frame(
            ok ? `State ${state} satisfies the property.` : `State ${state} violates the property.`,
            2,
            { state, depth },
        );
        if (!ok) {
            baseOk = false;
            counterexample = pathStates(path, nodes);
            return;
        }
        if (depth >= k) return;
        for (const next of successors.get(state) ?? []) {
            if (!baseOk) return;
            yield* base(next, depth + 1, path);
        }
    }

    for (const start of initial) {
        if (!baseOk) break;
        yield* base(start, 0, "root");
    }

    let inductiveOk = true;
    if (baseOk) {
        phase = "inductive";
        yield frame(
            `Base case passed up to depth ${k}; now assume ${k} consecutive good states.`,
            3,
        );
        function* inductive(
            state: number,
            depth: number,
            parent: string,
        ): Generator<VisualFrame, void, unknown> {
            if (!inductiveOk) return;
            if (explored > 500) {
                exhausted = true;
                return;
            }
            explored += 1;
            const path = addNode(parent, `${state}@${depth}`);
            nodeStates.set(path, "comparing");
            yield frame(`Assume state ${state} at depth ${depth} is good.`, 4, { state, depth });
            if (depth >= k - 1) {
                for (const next of successors.get(state) ?? []) {
                    const child = addNode(path, `${next}@${depth + 1}`);
                    const ok = good(next);
                    nodeStates.set(child, ok ? "sorted" : "error");
                    yield frame(
                        ok
                            ? `Extension ${next} at depth ${depth + 1} stays good.`
                            : `Extension ${next} at depth ${depth + 1} breaks the property.`,
                        5,
                        { state: next, depth: depth + 1 },
                    );
                    if (!ok) inductiveOk = false;
                }
                return;
            }
            for (const next of successors.get(state) ?? []) {
                if (!good(next)) continue;
                yield* inductive(next, depth + 1, path);
            }
        }
        for (const state of states) {
            if (!inductiveOk) break;
            if (explored > 500) {
                exhausted = true;
                break;
            }
            if (good(state)) yield* inductive(state, 0, "root");
        }
    }

    proven = baseOk && inductiveOk && !exhausted;
    phase = "done";
    yield frame(
        proven
            ? `Decision: base and induction both hold at k = ${k}, so the property is proven.`
            : exhausted
              ? `Decision: the exploration budget ran out at k = ${k}; the result is undecided.`
              : `Decision: k-induction does not prove the property at k = ${k}.`,
        6,
    );
    yield frame(
        proven
            ? "Done: no reachable state violates the property."
            : counterexample.length > 0
              ? `Done: counterexample ${counterexample.join(" → ")}.`
              : "Done: induction failed for this bound; increase k to try again.",
        7,
    );
}

const module: AlgorithmModule = {
    id: "k-induction",
    name: "k-Induction",
    category: "searching",
    complexity: { time: "O(|S|^(k+1)) worst case", space: "O(explored paths)" },
    defaultInput: {
        states: [0, 1, 2, 3, 4, 5, 6, 7],
        initial: [0],
        transitions: [
            [0, 1],
            [0, 2],
            [1, 3],
            [2, 3],
            [3, 4],
            [4, 5],
            [5, 1],
            [5, 6],
        ],
        bad: [7],
        k: 2,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "set up initial states, transitions, a safety property, and depth k",
        "base: explore paths from the initial states up to k steps",
        "check each reached state against the property and flag violations",
        "inductive: seed depth 0 with every state that satisfies the property",
        "extend paths one step at a time, keeping only property-satisfying states",
        "check whether any extension violates the property at depth k",
        "if base and inductive checks pass, report the property proven; else raise k",
        "done: report proven or the violating path",
    ],
    education: {
        intuition:
            "Bounded search can find a bug quickly but cannot prove its absence. Induction flips the argument: assume the property held for k steps and show it must hold for the next one. Combining both, a base case that covers the first k steps with an inductive step that covers everything after proves safety.",
        invariants: [
            "The base case explores only genuine paths starting at an initial state.",
            "The inductive step explores only paths whose first k states satisfy the property.",
            "A proven result means no reachable state can violate the property.",
        ],
        correctness:
            "If the inductive step holds, any reachable violating state has a shortest path; the first k states of that path are good by minimality, and the step rules out a bad successor. If the base case also holds, no violation occurs within the first k steps, so none occurs at all. A base-case failure is a real counterexample because every explored transition comes from the system.",
        complexityRationale:
            "The unrolled search has up to |S|^(k+1) path nodes in the worst case, one per sequence of States, though shared state values still produce separate path nodes. Memory stores the explored tree, which is why larger k is expensive.",
        uses: [
            "Hardware and protocol verification with bounded model checking",
            "Proving invariants of distributed algorithms",
            "Preprocessing tricky safety checks before a full model checker",
        ],
        references: [
            "Sheeran, Singh, and Stålmarck, Checking Safety Properties Using Induction and a SAT-Solver, 2000",
            "Biere et al., Bounded Model Checking, Handbook of Satisfiability",
            "Clarke, Grumberg, and Peled, Model Checking, 1999",
        ],
        workedExample:
            "With states 0 through 7, a transition cycle through 0 to 6, and state 7 bad but unreachable, k = 2 suffices: no path of length 2 reaches 7, and assuming two good states never forces a bad third. Adding the edge 6 → 7 makes 7 reachable at depth 6, so k = 2 misses it while k = 6 exposes the counterexample 0 → 2 → 3 → 4 → 5 → 6 → 7.",
    },
};

export default module;
