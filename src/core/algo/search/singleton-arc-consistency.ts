/**
 * singleton-arc-consistency.ts – Singleton Arc Consistency (SAC)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Arc consistency removes a value only when no neighbor value supports it.
 * Singleton arc consistency is stronger: for each variable v and each value a
 * still in its domain, it temporarily restricts v to {a} and runs full arc
 * consistency. If that hypothetical assignment wipes out any domain, then a
 * can never appear in a solution, so it is removed for real. The test repeats
 * until a whole round removes nothing. SAC catches failures that plain AC
 * cannot see, such as a three-variable cycle colored with only two colors.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n·d · AC) per round – one AC run per surviving value
 *   Space: O(n·d) for the domains and the test copies
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per variable showing its current domain.
 *   - The variable under test is YELLOW (comparing).
 *   - A removed value flashes RED (error).
 *   - A round that changed something is PINK (highlight); survivors turn GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every value removed by SAC has no arc-consistent completion.
 *   - SAC never removes a value that belongs to a real solution.
 *   - SAC is a fixpoint: running it again on its own output removes nothing.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Domains = Record<string, number[]>;

export interface BinaryConstraint {
    a: string;
    b: string;
    allowed: Array<[number, number]>;
}

export interface SacInput {
    variables?: string[];
    domains?: Domains;
    constraints?: BinaryConstraint[];
}

/** One recorded decision of the SAC run. */
export interface SacEvent {
    kind: "start" | "round" | "test" | "ac" | "remove" | "restore" | "round-end" | "done";
    line: number;
    domains: Domains;
    focus: string;
    value: number | null;
    description: string;
    round: number;
    tests: number;
    removals: number;
    changed: boolean;
}

function copyDomains(domains: Domains): Domains {
    const out: Domains = {};
    for (const key of Object.keys(domains)) out[key] = [...(domains[key] as number[])];
    return out;
}

function pairAllowed(
    constraints: BinaryConstraint[],
    xi: string,
    xj: string,
    x: number,
    y: number,
): boolean {
    for (const c of constraints) {
        if (c.a === xi && c.b === xj) return c.allowed.some(([p, q]) => p === x && q === y);
        if (c.a === xj && c.b === xi) return c.allowed.some(([p, q]) => q === x && p === y);
    }
    return true;
}

/**
 * AC-3 on a (possibly restricted) domain store. Mutates `domains` and returns
 * false as soon as some domain becomes empty.
 */
export function enforceArcConsistency(domains: Domains, constraints: BinaryConstraint[]): boolean {
    const arcs: Array<[string, string]> = [];
    for (const c of constraints) {
        arcs.push([c.a, c.b]);
        arcs.push([c.b, c.a]);
    }
    const queue: Array<[string, string]> = [...arcs];
    let head = 0;
    while (head < queue.length) {
        const [xi, xj] = queue[head] as [string, string];
        head += 1;
        const di = domains[xi] ?? [];
        const dj = domains[xj] ?? [];
        const kept = di.filter((x) => dj.some((y) => pairAllowed(constraints, xi, xj, x, y)));
        domains[xi] = kept;
        if (kept.length === 0) return false;
        if (kept.length < di.length) {
            for (const [p, q] of arcs) {
                if (q === xi && p !== xj) queue.push([p, xi]);
            }
        }
    }
    return true;
}

function normalize(input: SacInput): {
    variables: string[];
    domains: Domains;
    constraints: BinaryConstraint[];
} {
    const variables =
        Array.isArray(input.variables) && input.variables.length > 0
            ? [...input.variables]
            : ["A", "B", "C"];
    const domains: Domains = {};
    for (const v of variables) {
        const d = input.domains?.[v];
        domains[v] = Array.isArray(d) && d.length > 0 ? [...d] : [1, 2];
    }
    const unequal = (a: string, b: string): BinaryConstraint => {
        const allowed: Array<[number, number]> = [];
        for (const x of domains[a] ?? []) {
            for (const y of domains[b] ?? []) {
                if (x !== y) allowed.push([x, y]);
            }
        }
        return { a, b, allowed };
    };
    const constraints =
        Array.isArray(input.constraints) && input.constraints.length > 0
            ? input.constraints.map((c) => ({
                  a: c.a,
                  b: c.b,
                  allowed: c.allowed.map(([x, y]) => [x, y] as [number, number]),
              }))
            : [unequal("A", "B"), unequal("B", "C"), unequal("C", "A")];
    return { variables, domains, constraints };
}

/** Record the full SAC run, including every hypothetical AC test. */
export function sacTrace(input: SacInput): SacEvent[] {
    const { variables, domains, constraints } = normalize(input);
    const events: SacEvent[] = [];
    let tests = 0;
    let removals = 0;
    let round = 0;

    events.push({
        kind: "start",
        line: 0,
        domains: copyDomains(domains),
        focus: "",
        value: null,
        description: "Start with the initial domains and binary constraints.",
        round,
        tests,
        removals,
        changed: false,
    });

    let changed = true;
    while (changed) {
        round += 1;
        changed = false;
        const snapshot = copyDomains(domains);
        events.push({
            kind: "round",
            line: 1,
            domains: copyDomains(domains),
            focus: "",
            value: null,
            description: `Round ${round}: snapshot the domains before testing values.`,
            round,
            tests,
            removals,
            changed: false,
        });

        for (const v of variables) {
            for (const a of snapshot[v] ?? []) {
                if (!(domains[v] ?? []).includes(a)) continue;
                tests += 1;
                events.push({
                    kind: "test",
                    line: 2,
                    domains: copyDomains(domains),
                    focus: v,
                    value: a,
                    description: `Test ${v} = ${a} by restricting its domain to that single value.`,
                    round,
                    tests,
                    removals,
                    changed,
                });

                const test = copyDomains(domains);
                test[v] = [a];
                const ok = enforceArcConsistency(test, constraints);
                events.push({
                    kind: "ac",
                    line: 3,
                    domains: copyDomains(test),
                    focus: v,
                    value: a,
                    description: ok
                        ? `Arc consistency survives ${v} = ${a}.`
                        : `Arc consistency fails under ${v} = ${a}: a domain became empty.`,
                    round,
                    tests,
                    removals,
                    changed,
                });

                if (!ok) {
                    domains[v] = (domains[v] ?? []).filter((x) => x !== a);
                    removals += 1;
                    changed = true;
                    events.push({
                        kind: "remove",
                        line: 4,
                        domains: copyDomains(domains),
                        focus: v,
                        value: a,
                        description: `Remove ${a} from domain(${v}) – it has no arc-consistent completion.`,
                        round,
                        tests,
                        removals,
                        changed,
                    });
                }

                events.push({
                    kind: "restore",
                    line: 5,
                    domains: copyDomains(domains),
                    focus: v,
                    value: a,
                    description: `Discard the temporary domain copy and continue with ${v} = ${a} ${ok ? "kept" : "removed"}.`,
                    round,
                    tests,
                    removals,
                    changed,
                });
            }
        }

        events.push({
            kind: "round-end",
            line: 6,
            domains: copyDomains(domains),
            focus: "",
            value: null,
            description: changed
                ? `Round ${round} removed ${removals} value(s) in total – run another round.`
                : `Round ${round} removed nothing – SAC reached a fixpoint.`,
            round,
            tests,
            removals,
            changed,
        });
    }

    events.push({
        kind: "done",
        line: 7,
        domains: copyDomains(domains),
        focus: "",
        value: null,
        description: `Done: every remaining value passes the singleton test after ${tests} tests.`,
        round,
        tests,
        removals,
        changed: false,
    });
    return events;
}

/** The domains left after SAC reaches its fixpoint. */
export function singletonArcConsistency(input: SacInput): Domains {
    const events = sacTrace(input);
    const last = events[events.length - 1];
    return last ? copyDomains(last.domains) : {};
}

function makeEntities(variables: string[], event: SacEvent): VisualEntity[] {
    return variables.map((v) => {
        const domain = event.domains[v] ?? [];
        let state: EntityState = "idle";
        if (event.kind === "remove" && event.focus === v) state = "error";
        else if (event.kind === "ac" && event.focus === v)
            state = event.domains[v]?.length === 0 ? "error" : "comparing";
        else if (event.focus === v) state = "comparing";
        else if (event.kind === "round-end" && event.changed) state = "highlight";
        else if (event.kind === "done") state = domain.length === 0 ? "visited" : "sorted";
        return {
            id: `cell-${v}`,
            type: "cell" as const,
            label: `${v}:{${domain.join(",")}}`,
            value: domain.join(","),
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { variable: v, size: domain.length },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SacInput | null) ?? {};
    const { variables } = normalize(task);
    const events = sacTrace(task);
    for (let step = 0; step < events.length; step += 1) {
        const event = events[step] as SacEvent;
        yield {
            stepNumber: step,
            entities: makeEntities(variables, event),
            edges: [],
            description: event.description,
            codeLineNumber: event.line,
            layout: "grid",
            meta: {
                round: event.round,
                tests: event.tests,
                removals: event.removals,
                focus: event.focus,
                value: event.value ?? -1,
                changed: event.changed,
            },
        };
    }
}

const module: AlgorithmModule = {
    id: "singleton-arc-consistency",
    name: "Singleton Arc Consistency",
    category: "searching",
    complexity: { time: "O(n·d · AC)", space: "O(n·d)" },
    defaultInput: {
        variables: ["A", "B", "C"],
        domains: { A: [1, 2], B: [1, 2], C: [1, 2] },
        constraints: [
            {
                a: "A",
                b: "B",
                allowed: [
                    [1, 2],
                    [2, 1],
                ],
            },
            {
                a: "B",
                b: "C",
                allowed: [
                    [1, 2],
                    [2, 1],
                ],
            },
            {
                a: "C",
                b: "A",
                allowed: [
                    [1, 2],
                    [2, 1],
                ],
            },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with domains and binary constraints",
        "repeat a full round: snapshot the domains",
        "for each variable v and each value a in its domain",
        "temporarily restrict domain(v) to {a} and enforce arc consistency",
        "if any domain becomes empty: remove a from domain(v)",
        "discard the temporary copy before testing the next value",
        "until a round removes no value",
        "done: every remaining value passes the singleton test",
    ],
    education: {
        intuition:
            "Ask a value to justify itself. Suppose we commit to v = a for a moment; if even arc consistency then collapses some domain, no solution can contain that choice, so a is useless and can be deleted. Testing every value this way, and repeating because deletions enable more deletions, gives a much stronger pruning level than plain arc consistency.",
        invariants: [
            "Every removal is justified by an arc-consistency failure after assigning that value.",
            "The real domains only shrink between rounds; the hypothetical restriction lives on a copy.",
            "At the fixpoint, assigning any remaining value and running AC does not empty a domain.",
        ],
        correctness:
            "If a value participates in a solution, fixing it to that value keeps every solution value present, so arc consistency cannot empty any domain. Contrapositively, a value whose singleton test empties a domain appears in no solution, and removing it is safe. Iterating to a fixpoint preserves all solutions while removing unsupported values.",
        complexityRationale:
            "There are at most n·d values, and each test runs AC over the constraint graph. AC-3 costs O(e·d³) for e arcs, so a round is O(n·d · e · d³) and the number of rounds is bounded by the total number of values removed plus one. The domain copies take O(n·d) space.",
        uses: [
            "Strong pruning inside constraint solvers and schedulers",
            "Detecting unsatisfiable instances that AC cannot see",
            "Preprocessing before backtracking search",
        ],
        references: [
            "Debruyne and Bessière, Some Practical Filtering Algorithms for Constraint Satisfaction, 1997",
            "Barták, Constraint Propagation and Backtracking, SAC chapter",
            "Russell and Norvig, Artificial Intelligence: A Modern Approach, CSP chapter",
        ],
        workedExample:
            "Color a triangle with two colors: A, B, C each in {1, 2} and every pair must differ. Plain AC changes nothing because every value has a supporter. Testing A = 1 forces B = 2, which forces C = 1, which conflicts with A = 1, so the test fails and 1 is removed from A. The same happens for every value, leaving all domains empty and proving the instance unsatisfiable.",
    },
};

export default module;
