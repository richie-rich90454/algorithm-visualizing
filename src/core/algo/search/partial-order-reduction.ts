/**
 * partial-order-reduction.ts – Partial Order Reduction
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A concurrent system explodes into interleavings, but many of them differ
 * only in the order of independent actions and reach the same states. Partial
 * order reduction (POR) explores a representative subset: at each state it
 * picks an ample set of actions that is safe to run alone, and defers the
 * rest. The standard ample condition used here is simple: if some enabled
 * action is local to one process, explore only that process's actions; if all
 * enabled actions touch shared state, explore them all. The reduced state
 * space keeps every observable outcome of the full one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(|R| · |A|), R reduced states, A actions per state
 *   Space: O(|R|)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The state being expanded is YELLOW (comparing).
 *   - Explored transitions are PINK (path).
 *   - Deferred transitions are GRAY (unvisited).
 *   - Reached states turn GREEN (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Preserves all terminal values of the shared variable in this model.
 *   - Prunes only commuting (independent) interleavings.
 *   - The ample set must stay non-empty while actions remain enabled.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface MachineState {
    pcA: number;
    pcB: number;
    s: number;
}

interface Action {
    id: string;
    proc: "A" | "B";
    local: boolean;
    enabled: (state: MachineState) => boolean;
    apply: (state: MachineState) => MachineState;
}

const INITIAL: MachineState = { pcA: 0, pcB: 0, s: 0 };

const ACTIONS: Action[] = [
    {
        id: "a1",
        proc: "A",
        local: true,
        enabled: (state) => state.pcA === 0,
        apply: (state) => ({ ...state, pcA: 1 }),
    },
    {
        id: "a2",
        proc: "A",
        local: false,
        enabled: (state) => state.pcA === 1,
        apply: (state) => ({ ...state, pcA: 2, s: 1 }),
    },
    {
        id: "b1",
        proc: "B",
        local: true,
        enabled: (state) => state.pcB === 0,
        apply: (state) => ({ ...state, pcB: 1 }),
    },
    {
        id: "b2",
        proc: "B",
        local: false,
        enabled: (state) => state.pcB === 1,
        apply: (state) => ({ ...state, pcB: 2, s: 2 }),
    },
];

const stateKey = (state: MachineState): string => `${state.pcA}${state.pcB}${state.s}`;
const stateLabel = (state: MachineState): string => `A${state.pcA} B${state.pcB} s${state.s}`;

interface Edge {
    from: string;
    to: string;
    action: string;
    explored: boolean;
}

function makeNodes(
    known: Set<string>,
    labels: Map<string, string>,
    states: Map<string, EntityState>,
): VisualEntity[] {
    return [...known].map((key) => ({
        id: `state-${key}`,
        type: "node" as const,
        label: labels.get(key) ?? key,
        value: key,
        state: states.get(key) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { key },
    }));
}

function makeEdges(edges: Edge[]): VisualEdge[] {
    return edges.map((edge) => ({
        id: `edge-${edge.from}-${edge.to}-${edge.action}`,
        sourceId: `state-${edge.from}`,
        targetId: `state-${edge.to}`,
        label: edge.action,
        state: edge.explored ? "path" : "unvisited",
        directed: true,
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    void input;
    const start: MachineState = INITIAL;

    let step = 0;
    const visited = new Set<string>([stateKey(start)]);
    const worklist: MachineState[] = [start];
    const byKey = new Map<string, MachineState>([[stateKey(start), start]]);
    const known = new Set<string>([stateKey(start)]);
    const labels = new Map<string, string>([[stateKey(start), stateLabel(start)]]);
    const edges: Edge[] = [];
    const edgeKeys = new Set<string>();
    let pruned = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        overrides: Map<string, EntityState> = new Map(),
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const states = new Map<string, EntityState>();
        for (const key of known) {
            if (visited.has(key)) states.set(key, "visited");
            else states.set(key, "unvisited");
        }
        for (const state of worklist) states.set(stateKey(state), "highlight");
        for (const [key, state] of overrides) states.set(key, state);
        const terminalShared = [
            ...new Set(
                [...visited]
                    .map((key) => byKey.get(key)!)
                    .filter((state) => state.pcA === 2 && state.pcB === 2)
                    .map((state) => state.s),
            ),
        ].sort((a, b) => a - b);
        return {
            stepNumber: step,
            entities: makeNodes(known, labels, states),
            edges: makeEdges(edges),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                visited: visited.size,
                edges: edges.length,
                pruned,
                terminalShared,
                ...extra,
            },
        };
    };

    yield frame("Two processes A and B: pcA and pcB are local, s is shared.", 0);
    step += 1;

    yield frame(
        "Seed the worklist with the initial state A0 B0 s0.",
        1,
        new Map([[stateKey(start), "highlight"]]),
    );
    step += 1;

    while (worklist.length > 0) {
        const state = worklist.shift()!;
        const key = stateKey(state);
        yield frame(`Pop ${stateLabel(state)}.`, 2, new Map([[key, "comparing"]]));
        step += 1;

        const enabled = ACTIONS.filter((action) => action.enabled(state));
        yield frame(
            `Enabled: ${enabled.length > 0 ? enabled.map((action) => action.id).join(", ") : "none"}.`,
            3,
            new Map([[key, "comparing"]]),
            { enabled: enabled.map((action) => action.id).join(",") },
        );
        step += 1;

        const local = enabled.find((action) => action.local);
        let ample = enabled;
        if (local) {
            ample = enabled.filter((action) => action.proc === local.proc);
            yield frame(
                `${local.id} is local to process ${local.proc}; its actions are independent of the other process.`,
                4,
                new Map([[key, "comparing"]]),
                { ample: ample.map((action) => action.id).join(",") },
            );
        } else {
            yield frame(
                "No enabled action is local, so every action may touch the shared state.",
                5,
                new Map([[key, "comparing"]]),
                { ample: ample.map((action) => action.id).join(",") },
            );
        }
        step += 1;

        for (const action of enabled) {
            const next = action.apply(state);
            const nextKey = stateKey(next);
            known.add(nextKey);
            labels.set(nextKey, stateLabel(next));
            byKey.set(nextKey, next);
            const explored = ample.includes(action);
            const edgeKey = `${key}-${nextKey}-${action.id}`;
            if (!edgeKeys.has(edgeKey)) {
                edgeKeys.add(edgeKey);
                edges.push({ from: key, to: nextKey, action: action.id, explored });
            }
            if (!explored) pruned += 1;
            yield frame(
                explored
                    ? `Explore ${action.id}: ${stateLabel(state)} -> ${stateLabel(next)}.`
                    : `Defer ${action.id}: ${stateLabel(state)} -> ${stateLabel(next)} (pruned).`,
                6,
                new Map([
                    [key, "comparing"],
                    [
                        nextKey,
                        explored ? "highlight" : visited.has(nextKey) ? "visited" : "unvisited",
                    ],
                ]),
            );
            step += 1;

            if (explored && !visited.has(nextKey)) {
                visited.add(nextKey);
                worklist.push(next);
                yield frame(
                    `Add ${stateLabel(next)} to the worklist.`,
                    7,
                    new Map([[nextKey, "highlight"]]),
                );
                step += 1;
            }
        }
    }

    yield frame("Done: the reduced state space preserves every terminal value of s.", 7);
}

const module: AlgorithmModule = {
    id: "partial-order-reduction",
    name: "Partial Order Reduction",
    category: "searching",
    complexity: { time: "O(|R|·|A|)", space: "O(|R|)" },
    defaultInput: {},
    visualType: "graph",
    run,
    pseudocode: [
        "start: concurrent processes over shared and local variables",
        "worklist ← [s0]; visited ← {s0}",
        "while worklist is not empty: pop state s",
        "enabled ← actions whose guard holds in s",
        "if some enabled action is local: keep only that process's actions as the ample set",
        "else ample ← enabled (every action touches the shared state)",
        "explore only ample actions; defer the rest as pruned",
        "add unseen successors to worklist; done: report reachable states",
    ],
    education: {
        intuition:
            "The full interleaving graph of a concurrent program is mostly noise: swapping two actions that touch different variables changes nothing observable. Partial order reduction removes exactly that noise. At each state it chooses a small ample set of transitions to explore, provided the set is independent of everything it postpones. The reduced graph then has far fewer states but the same terminal behavior on shared variables.",
        invariants: [
            "Every enabled action that is deferred is independent of every action in the ample set.",
            "The ample set is non-empty whenever some action is enabled.",
            "Every terminal shared value of the full system appears in the reduced system.",
        ],
        correctness:
            "The ample condition here selects one process only when it has a local action, which commutes with all actions of the other process. Postponing the other process therefore cannot change the sequence of shared writes, only their interleaving. Repeating the argument along each execution gives the standard POR theorem: for every full execution there is a reduced execution with the same visible outcome, so the terminal values of s agree.",
        complexityRationale:
            "Each reduced state is expanded once and scans at most |A| actions, so the work is O(|R|·|A|) where R is the reduced state set. In the best case R can be exponentially smaller than the full state set. The graph and the visited set use O(|R|) space.",
        uses: [
            "Model checking concurrent protocols and distributed algorithms",
            "Pruning interleavings in software verification tools",
            "Teaching independence and ample-set conditions",
        ],
        references: [
            "Godefroid, Partial-Order Methods for the Verification of Concurrent Systems, Springer, 1996",
            "Peled, All from One, One for All: On Model Checking Using Representatives, CAV, 1993",
            "Valmari, Stubborn Sets for Reduced State Space Generation, APN, 1991",
        ],
        workedExample:
            "Processes A and B each have a local step and a shared write. From the initial state both local steps are enabled, so the ample set keeps only A's local step. The deferred B step is independent, and after A's local step B runs before A's shared write. Every terminal value of s (1 and 2) still appears, with fewer explored transitions than the full interleaving.",
    },
};

export default module;
