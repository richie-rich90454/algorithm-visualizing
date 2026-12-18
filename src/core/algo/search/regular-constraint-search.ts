/**
 * regular-constraint-search.ts – Regular Constraint Propagation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The regular constraint says that a sequence of variables must spell a word
 * accepted by a deterministic finite automaton. Enforcing generalized arc
 * consistency (GAC) on it is a reachability argument on a layered graph: layer
 * i holds the automaton states reachable after i symbols. A forward sweep
 * marks reachable states, a backward sweep marks states that can still reach
 * an accepting state, and a value is kept only when some transition joins a
 * forward state to a backward state. Pruning changes the layers, so the sweeps
 * repeat until no domain changes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · |Q| · |Σ|) per sweep, O(d) sweeps in the worst case
 *   Space: O(n · |Q|) for the forward and backward layers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per position shows its remaining domain.
 *   - The position being pruned is YELLOW (comparing).
 *   - Values removed in this pass are gone from the label, and the cell flashes
 *     RED (error) only when a domain empties.
 *   - The final GAC domains are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Sound: a pruned value appears in no accepted word.
 *   - Complete for this constraint: GAC removes exactly the unsupported values.
 *   - A single pass may not suffice, because pruning shortens later layers.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface RegularTransition {
    from: number;
    symbol: string;
    to: number;
}

export interface RegularProblem {
    transitions: RegularTransition[];
    start: number;
    accept: number[];
    domains: string[][];
}

type RegularEvent =
    | { kind: "start"; domains: string[][] }
    | { kind: "forward"; layers: number[][]; domains: string[][] }
    | { kind: "accept"; survivors: number[]; domains: string[][] }
    | { kind: "backward"; layers: number[][]; domains: string[][] }
    | { kind: "prune"; position: number; removed: string[]; domains: string[][] }
    | { kind: "repeat"; pass: number; domains: string[][] }
    | { kind: "inconsistent"; position: number; domains: string[][] }
    | { kind: "done"; domains: string[][] };

export interface RegularSolution {
    consistent: boolean;
    domains: string[][];
    events: RegularEvent[];
}

const defaultProblem: RegularProblem = {
    start: 0,
    accept: [0, 1],
    transitions: [
        { from: 0, symbol: "0", to: 0 },
        { from: 0, symbol: "1", to: 1 },
        { from: 1, symbol: "0", to: 0 },
    ],
    domains: [["0", "1"], ["1"], ["0", "1"], ["0"]],
};

/**
 * Enforce GAC on a regular constraint.
 *
 * @param problem A DFA and one domain per sequence position.
 * @returns Whether the constraint stayed consistent, the GAC domains, and the trace.
 */
export function propagateRegular(problem: RegularProblem): RegularSolution {
    const domains = problem.domains.map((domain) => [...domain]);
    const n = domains.length;
    const events: RegularEvent[] = [
        { kind: "start", domains: domains.map((domain) => [...domain]) },
    ];
    const snapshot = (): string[][] => domains.map((domain) => [...domain]);

    const stateCount =
        Math.max(
            problem.start,
            ...problem.accept,
            ...problem.transitions.map((transition) => Math.max(transition.from, transition.to)),
        ) + 1;
    const accept = new Set(problem.accept);

    const step = (from: number, symbol: string): number | null => {
        for (const transition of problem.transitions) {
            if (transition.from === from && transition.symbol === symbol) return transition.to;
        }
        return null;
    };

    let pass = 0;
    // Each continuing pass removes at least one value, so this bound reaches a fixpoint.
    const maxPasses = domains.reduce((sum, domain) => sum + domain.length, 0) + 1;
    while (pass < maxPasses) {
        pass += 1;

        const forward: Array<Set<number>> = Array.from({ length: n + 1 }, () => new Set<number>());
        (forward[0] as Set<number>).add(problem.start);
        for (let position = 0; position < n; position += 1) {
            const next = forward[position + 1] as Set<number>;
            for (const from of forward[position] as Set<number>) {
                for (const symbol of domains[position] as string[]) {
                    const to = step(from, symbol);
                    if (to !== null) next.add(to);
                }
            }
        }
        events.push({
            kind: "forward",
            layers: forward.map((layer) => [...layer].sort((a, b) => a - b)),
            domains: snapshot(),
        });

        const survivors = [...(forward[n] as Set<number>)]
            .filter((state) => accept.has(state))
            .sort((a, b) => a - b);
        events.push({ kind: "accept", survivors, domains: snapshot() });
        if (survivors.length === 0) {
            events.push({ kind: "inconsistent", position: -1, domains: snapshot() });
            return { consistent: false, domains, events };
        }

        const backward: Array<Set<number>> = Array.from({ length: n + 1 }, () => new Set<number>());
        for (const state of survivors) (backward[n] as Set<number>).add(state);
        for (let position = n - 1; position >= 0; position -= 1) {
            const target = backward[position + 1] as Set<number>;
            const current = backward[position] as Set<number>;
            for (let from = 0; from < stateCount; from += 1) {
                for (const symbol of domains[position] as string[]) {
                    const to = step(from, symbol);
                    if (to !== null && target.has(to)) current.add(from);
                }
            }
        }
        events.push({
            kind: "backward",
            layers: backward.map((layer) => [...layer].sort((a, b) => a - b)),
            domains: snapshot(),
        });

        let changed = false;
        for (let position = 0; position < n; position += 1) {
            const reachable = forward[position] as Set<number>;
            const coReachable = backward[position + 1] as Set<number>;
            const removed: string[] = [];
            for (const symbol of domains[position] as string[]) {
                let supported = false;
                for (const from of reachable) {
                    const to = step(from, symbol);
                    if (to !== null && coReachable.has(to)) {
                        supported = true;
                        break;
                    }
                }
                if (!supported) removed.push(symbol);
            }
            if (removed.length === 0) continue;
            domains[position] = (domains[position] as string[]).filter(
                (symbol) => !removed.includes(symbol),
            );
            changed = true;
            events.push({ kind: "prune", position, removed, domains: snapshot() });
            if ((domains[position] as string[]).length === 0) {
                events.push({ kind: "inconsistent", position, domains: snapshot() });
                return { consistent: false, domains, events };
            }
        }

        if (!changed) break;
        events.push({ kind: "repeat", pass: pass + 1, domains: snapshot() });
    }

    events.push({ kind: "done", domains: snapshot() });
    return { consistent: true, domains, events };
}

function makeCells(
    domains: string[][],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return domains.map((domain, index) => ({
        id: `cell-${index}`,
        type: "cell" as const,
        label: `${index}:{${domain.join(",")}}`,
        value: domain.length,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { position: index, domain: domain.join(",") },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const problem =
        input && typeof input === "object" && Array.isArray((input as RegularProblem).domains)
            ? (input as RegularProblem)
            : defaultProblem;
    const solution = propagateRegular(problem);
    let stepNumber = 0;

    const emit = (
        domains: string[][],
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber,
            entities: makeCells(domains, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { consistent: solution.consistent, ...extra },
        };
        stepNumber += 1;
        return frame;
    };

    for (const event of solution.events) {
        if (event.kind === "start") {
            yield emit(
                event.domains,
                new Map(),
                "Start with one domain per sequence position.",
                0,
                {
                    positions: event.domains.length,
                },
            );
        } else if (event.kind === "forward") {
            yield emit(
                event.domains,
                new Map(),
                `Forward sweep: layers ${event.layers.map((layer) => `{${layer.join(",")}}`).join(" ")}.`,
                1,
                { lastLayer: event.layers[event.layers.length - 1]?.length ?? 0 },
            );
        } else if (event.kind === "accept") {
            yield emit(
                event.domains,
                new Map(),
                event.survivors.length > 0
                    ? `Accepting states survive at the last layer: {${event.survivors.join(",")}}.`
                    : "No accepting state survives: the regular constraint is inconsistent.",
                2,
                { survivors: event.survivors.length },
            );
        } else if (event.kind === "backward") {
            yield emit(
                event.domains,
                new Map(),
                `Backward sweep: co-reachable layers ${event.layers.map((layer) => `{${layer.join(",")}}`).join(" ")}.`,
                3,
                { firstLayer: event.layers[0]?.length ?? 0 },
            );
        } else if (event.kind === "prune") {
            yield emit(
                event.domains,
                new Map([[event.position, "comparing"]]),
                `Position ${event.position}: remove {${event.removed.join(",")}} – no supporting path.`,
                4,
                { position: event.position, removed: event.removed.join(",") },
            );
        } else if (event.kind === "repeat") {
            yield emit(
                event.domains,
                new Map(),
                `Domains changed, so rebuild the layers (pass ${event.pass}).`,
                5,
                { pass: event.pass },
            );
        } else if (event.kind === "inconsistent") {
            const states = new Map<number, EntityState>();
            if (event.position >= 0) states.set(event.position, "error");
            yield emit(
                event.domains,
                states,
                "The automaton accepts no combination of the remaining values.",
                2,
                {
                    consistent: false,
                },
            );
        } else {
            const states = new Map<number, EntityState>(
                event.domains.map((_, index) => [index, "sorted"]),
            );
            yield emit(
                event.domains,
                states,
                `GAC fixpoint: ${event.domains.map((domain, index) => `${index}{${domain.join(",")}}`).join(" ")}.`,
                6,
                { consistent: true },
            );
        }
    }
}

const module: AlgorithmModule = {
    id: "regular-constraint-search",
    name: "Regular Constraint Propagation",
    category: "searching",
    complexity: { time: "O(n·|Q|·|Σ|) per sweep", space: "O(n·|Q|)" },
    defaultInput: defaultProblem,
    visualType: "grid",
    run,
    pseudocode: [
        "start with the layered graph and the initial domains",
        "forward: mark states reachable from the start after each position",
        "if no accepting state survives at the last layer: report inconsistency",
        "backward: mark states that can still reach an accepting state",
        "prune a value when no transition joins a forward and a backward state",
        "if any domain changed: rebuild the layers and repeat",
        "done: return the generalized arc-consistent domains",
    ],
    education: {
        intuition:
            "A sequence is accepted exactly when it labels a path from the start state to an accepting state. A value at position i is useful only if it can appear on such a path, which means leaving a state reachable in i steps and entering a state from which acceptance is still possible. Two sweeps compute those two sets, and their intersection decides every value.",
        invariants: [
            "forward[i] contains exactly the states reachable by some prefix using the current domains.",
            "backward[i] contains exactly the states from which some suffix can reach acceptance.",
            "A kept value has at least one supporting path through the layered graph.",
        ],
        correctness:
            "A value v at position i is supported iff there are states s in forward[i] and t in backward[i+1] with a transition s --v--> t. If so, a prefix reaches s and a suffix from t is accepted, so v appears in an accepted word. If not, every path using v dies, so v can be removed. Removing only unsupported values preserves all accepted words, and repeating to a fixpoint yields GAC.",
        complexityRationale:
            "Each forward or backward sweep visits every position, and at each position every state-symbol pair, costing O(n · |Q| · |Σ|). At least one value disappears per repeated pass, so at most the total number of values d passes are needed. The layers store O(n · |Q|) states.",
        uses: [
            "Modeling shift schedules and sequence constraints in constraint programming",
            "Enforcing allowed-run patterns in resource allocation",
            "Teaching automaton-based filtering in CP solvers",
        ],
        references: [
            "Pesant, A Regular Language Membership Constraint for Finite Sequences of Variables, CP, 2004",
            "Rossi, van Beek and Walsh, Handbook of Constraint Programming, Chapter 6",
        ],
        workedExample:
            "For the automaton forbidding two consecutive 1s and domains {0,1}, {1}, {0,1}, {0}, the forward sweep reaches state 1 at position 2, so position 0 cannot be 1 and position 2 cannot be 1. The unique remaining word is 0100.",
    },
};

export default module;
