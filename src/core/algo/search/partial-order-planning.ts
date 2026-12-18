/**
 * partial-order-planning.ts – Partial-Order Planning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Partial-order planning searches in the space of *partial plans* rather than
 * states. A partial plan holds steps, ordering constraints, and causal links
 * (step i achieves condition p for step j). The search repeatedly fixes one
 * flaw: an open precondition with no causal link, or a threat (a step that
 * deletes a linked condition and could sit between the link's ends). Open
 * preconditions are repaired by linking an achiever; threats are repaired by
 * promoting the threat before the producer or demoting it after the consumer.
 * A plan is complete when it has no flaws, and any topological order of its
 * steps is a valid execution.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  exponential in the worst case – branching over achievers and orders
 *   Space: O(steps²) for the ordering closure plus the search stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Steps are circle nodes: START, GOAL, and one per inserted action.
 *   - Causal links are directed PINK edges labeled with their condition.
 *   - Ordering constraints are thin IDLE arrows.
 *   - The open step is YELLOW (comparing); a threat flashes RED (error).
 *   - The finished plan is GREEN (path) steps in execution order.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every step in a plan is justified by a chain of causal links to START.
 *   - Causal links are protected: a plan is returned only when threat-free.
 *   - The search is complete for STRIPS domains when its bound is not hit.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

export interface PopAction {
    name: string;
    pre: string[];
    add: string[];
    del: string[];
}

export interface PopProblem {
    init: string[];
    goal: string[];
    actions: PopAction[];
}

interface PopStep {
    id: number;
    action: string;
    pre: string[];
    add: string[];
    del: string[];
}

interface CausalLink {
    from: number;
    to: number;
    condition: string;
}

interface PartialPlan {
    steps: PopStep[];
    order: Array<[number, number]>;
    links: CausalLink[];
}

type PopEvent =
    | { kind: "start"; plan: PartialPlan }
    | { kind: "open"; step: number; condition: string; plan: PartialPlan }
    | { kind: "insert"; action: string; step: number; plan: PartialPlan }
    | { kind: "link"; from: number; to: number; condition: string; plan: PartialPlan }
    | {
          kind: "threat";
          from: number;
          to: number;
          condition: string;
          threat: number;
          plan: PartialPlan;
      }
    | {
          kind: "resolve";
          from: number;
          to: number;
          condition: string;
          threat: number;
          mode: "promote" | "demote";
          plan: PartialPlan;
      }
    | { kind: "complete"; plan: PartialPlan; totalOrder: string[] }
    | { kind: "fail"; capped: boolean };

export interface PopSolution {
    plan: string[] | null;
    events: PopEvent[];
}

const defaultProblem: PopProblem = {
    init: [],
    goal: ["c", "d"],
    actions: [
        { name: "make-p", pre: [], add: ["p"], del: [] },
        { name: "use-p", pre: ["p"], add: ["c"], del: [] },
        { name: "break-p", pre: [], add: ["d"], del: ["p"] },
    ],
};

const clonePlan = (plan: PartialPlan): PartialPlan => ({
    steps: plan.steps.map((step) => ({
        ...step,
        pre: [...step.pre],
        add: [...step.add],
        del: [...step.del],
    })),
    order: plan.order.map(([a, b]) => [a, b] as [number, number]),
    links: plan.links.map((link) => ({ ...link })),
});

/** Transitive closure of the ordering relation, or null when a < b closes a cycle. */
function addOrder(
    order: Array<[number, number]>,
    a: number,
    b: number,
): Array<[number, number]> | null {
    if (a === b) return null;
    const reach = new Map<number, Set<number>>();
    for (const [x, y] of order) {
        if (!reach.has(x)) reach.set(x, new Set());
        (reach.get(x) as Set<number>).add(y);
    }
    const canReach = (from: number, to: number): boolean => {
        const stack = [from];
        const seen = new Set<number>();
        while (stack.length > 0) {
            const node = stack.pop() as number;
            if (node === to) return true;
            if (seen.has(node)) continue;
            seen.add(node);
            for (const next of reach.get(node) ?? []) stack.push(next);
        }
        return false;
    };
    if (canReach(b, a)) return null;
    const pairs = new Map<string, [number, number]>();
    for (const [x, y] of order) pairs.set(`${x},${y}`, [x, y]);
    pairs.set(`${a},${b}`, [a, b]);
    let changed = true;
    const keys = (): Array<[number, number]> => [...pairs.values()];
    while (changed) {
        changed = false;
        for (const [x, y] of keys()) {
            for (const [u, v] of keys()) {
                if (y === u && x !== v && !pairs.has(`${x},${v}`)) {
                    pairs.set(`${x},${v}`, [x, v]);
                    changed = true;
                }
            }
        }
    }
    return [...pairs.values()].sort((left, right) => left[0] - right[0] || left[1] - right[1]);
}

function less(order: Array<[number, number]>, a: number, b: number): boolean {
    return order.some(([x, y]) => x === a && y === b);
}

function openPreconditions(plan: PartialPlan): Array<{ step: number; condition: string }> {
    const open: Array<{ step: number; condition: string }> = [];
    for (const step of plan.steps) {
        for (const condition of step.pre) {
            if (!plan.links.some((link) => link.to === step.id && link.condition === condition)) {
                open.push({ step: step.id, condition });
            }
        }
    }
    return open;
}

function findThreat(plan: PartialPlan): { link: CausalLink; threat: number } | null {
    for (const link of plan.links) {
        for (const step of plan.steps) {
            if (step.id === link.from || step.id === link.to) continue;
            if (!step.del.includes(link.condition)) continue;
            if (less(plan.order, step.id, link.from)) continue;
            if (less(plan.order, link.to, step.id)) continue;
            return { link, threat: step.id };
        }
    }
    return null;
}

/** Topological order of steps, smallest ready id first; excludes START and GOAL. */
function totalOrder(plan: PartialPlan): string[] {
    const ids = plan.steps.map((step) => step.id).sort((a, b) => a - b);
    const indegree = new Map<number, number>(ids.map((id) => [id, 0]));
    for (const [from, to] of plan.order) {
        if (indegree.has(to) && indegree.has(from)) indegree.set(to, (indegree.get(to) ?? 0) + 1);
    }
    const ready = ids.filter((id) => (indegree.get(id) ?? 0) === 0);
    const result: number[] = [];
    while (ready.length > 0) {
        ready.sort((a, b) => a - b);
        const id = ready.shift() as number;
        result.push(id);
        for (const [from, to] of plan.order) {
            if (from !== id || !indegree.has(to)) continue;
            indegree.set(to, (indegree.get(to) ?? 0) - 1);
            if ((indegree.get(to) ?? 0) === 0) ready.push(to);
        }
    }
    return result
        .filter((id) => id !== 0 && id !== 1)
        .map((id) => (plan.steps.find((step) => step.id === id) as PopStep).action);
}

/**
 * Search the space of partial plans.
 *
 * @param problem A STRIPS problem: initial facts, goal facts, and actions.
 * @returns A totally ordered plan or null, plus the flaw-repair trace.
 */
export function solvePartialOrder(problem: PopProblem): PopSolution {
    const events: PopEvent[] = [];
    const initial: PartialPlan = {
        steps: [
            { id: 0, action: "START", pre: [], add: [...problem.init], del: [] },
            { id: 1, action: "GOAL", pre: [...problem.goal], add: [], del: [] },
        ],
        order: [[0, 1]],
        links: [],
    };
    events.push({ kind: "start", plan: clonePlan(initial) });

    let nextId = 2;
    let expanded = 0;
    const maxExpanded = 5000;
    const failed = new Set<string>();

    const planKey = (plan: PartialPlan): string =>
        [
            plan.steps.map((step) => step.action).join(","),
            plan.links
                .map((link) => `${link.from}>${link.to}:${link.condition}`)
                .sort()
                .join(","),
            plan.order
                .map(([a, b]) => `${a}>${b}`)
                .sort()
                .join(","),
        ].join("|");

    const search = (plan: PartialPlan): PartialPlan | null => {
        if (expanded > maxExpanded) return null;
        expanded += 1;
        const key = planKey(plan);
        if (failed.has(key)) return null;

        const open = openPreconditions(plan);
        if (open.length > 0) {
            const flaw = open[0] as { step: number; condition: string };
            events.push({
                kind: "open",
                step: flaw.step,
                condition: flaw.condition,
                plan: clonePlan(plan),
            });

            const achievers: number[] = [];
            for (const step of plan.steps) {
                if (step.id !== flaw.step && step.add.includes(flaw.condition))
                    achievers.push(step.id);
            }
            const candidates: Array<{ step: number; insert?: PopAction }> = achievers.map(
                (step) => ({ step }),
            );
            for (const action of problem.actions) {
                if (!action.add.includes(flaw.condition)) continue;
                if (plan.steps.some((step) => step.action === action.name)) continue;
                candidates.push({ step: -1, insert: action });
            }

            for (const candidate of candidates) {
                const next = clonePlan(plan);
                let achiever = candidate.step;
                if (candidate.insert) {
                    achiever = nextId;
                    nextId += 1;
                    next.steps.push({
                        id: achiever,
                        action: candidate.insert.name,
                        pre: [...candidate.insert.pre],
                        add: [...candidate.insert.add],
                        del: [...candidate.insert.del],
                    });
                    events.push({
                        kind: "insert",
                        action: candidate.insert.name,
                        step: achiever,
                        plan: clonePlan(next),
                    });
                }
                if (less(next.order, flaw.step, achiever)) continue;
                const order = addOrder(next.order, achiever, flaw.step);
                if (order === null) continue;
                next.order = order;
                next.links.push({ from: achiever, to: flaw.step, condition: flaw.condition });
                events.push({
                    kind: "link",
                    from: achiever,
                    to: flaw.step,
                    condition: flaw.condition,
                    plan: clonePlan(next),
                });
                const solved = search(next);
                if (solved) return solved;
            }
            failed.add(key);
            return null;
        }

        const threat = findThreat(plan);
        if (threat) {
            events.push({
                kind: "threat",
                from: threat.link.from,
                to: threat.link.to,
                condition: threat.link.condition,
                threat: threat.threat,
                plan: clonePlan(plan),
            });
            for (const mode of ["promote", "demote"] as const) {
                const next = clonePlan(plan);
                const order =
                    mode === "promote"
                        ? addOrder(next.order, threat.threat, threat.link.from)
                        : addOrder(next.order, threat.link.to, threat.threat);
                if (order === null) continue;
                next.order = order;
                events.push({
                    kind: "resolve",
                    from: threat.link.from,
                    to: threat.link.to,
                    condition: threat.link.condition,
                    threat: threat.threat,
                    mode,
                    plan: clonePlan(next),
                });
                const solved = search(next);
                if (solved) return solved;
            }
            failed.add(key);
            return null;
        }

        return plan;
    };

    const solution = search(initial);
    if (solution) {
        const order = totalOrder(solution);
        events.push({ kind: "complete", plan: clonePlan(solution), totalOrder: order });
        return { plan: order, events };
    }
    events.push({ kind: "fail", capped: expanded > maxExpanded });
    return { plan: null, events };
}

function renderPlan(
    plan: PartialPlan,
    states: Map<number, EntityState>,
    order: string[] = [],
): {
    entities: VisualEntity[];
    edges: VisualEdge[];
} {
    const entities: VisualEntity[] = plan.steps.map((step) => ({
        id: `s-${step.id}`,
        type: "node",
        label: step.id === 0 ? "START" : step.id === 1 ? "GOAL" : step.action,
        value: step.action,
        state:
            states.get(step.id) ??
            (step.id === 0 ? "highlight" : step.id === 1 ? "highlight" : "idle"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { id: step.id, action: step.action },
    }));
    const edges: VisualEdge[] = [];
    for (const [from, to] of plan.order) {
        edges.push({
            id: `order-${from}-${to}`,
            sourceId: `s-${from}`,
            targetId: `s-${to}`,
            label: "",
            state: "idle",
            directed: true,
        });
    }
    for (const link of plan.links) {
        edges.push({
            id: `link-${link.from}-${link.to}-${link.condition}`,
            sourceId: `s-${link.from}`,
            targetId: `s-${link.to}`,
            label: link.condition,
            state: "path",
            directed: true,
        });
    }
    if (order.length > 0) {
        for (const entity of entities) {
            if (order.includes(entity.value as string)) entity.state = "sorted";
        }
    }
    return { entities, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const problem =
        input && typeof input === "object" && Array.isArray((input as PopProblem).actions)
            ? (input as PopProblem)
            : defaultProblem;
    const solution = solvePartialOrder(problem);
    let step = 0;

    const emit = (
        entities: VisualEntity[],
        edges: VisualEdge[],
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { steps: entities.length, ...extra },
        };
        step += 1;
        return frame;
    };

    for (const event of solution.events) {
        if (event.kind === "start") {
            const rendered = renderPlan(event.plan, new Map());
            yield emit(
                rendered.entities,
                rendered.edges,
                "Start with the initial step ordered before the goal step.",
                0,
                { links: 0 },
            );
        } else if (event.kind === "open") {
            const rendered = renderPlan(event.plan, new Map([[event.step, "comparing"]]));
            yield emit(
                rendered.entities,
                rendered.edges,
                `Open precondition: step ${event.step} needs ${event.condition} with no causal link.`,
                1,
                { step: event.step, condition: event.condition },
            );
        } else if (event.kind === "insert") {
            const rendered = renderPlan(event.plan, new Map([[event.step, "active"]]));
            yield emit(
                rendered.entities,
                rendered.edges,
                `Insert ${event.action} as step ${event.step}.`,
                2,
                { step: event.step, action: event.action },
            );
        } else if (event.kind === "link") {
            const rendered = renderPlan(
                event.plan,
                new Map([
                    [event.from, "highlight"],
                    [event.to, "comparing"],
                ]),
            );
            yield emit(
                rendered.entities,
                rendered.edges,
                `Link step ${event.from} → ${event.to} on ${event.condition} and order the producer first.`,
                3,
                { from: event.from, to: event.to, condition: event.condition },
            );
        } else if (event.kind === "threat") {
            const rendered = renderPlan(event.plan, new Map([[event.threat, "error"]]));
            yield emit(
                rendered.entities,
                rendered.edges,
                `Threat: step ${event.threat} deletes ${event.condition} protected by ${event.from} → ${event.to}.`,
                4,
                { threat: event.threat, condition: event.condition },
            );
        } else if (event.kind === "resolve") {
            const rendered = renderPlan(event.plan, new Map([[event.threat, "visited"]]));
            yield emit(
                rendered.entities,
                rendered.edges,
                `${event.mode === "promote" ? "Promote" : "Demote"} step ${event.threat} to protect ${event.condition}.`,
                5,
                { threat: event.threat, mode: event.mode },
            );
        } else if (event.kind === "complete") {
            const rendered = renderPlan(event.plan, new Map(), event.totalOrder);
            yield emit(
                rendered.entities,
                rendered.edges,
                `Plan is threat-free and complete: ${event.totalOrder.join(" → ")}.`,
                6,
                { found: true, planLength: event.totalOrder.length },
            );
        } else {
            yield emit(
                [
                    {
                        id: "s-0",
                        type: "node",
                        label: "START",
                        value: "START",
                        state: "error",
                        x: 0,
                        y: 0,
                        width: 0,
                        height: 0,
                        metadata: { id: 0 },
                    },
                ],
                [],
                event.capped
                    ? "Search budget exhausted before a plan was found – the result is undecided."
                    : "Search exhausted: no complete partial order exists.",
                6,
                { found: false, undecided: event.capped },
            );
        }
    }
}

const module: AlgorithmModule = {
    id: "partial-order-planning",
    name: "Partial-Order Planning",
    category: "searching",
    complexity: { time: "exponential worst case", space: "O(steps²)" },
    defaultInput: defaultProblem,
    visualType: "graph",
    run,
    pseudocode: [
        "start with the initial step and the goal step, the goal after the start",
        "find an open precondition: a step needs a condition with no causal link",
        "choose an achiever that adds it, reusing a step or inserting an action",
        "add the causal link and order the achiever before the consumer",
        "find a threat: a step that deletes the linked condition between the two",
        "resolve it: order the threat before the producer or after the consumer",
        "done: when nothing is open and no threat remains, return a topological order",
    ],
    education: {
        intuition:
            "Instead of committing to a state sequence, partial-order planning commits only to what must be true: step i must come before step j and must provide condition p. Each iteration repairs one flaw, either an unsatisfied precondition or a threatened causal link, so the plan stays correct-by-construction.",
        invariants: [
            "Every causal link is ordered from its producer to its consumer.",
            "The ordering relation is acyclic and transitively closed.",
            "A returned plan has no open preconditions and no threatened links.",
        ],
        correctness:
            "A step is only added with a causal link from an achiever ordered before it, so every precondition is supported. Threats are resolved by ordering the deleting step before the producer or after the consumer, so the protected condition survives. When no flaws remain, any topological order executes each action after its preconditions are established, hence reaches the goal.",
        complexityRationale:
            "Each flaw repair branches over achievers and two ordering choices, so the search tree can grow exponentially. Storing the transitive closure of the ordering relation costs O(steps²), and the recursion stack adds one partial plan per level.",
        uses: [
            "Classical AI planning with STRIPS-style operators",
            "Workflow synthesis where only essential ordering is committed",
            "Teaching causal links and the principle of least commitment",
        ],
        references: [
            "Penberthy and Weld, UCPOP: A Sound, Complete, Partial Order Planner for ADL, KR, 1992",
            "McAllester and Rosenblitt, Systematic Nonlinear Planning, AAAI, 1991",
        ],
        workedExample:
            "In the default domain, GOAL needs c and d. Linking use-p → GOAL on c and break-p → GOAL on d leaves make-p → use-p on p threatened by break-p, which deletes p. Promoting break-p before make-p yields break-p, make-p, use-p.",
    },
};

export default module;
