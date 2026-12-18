/**
 * quadratic-funding.ts - Quadratic Funding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Quadratic funding (QF) is a matching mechanism for public-good projects.
 * Each project collects direct contributions, and a shared matching pool is
 * split in proportion to a quadratic score:
 *
 *   match(p) = (Σ_i sqrt(c_ip))^2 - Σ_i c_ip
 *
 * The score rewards many small contributors over one large one: two gifts of
 * 4 and 9 produce (2 + 3)^2 - 13 = 12 of matching, while a single gift of 13
 * produces none. The pool is distributed as pool * match(p) / Σ match.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(c + p) for c contributions across p projects
 *   Space: O(p) for the running totals and square-root sums
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per project shows its direct total and its matching score.
 *   - A contribution being applied is YELLOW (comparing).
 *   - Projects that grow their matching are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The square-root transform is the entire idea: it makes matching convex.
 *   - Direct contributions stay with the project; only the pool is matched.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Contribution = [string, string, number];

/**
 * The quadratic funding generator.
 *
 * @param input `{ pool, projects, contributions }` where each contribution is
 *        `[contributor, project, amount]`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            pool?: number;
            projects?: string[];
            contributions?: Contribution[];
        } | null) ?? {};
    const pool = task.pool ?? 100;
    const projects = task.projects ?? ["Park", "Library", "Clinic"];
    const contributions: Contribution[] = task.contributions ?? [
        ["alice", "Park", 4],
        ["bob", "Park", 9],
        ["carol", "Park", 1],
        ["alice", "Library", 16],
        ["bob", "Library", 4],
        ["carol", "Clinic", 25],
        ["dave", "Clinic", 1],
    ];

    const totals = new Map<string, number>(projects.map((p) => [p, 0]));
    const sqrtSums = new Map<string, number>(projects.map((p) => [p, 0]));
    const matches = new Map<string, number>(projects.map((p) => [p, 0]));

    const recomputeMatch = (project: string): number => {
        const total = totals.get(project) ?? 0;
        const root = sqrtSums.get(project) ?? 0;
        const value = root * root - total;
        matches.set(project, value);
        return value;
    };

    let step = 0;

    const makeCells = (
        states: Map<string, EntityState> = new Map(),
        allocations?: Map<string, number>,
    ): VisualEntity[] =>
        projects.map((project, index) => {
            const total = totals.get(project) ?? 0;
            const match = matches.get(project) ?? 0;
            const allocation = allocations?.get(project);
            const label =
                allocation === undefined
                    ? `${project} total ${total} match ${match.toFixed(2)}`
                    : `${project} ${allocation.toFixed(2)}`;
            return {
                id: `project-${index}`,
                type: "cell" as const,
                label,
                value: allocation ?? match,
                state: states.get(project) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, project, total, match },
            };
        });

    // Frame 0: every project starts empty.
    yield {
        stepNumber: step,
        entities: makeCells(),
        edges: [],
        description: `Quadratic funding with a matching pool of ${pool} across ${projects.length} projects.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { pool, projects: projects.slice() },
    };
    step += 1;

    for (const [contributor, rawProject, rawAmount] of contributions) {
        const project = String(rawProject);
        const amount = Math.max(0, Number(rawAmount) || 0);
        if (!totals.has(project)) {
            continue;
        }

        const states = new Map<string, EntityState>([[project, "comparing"]]);
        yield {
            stepNumber: step,
            entities: makeCells(states),
            edges: [],
            description: `${contributor} contributes ${amount} to ${project}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { pool, contributor, project, amount },
        };
        step += 1;

        totals.set(project, (totals.get(project) ?? 0) + amount);
        recomputeMatch(project);
        yield {
            stepNumber: step,
            entities: makeCells(states),
            edges: [],
            description: `Direct total for ${project} is now ${totals.get(project)}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { pool, project, total: totals.get(project) ?? 0 },
        };
        step += 1;

        sqrtSums.set(project, (sqrtSums.get(project) ?? 0) + Math.sqrt(amount));
        recomputeMatch(project);
        yield {
            stepNumber: step,
            entities: makeCells(new Map([[project, "active"]])),
            edges: [],
            description: `Square-root sum for ${project} is now ${(sqrtSums.get(project) ?? 0).toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { pool, project, sqrtSum: sqrtSums.get(project) ?? 0 },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(new Map([[project, "sorted"]])),
            edges: [],
            description: `Quadratic matching for ${project}: (${(sqrtSums.get(project) ?? 0).toFixed(4)})^2 - ${totals.get(project)} = ${(matches.get(project) ?? 0).toFixed(2)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: {
                pool,
                project,
                match: matches.get(project) ?? 0,
                matches: projects.map((p) => matches.get(p) ?? 0),
            },
        };
        step += 1;
    }

    const matchTotal = projects.reduce((sum, p) => sum + Math.max(0, matches.get(p) ?? 0), 0);
    const allocations = new Map<string, number>();
    for (const project of projects) {
        const share =
            matchTotal > 0 ? (Math.max(0, matches.get(project) ?? 0) / matchTotal) * pool : 0;
        allocations.set(project, share);
    }

    yield {
        stepNumber: step,
        entities: makeCells(new Map(projects.map((p) => [p, "path" as EntityState])), allocations),
        edges: [],
        description: `Total matching ${matchTotal.toFixed(2)} is scaled to the ${pool} pool.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: {
            pool,
            matchTotal,
            allocations: projects.map((p) => allocations.get(p) ?? 0),
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(
            new Map(projects.map((p) => [p, "sorted" as EntityState])),
            allocations,
        ),
        edges: [],
        description: `Distribution complete: ${projects.map((p) => `${p} ${(allocations.get(p) ?? 0).toFixed(2)}`).join(", ")}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: {
            pool,
            matchTotal,
            allocations: projects.map((p) => allocations.get(p) ?? 0),
            totals: projects.map((p) => totals.get(p) ?? 0),
        },
    };
}

/** The Quadratic Funding module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Quadratic funding pools many small contributions into a large matching signal. Each project scores the square of the sum of square roots of its gifts, minus the gifts themselves, so the matching grows with the number of distinct contributors rather than the raw amount. The pool is then divided in proportion to those scores.",
        invariants: [
            "A project's matching score equals (sum of square roots)^2 minus its direct total.",
            "Splitting one gift into two equal gifts from different contributors increases the score.",
            "The normalized allocations sum to the matching pool when any score is positive.",
        ],
        correctness:
            "The score is the square of an L2 norm minus an L1 term. By convexity, fixed total contribution is rewarded most when it is spread over many independent contributors. Scaling the nonnegative scores by their sum distributes exactly the pool, preserving the relative order of projects.",
        complexityRationale:
            "Each contribution updates one project's total and square-root sum in constant time, and the final scaling touches each project once, so the work is linear in contributions plus projects. Storage is one record per project.",
        uses: [
            "Public-goods funding in open-source and civic grant programs",
            "Matching funds for community projects",
            "Analyzing collusion resistance and sybil resistance in grant design",
        ],
        references: [
            'Buterin, Hitzig, and Weyl, "A Flexible Design for Funding Public Goods", Management Science 2019',
            'Lalley and Weyl, "Quadratic Voting: How Mechanism Design Can Radicalize Democracy", AEA Papers and Proceedings 2018',
        ],
        workedExample:
            "A project receives 4 from alice and 9 from bob. The square-root sum is 2 + 3 = 5, so the matching is 25 - 13 = 12. A single gift of 13 gives a square-root sum of sqrt(13), whose square minus 13 is zero. The many-small-contributors case therefore earns all 12 units of matching.",
    },
    id: "quadratic-funding",
    name: "Quadratic Funding",
    category: "flow",
    complexity: { time: "O(c + p)", space: "O(p)" },
    defaultInput: {
        pool: 100,
        projects: ["Park", "Library", "Clinic"],
        contributions: [
            ["alice", "Park", 4],
            ["bob", "Park", 9],
            ["carol", "Park", 1],
            ["alice", "Library", 16],
            ["bob", "Library", 4],
            ["carol", "Clinic", 25],
            ["dave", "Clinic", 1],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize each project: direct total 0, square-root sum 0",
        "for each contribution (contributor, project, amount)",
        "add amount to the project's direct total",
        "add sqrt(amount) to the project's square-root sum",
        "matching = (square-root sum)^2 - direct total",
        "scale matching scores to the pool and split across projects",
        "done: report each project's matching allocation",
    ],
};

export default module;
