/**
 * petri-net-reachability.ts - Petri Net Reachability Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Petri net has places that hold tokens, and transitions that consume
 * tokens from their input places and produce tokens in their output places.
 * A marking is the token count of every place, and a transition is enabled at
 * a marking when each input place holds at least one token. Firing it moves
 * the tokens and produces a new marking. This module explores every marking
 * reachable from the initial one and builds the reachability graph, whose
 * vertices are markings and whose edges are firings. That graph is the state
 * space used to check deadlock, safety, and mutual exclusion.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R (P + T I)) - R reachable markings, I input/output arc size
 *   Space: O(R (P + E)) for the markings and the reachability graph
 *
 * The state space of a Petri net can be infinite, so exploration stops at a
 * configurable marking limit; the limit is reported when it is reached.
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The marking being expanded is YELLOW (comparing).
 *   - Markings already discovered are BLUE (visited).
 *   - A just-discovered marking is ORANGE (highlight).
 *   - Firing edges are drawn directed and labeled with the transition name.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every edge goes from a marking to the marking produced by one firing.
 *   - The token total changes only when a transition is not balanced.
 *   - A marking with no enabled transition is a deadlock.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface PetriTransition {
    name: string;
    inputs: string[];
    outputs: string[];
}

interface PetriTask {
    places?: string[];
    transitions?: PetriTransition[];
    initial?: Record<string, number>;
    limit?: number;
}

const DEFAULT_PLACES = ["wait1", "crit1", "wait2", "crit2", "sem"];
const DEFAULT_TRANSITIONS: PetriTransition[] = [
    { name: "enter1", inputs: ["wait1", "sem"], outputs: ["crit1"] },
    { name: "exit1", inputs: ["crit1"], outputs: ["wait1", "sem"] },
    { name: "enter2", inputs: ["wait2", "sem"], outputs: ["crit2"] },
    { name: "exit2", inputs: ["crit2"], outputs: ["wait2", "sem"] },
];
const DEFAULT_INITIAL: Record<string, number> = {
    wait1: 1,
    crit1: 0,
    wait2: 1,
    crit2: 0,
    sem: 1,
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PetriTask | null) ?? {};
    const transitions = (task.transitions ?? DEFAULT_TRANSITIONS).map((transition, i) => ({
        name: transition.name || `t${i}`,
        inputs: transition.inputs ?? [],
        outputs: transition.outputs ?? [],
    }));
    const initial = task.initial ?? DEFAULT_INITIAL;
    const places: string[] = [];
    const addPlace = (place: string): void => {
        if (!places.includes(place)) {
            places.push(place);
        }
    };
    for (const place of task.places ?? DEFAULT_PLACES) addPlace(place);
    for (const transition of transitions) {
        for (const place of transition.inputs) addPlace(place);
        for (const place of transition.outputs) addPlace(place);
    }
    for (const place of Object.keys(initial)) addPlace(place);
    const limit = Math.max(1, task.limit ?? 100);

    const keyOf = (marking: Map<string, number>): string =>
        places.map((place) => `${place}=${marking.get(place) ?? 0}`).join(",");

    const copy = (marking: Map<string, number>): Map<string, number> => new Map(marking);

    const initialMarking = new Map<string, number>(
        places.map((place) => [place, initial[place] ?? 0]),
    );
    const initialKey = keyOf(initialMarking);

    const nodeState = new Map<string, EntityState>();
    const markings = new Map<string, Map<string, number>>();
    const order: string[] = [];
    const edges: Array<{ id: string; from: string; to: string; transition: string }> = [];
    let step = 0;

    const addMarking = (key: string, marking: Map<string, number>): void => {
        if (!markings.has(key)) {
            markings.set(key, copy(marking));
            order.push(key);
        }
    };
    addMarking(initialKey, initialMarking);

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue>,
        preview: string | null = null,
    ): VisualFrame => {
        const visible = [...order];
        if (preview !== null && !markings.has(preview)) {
            visible.push(preview);
        }
        const entities: VisualEntity[] = visible.map((key) => ({
            id: `mark-${key}`,
            type: "node" as const,
            label: `M${order.indexOf(key) >= 0 ? order.indexOf(key) : order.length}`,
            value: key,
            state: nodeState.get(key) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { marking: key, index: order.indexOf(key) },
        }));
        const visualEdges: VisualEdge[] = edges.map((edge) => ({
            id: edge.id,
            sourceId: `mark-${edge.from}`,
            targetId: `mark-${edge.to}`,
            label: edge.transition,
            state: "path" as const,
            directed: true,
        }));
        return {
            stepNumber: step++,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    const paint = (current: string | null, newest: string | null): void => {
        for (const key of order) {
            nodeState.set(
                key,
                key === current ? "comparing" : key === newest ? "highlight" : "visited",
            );
        }
        if (current !== null) {
            nodeState.set(current, "comparing");
        }
    };

    const enabled = (marking: Map<string, number>, transition: PetriTransition): boolean =>
        transition.inputs.every((place) => (marking.get(place) ?? 0) >= 1);

    const fire = (
        marking: Map<string, number>,
        transition: PetriTransition,
    ): Map<string, number> => {
        const next = copy(marking);
        for (const place of transition.inputs) {
            next.set(place, (next.get(place) ?? 0) - 1);
        }
        for (const place of transition.outputs) {
            next.set(place, (next.get(place) ?? 0) + 1);
        }
        return next;
    };

    yield snapshot(
        `Read the net: ${places.length} places, ${transitions.length} transitions, initial ${initialKey}.`,
        0,
        { places: places.length, transitions: transitions.length, markings: 1 },
    );

    const queue: string[] = [initialKey];
    paint(initialKey, null);
    yield snapshot(`Start the queue with the initial marking ${initialKey}.`, 1, {
        markings: 1,
        queue: queue.length,
    });

    let fired = 0;
    let checked = 0;
    let limitReached = false;

    while (queue.length > 0 && !limitReached) {
        const currentKey = queue.shift() as string;
        const current = markings.get(currentKey) as Map<string, number>;
        paint(currentKey, null);
        yield snapshot(`Pop ${currentKey} and check every transition.`, 2, {
            markings: order.length,
            queue: queue.length,
            checked,
        });

        for (let t = 0; t < transitions.length; t += 1) {
            const transition = transitions[t] as PetriTransition;
            checked += 1;
            const isEnabled = enabled(current, transition);
            paint(currentKey, null);
            yield snapshot(
                isEnabled
                    ? `${transition.name} is enabled: every input place has a token.`
                    : `${transition.name} is disabled: an input place is empty.`,
                3,
                { marking: currentKey, transition: transition.name, enabled: isEnabled, checked },
            );
            if (!isEnabled) {
                continue;
            }

            const next = fire(current, transition);
            const nextKey = keyOf(next);
            fired += 1;
            yield snapshot(`Fire ${transition.name}: ${currentKey} becomes ${nextKey}.`, 4, {
                from: currentKey,
                to: nextKey,
                transition: transition.name,
                fired,
            });

            const isNew = !markings.has(nextKey);
            if (isNew && order.length >= limit) {
                limitReached = true;
                continue;
            }
            if (isNew) {
                addMarking(nextKey, next);
                queue.push(nextKey);
            }
            const edgeId = `fire-${edges.length}-${transition.name}`;
            edges.push({ id: edgeId, from: currentKey, to: nextKey, transition: transition.name });
            paint(currentKey, isNew ? nextKey : null);
            yield snapshot(
                isNew
                    ? `Record the new marking ${nextKey} and its incoming edge.`
                    : `Marking ${nextKey} is already known; record the edge.`,
                5,
                { markings: order.length, edges: edges.length, newMarking: isNew },
            );
        }
    }

    paint(null, null);
    yield snapshot(
        limitReached
            ? `Queue stopped at the marking limit of ${limit}.`
            : "The queue is empty: every reachable marking has been expanded.",
        6,
        { markings: order.length, edges: edges.length, limitReached },
    );

    for (const key of order) {
        nodeState.set(key, "sorted");
    }
    yield snapshot(
        `Done: the reachability graph has ${order.length} markings and ${edges.length} firings.`,
        7,
        { markings: order.length, edges: edges.length, fired, checked, limitReached },
    );
}

const module: AlgorithmModule = {
    id: "petri-net-reachability",
    name: "Petri Net Reachability Graph",
    category: "graph",
    complexity: { time: "O(R (P + T I))", space: "O(R (P + E))" },
    defaultInput: {
        places: DEFAULT_PLACES,
        transitions: DEFAULT_TRANSITIONS,
        initial: DEFAULT_INITIAL,
        limit: 100,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read places, transitions, and the initial marking",
        "start the queue with the initial marking",
        "pop a marking and check each transition",
        "a transition is enabled when every input place has a token",
        "fire it: remove input tokens and add output tokens",
        "record the new marking and edge if unseen",
        "repeat until the queue is empty",
        "done: the reachability graph",
    ],
    education: {
        intuition:
            "Think of a Petri net as a board game: places are squares holding tokens, and transitions are moves that take tokens from some squares and put them on others. The reachability graph records every board position you can get to and every move that takes you there. Once that graph is built, questions like can two processes be in their critical section at once or can the system deadlock become ordinary graph questions.",
        invariants: [
            "Every vertex of the reachability graph is a marking obtained by firing transitions from the initial marking.",
            "Every edge is labeled by a transition that was enabled at its source marking.",
            "A transition only fires when each of its input places holds at least one token.",
        ],
        correctness:
            "Breadth-first exploration starts from the initial marking and, for every marking it pops, fires every enabled transition. The resulting marking is added exactly when it has not been seen before, and the firing edge is recorded. By induction every added marking is reachable, and every reachable marking is eventually queued because each firing from a reachable marking is examined. When the queue empties, the graph is exactly the reachable state space, up to the configured limit.",
        complexityRationale:
            "Let R be the number of reachable markings, P the places, and T the transitions. Each marking is popped once and each transition is checked against it, costing O(P) per check for token lookups and O(I) for firing, where I is the total number of input and output arcs. The graph stores R markings and at most R T edges, so memory is O(R (P + E)). Because a Petri net may have infinitely many reachable markings, the exploration is capped and the cap is reported.",
        uses: [
            "Verifying mutual exclusion and freedom from deadlock in concurrent systems",
            "Modeling workflows, resource allocation, and chemical reaction systems",
            "Generating the state space used by Petri net model checkers",
        ],
        references: [
            "C. A. Petri, Kommunikation mit Automaten, PhD thesis, University of Bonn, 1962",
            "T. Murata, Petri nets: properties, analysis and applications, Proceedings of the IEEE 77 (1989)",
            "W. Reisig, Petri Nets: An Introduction, Springer, 1985",
        ],
        workedExample:
            "With two processes sharing one semaphore, the initial marking has wait1 = wait2 = sem = 1. Firing enter1 moves the semaphore token to process 1's critical section, leaving wait1 empty. While process 1 is critical, enter2 is disabled because sem is empty, so the two critical sections can never both hold a token. Exiting returns the token, which produces a small cycle of five reachable markings.",
    },
};

export default module;
