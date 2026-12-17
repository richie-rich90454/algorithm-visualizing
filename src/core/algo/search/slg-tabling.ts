/**
 * slg-tabling.ts – SLG Tabling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SLG resolution is tabling for logic programs: every subgoal gets a table
 * entry that collects the answers derived for it so far. When a subgoal is
 * called again while its table is still being filled, the evaluator does not
 * recurse forever – it consumes the answers currently in the table and
 * suspends if there are none. Whenever a new answer lands, the subgoals that
 * depend on it are scheduled again, and the process repeats until the queue
 * drains at the least fixed point. This propositional instance shows the core
 * of SLG on the program p :- q, r.  q :- p.  q :- s.  r :- s.  s. where the
 * cycle between p and q would make plain SLD resolution loop.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(|rules| · |atoms| · iterations) – each answer is derived once
 *          and each dependent is revisited when an answer changes
 *   Space: O(|atoms|) for the tables plus the dependency graph
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The subgoal currently being evaluated is YELLOW (comparing).
 *   - A body atom being consumed is PINK (highlight).
 *   - An atom whose answer was derived turns GREEN (sorted).
 *   - A dependent that gets rescheduled is BLUE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Terminates on programs where SLD would loop, because each table entry
 *     is evaluated finitely many times with finitely many answers.
 *   - Answers are sound: every true entry has a derivation in the program.
 *   - For definite programs the table reaches the least fixed point, which is
 *     exactly the least model.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Rule {
    head: string;
    body: string[];
}

const RULES: Rule[] = [
    { head: "p", body: ["q", "r"] },
    { head: "q", body: ["p"] },
    { head: "q", body: ["s"] },
    { head: "r", body: ["s"] },
    { head: "s", body: [] },
];
const ATOMS = ["p", "q", "r", "s"];
const QUERY = "p";
const EDGES: VisualEdge[] = [];
for (const rule of RULES) {
    for (const bodyAtom of rule.body) {
        const id = `edge-${rule.head}-${bodyAtom}`;
        if (!EDGES.some((edge) => edge.id === id)) {
            EDGES.push({
                id,
                sourceId: `node-${rule.head}`,
                targetId: `node-${bodyAtom}`,
                label: "",
                state: "idle",
                directed: true,
            });
        }
    }
}

interface TableEntry {
    answer: boolean;
}

function makeNodes(
    table: Map<string, TableEntry>,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    return ATOMS.map((atom, index) => ({
        id: `node-${atom}`,
        type: "node" as const,
        label: `${atom}:${table.get(atom)?.answer ? "true" : "open"}`,
        value: index,
        state: states.get(atom) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { atom, answer: table.get(atom)?.answer ?? false },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { query?: string } | null) ?? {};
    const query = typeof task.query === "string" && ATOMS.includes(task.query) ? task.query : QUERY;

    const table = new Map<string, TableEntry>();
    const dependents = new Map<string, Set<string>>();
    const queue: string[] = [];
    const inQueue = new Set<string>();
    let step = 0;

    const answers = (): Record<string, MetaValue> => {
        const result: Record<string, MetaValue> = {};
        for (const atom of ATOMS) result[atom] = table.get(atom)?.answer ?? false;
        return result;
    };

    const frame = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState>,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeNodes(table, states),
        edges: EDGES,
        description,
        codeLineNumber,
        layout: "graph",
        meta: {
            query,
            entries: table.size,
            queued: queue.length,
            answers: answers(),
            ...extra,
        },
    });

    function* ensure(atom: string, reason: string): Generator<VisualFrame, void, unknown> {
        if (table.has(atom)) return;
        table.set(atom, { answer: false });
        queue.push(atom);
        inQueue.add(atom);
        yield frame(
            `Creating a table entry for ${atom} (${reason}).`,
            1,
            new Map([[atom, "highlight"]]),
            {
                atom,
            },
        );
        step += 1;
    }

    yield frame(
        `SLG resolves the goal ${query} with an empty answer table.`,
        0,
        new Map([[query, "comparing"]]),
        {
            atom: query,
        },
    );
    step += 1;

    yield* ensure(query, "the initial goal");

    while (queue.length > 0) {
        const atom = queue.shift() as string;
        inQueue.delete(atom);

        for (const rule of RULES.filter((entry) => entry.head === atom)) {
            yield frame(
                `Evaluating the rule ${rule.head} :- ${rule.body.join(", ") || "true"} for ${atom}.`,
                2,
                new Map([[atom, "comparing"]]),
                { atom, rule: `${rule.head}:-${rule.body.join(",")}` },
            );
            step += 1;

            let allAnswered = true;
            for (const bodyAtom of rule.body) {
                yield* ensure(bodyAtom, `body of ${atom}`);
                if (!dependents.has(bodyAtom)) dependents.set(bodyAtom, new Set());
                dependents.get(bodyAtom)?.add(atom);

                const answered = table.get(bodyAtom)?.answer ?? false;
                yield frame(
                    `Consuming ${bodyAtom} for ${atom}: ${answered ? "its answer is true" : "no answer yet, so suspend"}.`,
                    3,
                    new Map([
                        [bodyAtom, "highlight"],
                        [atom, "comparing"],
                    ]),
                    { atom, bodyAtom, answered },
                );
                step += 1;
                if (!answered) {
                    allAnswered = false;
                    break;
                }
            }

            if (allAnswered && !table.get(atom)?.answer) {
                table.get(atom)!.answer = true;
                yield frame(
                    `Every body atom of ${atom} is answered, so ${atom} becomes true.`,
                    4,
                    new Map([[atom, "sorted"]]),
                    { atom },
                );
                step += 1;

                for (const dependent of dependents.get(atom) ?? []) {
                    const alreadyQueued = inQueue.has(dependent);
                    if (!alreadyQueued) {
                        queue.push(dependent);
                        inQueue.add(dependent);
                    }
                    yield frame(
                        `${dependent} depends on ${atom}, so it is ${alreadyQueued ? "still queued" : "rescheduled"}.`,
                        5,
                        new Map([
                            [atom, "sorted"],
                            [dependent, "visited"],
                        ]),
                        { atom, dependent },
                    );
                    step += 1;
                }
            }
        }
    }

    yield frame(
        "The queue is empty: every subgoal has reached its fixed-point answer.",
        6,
        new Map(
            ATOMS.filter((atom) => table.get(atom)?.answer).map(
                (atom) => [atom, "sorted"] as [string, EntityState],
            ),
        ),
        { fixedPoint: true },
    );
    step += 1;

    yield frame(
        `Done: the goal ${query} is ${table.get(query)?.answer ? "true" : "false"} with answers ${ATOMS.filter((atom) => table.get(atom)?.answer).join(", ")}.`,
        7,
        new Map(
            ATOMS.map(
                (atom) =>
                    [atom, table.get(atom)?.answer ? "sorted" : "idle"] as [string, EntityState],
            ),
        ),
        { answer: table.get(query)?.answer ?? false },
    );
}

/** The SLG Tabling module, registered with the engine. */
const module: AlgorithmModule = {
    id: "slg-tabling",
    name: "SLG Tabling",
    category: "searching",
    complexity: { time: "O(r·a·iterations)", space: "O(a)" },
    defaultInput: { query: "p" },
    visualType: "graph",
    run,
    pseudocode: [
        "start: goal atom G, empty answer table",
        "create a table entry for each new subgoal",
        "evaluate each rule whose head is the current subgoal",
        "for each body atom: consume its answers, suspending if none yet",
        "if every body atom has an answer, add the head's answer",
        "when an answer changes, reschedule the atoms that depend on it",
        "repeat until the queue is empty (fixed point)",
        "done: return the answers recorded for G",
    ],
    education: {
        intuition:
            "Tabling is memoization for logic programs. The first call to a subgoal opens a table and starts filling it; a recursive call to the same subgoal simply reads what is there so far instead of unfolding forever. New answers wake up the callers that were waiting on them, and the process settles at the least fixed point.",
        invariants: [
            "A table entry is true only if some rule body has been fully satisfied.",
            "An atom is never set back to false once it becomes true.",
            "Every atom that depends on a changed answer is scheduled for another look.",
        ],
        correctness:
            "The immediate consequence operator is monotone: adding true atoms can only make more rule bodies true. Tabling starts from the empty set and repeatedly applies every rule whose body is already answered, which is exactly Kleene iteration. Monotonicity guarantees that answers are sound and that the iteration only grows; finitely many atoms mean it terminates, and at termination no rule can add anything, so the table is the least fixed point and therefore the least model of the program.",
        complexityRationale:
            "Each of the a atoms is evaluated once per answer change, and each evaluation scans the rules for that head plus their body atoms, so the work is bounded by O(r·a·iterations). The tables and dependency sets use O(a) space. On the cyclic example the iteration count stays constant, which is the point of tabling compared with an unbounded SLD derivation.",
        uses: [
            "Datalog and deductive databases",
            "Static program analysis that needs a fixed point",
            "Parsing and natural-language grammars with left recursion",
        ],
        references: [
            "Chen and Warren, Tabled Evaluation with Delaying for General Logic Programs, Journal of the ACM, 1996",
            "Swift and Warren, An Abstract Machine for SLG Resolution, ILPS, 1994",
            "Abiteboul, Hull, and Vianu, Foundations of Databases",
        ],
        workedExample:
            "For p :- q, r.  q :- p.  q :- s.  r :- s.  s. the evaluator opens a table for p, suspends on q, opens q, suspends on p but derives q from s, derives r from s, and finally derives p from q and r. SLD resolution would instead alternate p, q, p, q forever.",
    },
};

export default module;
