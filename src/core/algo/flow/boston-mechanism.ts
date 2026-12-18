/**
 * boston-mechanism.ts – Boston Mechanism (School Choice)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Boston mechanism assigns students to schools in rounds of immediate
 * acceptance. In each round every unassigned student applies to their highest
 * ranked school that has not rejected them yet. Each school ranks its
 * applicants by priority and fills its remaining seats, accepting the best
 * ones and rejecting the rest. Accepted students are finished; rejected ones
 * move down their list. Unlike deferred acceptance, a school never reconsiders
 * an earlier acceptance, so applying early matters.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds · (students + seats)) – at most one round per list entry
 *   Space: O(students · schools)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Students and schools are NODE entities in a bipartite graph.
 *   - Current proposals are YELLOW (comparing) directed edges.
 *   - Final assignments are GREEN (sorted) directed edges.
 *   - A school's label shows used seats over capacity.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic: priorities and list order break every tie.
 *   - The outcome is not necessarily stable, unlike deferred acceptance.
 *   - Every accepted student keeps the seat for the rest of the run.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface BostonInput {
    students?: string[];
    schools?: string[];
    capacities?: number[];
    studentPrefs?: string[][];
    schoolPriorities?: string[][];
}

/**
 * The Boston mechanism generator.
 *
 * @param input `{ students, schools, capacities, studentPrefs, schoolPriorities }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BostonInput | null) ?? {};
    const students = task.students ?? ["s0", "s1", "s2", "s3", "s4"];
    const schools = task.schools ?? ["A", "B", "C"];
    const capacities = task.capacities ?? [2, 2, 1];
    const studentPrefs = task.studentPrefs ?? [
        ["A", "B", "C"],
        ["A", "C", "B"],
        ["B", "A", "C"],
        ["A", "B", "C"],
        ["C", "B", "A"],
    ];
    const schoolPriorities = task.schoolPriorities ?? [
        ["s2", "s0", "s3", "s1", "s4"],
        ["s1", "s3", "s2", "s4", "s0"],
        ["s4", "s2", "s0", "s1", "s3"],
    ];

    const assigned = new Map<string, string>();
    const seatsUsed = schools.map(() => 0);
    const nextChoice = students.map(() => 0);

    const studentNodes: VisualEntity[] = students.map((label) => ({
        id: `node-${label}`,
        type: "node" as const,
        label,
        value: label,
        state: "unvisited" as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label, side: "student" },
    }));

    const assignmentEdges = (): VisualEdge[] =>
        [...assigned.entries()].map(([student, school], index) => ({
            id: `assigned-${index}`,
            sourceId: `node-${student}`,
            targetId: `node-${school}`,
            label: "seat",
            state: "sorted" as EntityState,
            directed: true,
        }));

    const proposalEdges = (proposals: Array<[string, string]>): VisualEdge[] =>
        proposals.map(([student, school], index) => ({
            id: `proposal-${index}`,
            sourceId: `node-${student}`,
            targetId: `node-${school}`,
            label: "apply",
            state: "comparing" as EntityState,
            directed: true,
        }));

    const entities = (): VisualEntity[] => [
        ...studentNodes.map((node) => ({ ...node })),
        ...schools.map((school, index) => ({
            id: `node-${school}`,
            type: "node" as const,
            label: `${school} [${seatsUsed[index] ?? 0}/${capacities[index] ?? 0}]`,
            value: school,
            state: (seatsUsed[index] === capacities[index] ? "sorted" : "unvisited") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { label: school, side: "school" },
        })),
    ];

    const summary = (): string[] =>
        [...assigned.entries()].map(([student, school]) => `${student}-${school}`);

    let step = 0;
    yield {
        stepNumber: step,
        entities: entities(),
        edges: [],
        description: `Boston mechanism with ${students.length} students and ${capacities.reduce((a, b) => a + b, 0)} seats.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { round: 0, assigned: 0, seats: capacities.reduce((a, b) => a + b, 0) },
    };
    step += 1;

    let round = 0;
    for (;;) {
        const active = students.filter(
            (student) =>
                !assigned.has(student) &&
                nextChoice[students.indexOf(student)]! <
                    (studentPrefs[students.indexOf(student)]?.length ?? 0),
        );
        if (active.length === 0) {
            break;
        }
        round += 1;

        const rawProposals: Array<[string, string]> = active.map((student) => {
            const index = students.indexOf(student);
            const school = studentPrefs[index]?.[nextChoice[index]!] ?? "";
            return [student, school];
        });
        const proposals = rawProposals.filter(([, target]) => schools.includes(target));

        yield {
            stepNumber: step,
            entities: entities(),
            edges: [...assignmentEdges(), ...proposalEdges(proposals)],
            description: `Round ${round}: ${proposals.length} students apply to their next choice.`,
            codeLineNumber: 1,
            layout: "graph",
            meta: { round, proposals: proposals.length },
        };
        step += 1;

        const rejected: string[] = rawProposals
            .filter(([, target]) => !schools.includes(target))
            .map(([student]) => student);
        for (let schoolIndex = 0; schoolIndex < schools.length; schoolIndex += 1) {
            const school = schools[schoolIndex] as string;
            const applicants = proposals
                .filter(([, target]) => target === school)
                .map(([student]) => student);
            if (applicants.length === 0) {
                continue;
            }
            const priority = schoolPriorities[schoolIndex] ?? [];
            const ranked = [...applicants].sort((a, b) => {
                const ra = priority.indexOf(a);
                const rb = priority.indexOf(b);
                return (ra < 0 ? priority.length : ra) - (rb < 0 ? priority.length : rb);
            });
            const free = Math.max(
                0,
                (capacities[schoolIndex] ?? 0) - (seatsUsed[schoolIndex] ?? 0),
            );
            const accepted = ranked.slice(0, free);
            const turnedAway = ranked.slice(free);
            for (const student of accepted) {
                assigned.set(student, school);
            }
            seatsUsed[schoolIndex] = (seatsUsed[schoolIndex] ?? 0) + accepted.length;
            rejected.push(...turnedAway);
            yield {
                stepNumber: step,
                entities: entities(),
                edges: [
                    ...assignmentEdges(),
                    ...proposalEdges(proposals.filter(([, t]) => t === school)),
                ],
                description:
                    accepted.length > 0
                        ? `${school} admits ${accepted.join(", ")} and rejects ${turnedAway.length === 0 ? "nobody" : turnedAway.join(", ")}.`
                        : `${school} is full and rejects ${turnedAway.join(", ")}.`,
                codeLineNumber: 2,
                layout: "graph",
                meta: { round, school, admitted: accepted.length },
            };
            step += 1;
        }

        for (const student of rejected) {
            const index = students.indexOf(student);
            nextChoice[index] = (nextChoice[index] ?? 0) + 1;
        }
        yield {
            stepNumber: step,
            entities: entities(),
            edges: assignmentEdges(),
            description:
                rejected.length > 0
                    ? `Rejected students ${rejected.join(", ")} move to their next choice.`
                    : "Every applicant was accepted this round.",
            codeLineNumber: 3,
            layout: "graph",
            meta: { round, rejected: rejected.length },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: entities(),
            edges: assignmentEdges(),
            description: `Round ${round} complete: ${assigned.size} students placed, continuing until nobody is rejected.`,
            codeLineNumber: 4,
            layout: "graph",
            meta: { round, assigned: assigned.size },
        };
        step += 1;
    }

    const unassigned = students.filter((student) => !assigned.has(student));
    yield {
        stepNumber: step,
        entities: entities(),
        edges: assignmentEdges(),
        description:
            unassigned.length === 0
                ? `All students assigned: ${summary().join(", ")}.`
                : `Final assignment ${summary().join(", ")}; unassigned: ${unassigned.join(", ")}.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: {
            assignments: summary(),
            unassigned: unassigned.join(","),
            assigned: assigned.size,
        },
    };
}

/** The Boston mechanism module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Run a sequence of rounds. In each round, unassigned students apply to their best remaining school, and each school fills what is left of its capacity with the applicants it ranks highest. Accepted students stop; rejected ones lower their sights. Because seats are committed immediately, the order of preferences matters more than in deferred acceptance.",
        invariants: [
            "An accepted student keeps the seat for the rest of the run.",
            "A school never exceeds its capacity.",
            "Every application goes to the student's highest-ranked school that has not rejected them.",
        ],
        correctness:
            "Each round removes at least one student from the pool when a rejection happens, and a student with no rejection simply stays assigned, so the process terminates after finitely many rounds. Seat counts only increase up to capacity, and assignments only come from a school that ranked the student within its free seats. When the loop ends every unassigned student has exhausted their list.",
        complexityRationale:
            "Each student is rejected at most once per school on their list, so there are O(students · schools) proposals in total. Sorting a school's applicants by priority is bounded by the number of seats plus rejections, giving O(rounds · (students + seats)) time with the lists stored explicitly. Preferences and priorities take O(students · schools) space.",
        uses: [
            "School choice systems that value simplicity and immediate acceptance",
            "Course allocation where departments rank students by priority",
            "Teaching strategy-proofness versus stability in matching markets",
        ],
        references: [
            "Abdulkadiroglu and Sonmez, School Choice: A Mechanism Design Approach, 2003",
            "Roth and Sotomayor, Two-Sided Matching, 1990",
        ],
        workedExample:
            "With schools A (2 seats), B (2), C (1), student s0 ranks A first and s2 also ranks A first. If A's priority list puts s2 above s0, A accepts both when two seats are free. When s3 also applies to A later, A is full and s3 is rejected to B. Immediate acceptance means s3 cannot displace an earlier, lower-priority admit.",
    },
    id: "boston-mechanism",
    name: "Boston Mechanism",
    category: "flow",
    complexity: { time: "O(rounds·(n+m))", space: "O(n·m)" },
    defaultInput: {
        students: ["s0", "s1", "s2", "s3", "s4"],
        schools: ["A", "B", "C"],
        capacities: [2, 2, 1],
        studentPrefs: [
            ["A", "B", "C"],
            ["A", "C", "B"],
            ["B", "A", "C"],
            ["A", "B", "C"],
            ["C", "B", "A"],
        ],
        schoolPriorities: [
            ["s2", "s0", "s3", "s1", "s4"],
            ["s1", "s3", "s2", "s4", "s0"],
            ["s4", "s2", "s0", "s1", "s3"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize every student as unassigned and every school seat as open",
        "each unassigned student applies to the highest-ranked school not yet rejected",
        "each school ranks its applicants by priority and fills seats up to capacity",
        "students not admitted are rejected and cross that school off",
        "repeat the rounds until no rejected student has another school on the list",
        "done: report the final assignment and seat usage",
    ],
};

export default module;
