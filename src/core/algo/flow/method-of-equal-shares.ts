/**
 * method-of-equal-shares.ts - Method of Equal Shares (Participatory Budgeting)
 *
 * Every voter starts with an equal slice of a fixed budget. Projects are
 * funded one at a time. For a project of cost c supported by voters with
 * remaining budgets b_i, its price rho is the per-supporter charge that
 * exactly covers c, capped at each supporter's remaining budget: the smallest
 * rho with sum of min(b_i, rho) equal to c. Only projects with rho at most one
 * voter's initial share are affordable, and the affordable project with the
 * smallest rho is funded next. Supporters pay min(b_i, rho), so expensive
 * projects backed by few voters wait until the cheap ones are gone.
 *
 * Time O(projects^2 * voters log voters); space O(voters + projects).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface BudgetInput {
    voters?: string[];
    projects?: string[];
    costs?: number[];
    approvals?: number[][];
    budget?: number;
}

const DEFAULT_COSTS = [60, 40, 30, 50];
const DEFAULT_APPROVALS = [
    [0, 1, 2],
    [1, 2, 3],
    [0, 3],
    [0, 1],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BudgetInput | null) ?? {};
    const projectCount = Math.max(
        1,
        Math.min(
            8,
            Array.isArray(task.costs) && task.costs.length > 0
                ? task.costs.length
                : DEFAULT_COSTS.length,
        ),
    );
    const names =
        Array.isArray(task.projects) && task.projects.length >= projectCount
            ? task.projects.slice(0, projectCount).map((name) => String(name))
            : Array.from({ length: projectCount }, (_, index) => `P${index}`);
    const costs = Array.from({ length: projectCount }, (_, index) => {
        const cost = Number(task.costs?.[index] ?? DEFAULT_COSTS[index] ?? 1);
        return Number.isFinite(cost) && cost > 0 ? cost : 1;
    });
    const rawApprovals = Array.isArray(task.approvals) ? task.approvals : DEFAULT_APPROVALS;
    let voterCount = Array.isArray(task.voters) ? task.voters.length : 0;
    for (const list of rawApprovals) {
        if (Array.isArray(list))
            for (const voter of list)
                voterCount = Math.max(voterCount, Math.floor(Number(voter)) + 1);
    }
    voterCount = Math.max(1, Math.min(12, voterCount));
    const voterNames =
        Array.isArray(task.voters) && task.voters.length >= voterCount
            ? task.voters.slice(0, voterCount).map((name) => String(name))
            : Array.from({ length: voterCount }, (_, index) => `V${index}`);
    const approvals: number[][] = Array.from({ length: projectCount }, (_, project) => {
        const list = rawApprovals[project];
        const seen = new Set<number>();
        const out: number[] = [];
        if (Array.isArray(list)) {
            for (const entry of list) {
                const voter = Math.floor(Number(entry));
                if (
                    Number.isInteger(voter) &&
                    voter >= 0 &&
                    voter < voterCount &&
                    !seen.has(voter)
                ) {
                    seen.add(voter);
                    out.push(voter);
                }
            }
        }
        return out;
    });
    const budget =
        Number.isFinite(Number(task.budget)) && Number(task.budget) > 0 ? Number(task.budget) : 120;
    const share = budget / voterCount;
    const remaining = Array.from({ length: voterCount }, () => share);
    const funded: number[] = [];
    const rho = new Array<number>(projectCount).fill(Infinity);

    const priceOf = (project: number): number => {
        const supporters =
            approvals[project]?.filter((voter) => (remaining[voter] ?? 0) > 1e-9) ?? [];
        const available = supporters.reduce((sum, voter) => sum + (remaining[voter] ?? 0), 0);
        if (supporters.length === 0 || available + 1e-9 < (costs[project] ?? 0)) return Infinity;
        const sorted = supporters.map((voter) => remaining[voter] ?? 0).sort((a, b) => a - b);
        let prefix = 0;
        for (let k = 0; k < sorted.length; k += 1) {
            const rhoCandidate = ((costs[project] ?? 0) - prefix) / (sorted.length - k);
            const upper = sorted[k] ?? 0;
            const lower = k === 0 ? 0 : (sorted[k - 1] ?? 0);
            if (rhoCandidate <= upper + 1e-9 && rhoCandidate >= lower - 1e-9)
                return Math.max(0, rhoCandidate);
            prefix += upper;
        }
        return Infinity;
    };

    const cells = (chosen: number, highlightVoter: number, final: boolean): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        for (let voter = 0; voter < voterCount; voter += 1) {
            entities.push({
                id: `cell-v-${voter}`,
                type: "cell" as const,
                label: `${voterNames[voter]} ${(remaining[voter] ?? 0).toFixed(2)}`,
                value: remaining[voter] ?? 0,
                state: (voter === highlightVoter
                    ? "comparing"
                    : (remaining[voter] ?? 0) > 1e-9
                      ? "visited"
                      : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row: voter,
                    col: 0,
                    kind: "voter",
                    index: voter,
                    budget: remaining[voter] ?? 0,
                    share,
                },
            });
        }
        for (let project = 0; project < projectCount; project += 1) {
            const isFunded = funded.includes(project);
            const value = rho[project] ?? Infinity;
            entities.push({
                id: `cell-p-${project}`,
                type: "cell" as const,
                label: `${names[project]} cost ${costs[project]} rho ${Number.isFinite(value) ? value.toFixed(2) : "inf"}`,
                value: isFunded ? 1 : Number.isFinite(value) ? value : -1,
                state: (project === chosen
                    ? "pivot"
                    : isFunded
                      ? "sorted"
                      : Number.isFinite(value)
                        ? "highlight"
                        : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row: voterCount + project,
                    col: 1,
                    kind: "project",
                    index: project,
                    cost: costs[project] ?? 0,
                    rho: Number.isFinite(value) ? value : -1,
                    funded: isFunded,
                },
            });
        }
        entities.push({
            id: "cell-total",
            type: "cell" as const,
            label: `spent ${(budget - remaining.reduce((a, b) => a + b, 0)).toFixed(2)} of ${budget}`,
            value: budget - remaining.reduce((a, b) => a + b, 0),
            state: (final ? "sorted" : "unvisited") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                row: voterCount + projectCount,
                col: 0,
                kind: "total",
                spent: budget - remaining.reduce((a, b) => a + b, 0),
                budget,
            },
        });
        return entities;
    };

    const meta = (
        round: number,
        extra: Record<string, number | number[] | string[] | boolean> = {},
    ) => ({
        round,
        voters: voterCount,
        projects: projectCount,
        share,
        budget,
        remaining: remaining.map((value) => value),
        funded: [...funded],
        rho: rho.map((value) => (Number.isFinite(value) ? value : -1)),
        spent: budget - remaining.reduce((a, b) => a + b, 0),
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: cells(-1, -1, false),
        edges: [],
        description: `${voterCount} voters divide a budget of ${budget} across ${projectCount} projects.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(0),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: cells(-1, -1, false),
        edges: [],
        description: `Each voter receives an equal share of ${share.toFixed(2)}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: meta(0),
    };
    step += 1;

    let round = 0;
    for (;;) {
        round += 1;
        for (let project = 0; project < projectCount; project += 1) {
            rho[project] = funded.includes(project) ? Infinity : priceOf(project);
        }
        yield {
            stepNumber: step,
            entities: cells(-1, -1, false),
            edges: [],
            description: `Round ${round}: prices are ${rho.map((price, project) => `${names[project]}=${Number.isFinite(price) ? price.toFixed(2) : "inf"}`).join(", ")}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta(round),
        };
        step += 1;

        const affordable = rho
            .map((price, project) => ({ price, project }))
            .filter((entry) => Number.isFinite(entry.price) && entry.price <= share + 1e-9);
        yield {
            stepNumber: step,
            entities: cells(-1, -1, false),
            edges: [],
            description:
                affordable.length > 0
                    ? `Affordable projects at or below the share ${share.toFixed(2)}: ${affordable.map((entry) => names[entry.project]).join(", ")}.`
                    : "No remaining project is affordable at the equal share.",
            codeLineNumber: 3,
            layout: "grid",
            meta: meta(round, { affordable: affordable.map((entry) => entry.project) }),
        };
        step += 1;

        if (affordable.length === 0) break;
        let choice = affordable[0];
        for (const entry of affordable) {
            if (
                entry.price < (choice?.price ?? Infinity) - 1e-9 ||
                (Math.abs(entry.price - (choice?.price ?? Infinity)) <= 1e-9 &&
                    entry.project < (choice?.project ?? 0))
            ) {
                choice = entry;
            }
        }
        const chosen = choice?.project ?? 0;
        const chosenPrice = choice?.price ?? 0;
        funded.push(chosen);
        yield {
            stepNumber: step,
            entities: cells(chosen, -1, false),
            edges: [],
            description: `Funding ${names[chosen]} at a price of ${chosenPrice.toFixed(2)} per supporter.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: meta(round, { chosen, price: chosenPrice }),
        };
        step += 1;

        const supporters =
            approvals[chosen]?.filter((voter) => (remaining[voter] ?? 0) > 1e-9) ?? [];
        const payments = new Array<number>(voterCount).fill(0);
        for (const voter of supporters) {
            const payment = Math.min(remaining[voter] ?? 0, chosenPrice);
            payments[voter] = payment;
            remaining[voter] = (remaining[voter] ?? 0) - payment;
        }
        yield {
            stepNumber: step,
            entities: cells(-1, supporters[0] ?? -1, false),
            edges: [],
            description: `${supporters.length} supporters pay, leaving budgets ${remaining.map((value) => value.toFixed(2)).join(", ")}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: meta(round, { chosen, payments }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: cells(-1, -1, false),
            edges: [],
            description: "Recomputing prices with the reduced budgets.",
            codeLineNumber: 6,
            layout: "grid",
            meta: meta(round),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: cells(-1, -1, true),
        edges: [],
        description: `Funded ${funded.map((project) => names[project]).join(", ") || "nothing"}; ${(budget - remaining.reduce((a, b) => a + b, 0)).toFixed(2)} spent and ${remaining.reduce((a, b) => a + b, 0).toFixed(2)} left unspent.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: meta(round, { leftover: remaining.reduce((a, b) => a + b, 0), complete: true }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of the budget as a pile of tokens split equally among voters. A project is bought only when its supporters can cover the cost from their own tokens, and the price per supporter is the smallest fair charge that does so, capped by each person's remaining tokens. Cheap projects with many backers get funded first, and a project nobody can afford waits. Unspent tokens stay with their voters.",
        invariants: [
            "Every voter's remaining budget stays between zero and the initial share.",
            "The payments for a funded project sum exactly to its cost.",
            "A project is funded only when its price is at most the initial share.",
            "Funded projects never receive money twice.",
        ],
        correctness:
            "The price rho solves sum of min(b_i, rho) = cost over the current supporters, which is a monotone equation in rho, so the computed value is exactly the per-supporter charge that covers the project. Choosing the smallest affordable rho funds the project that is cheapest in equal-share terms. Since each funding strictly reduces the total remaining budget and the funded set grows, the loop terminates. At termination no remaining project has price at or below the share, so the outcome satisfies the equal-shares stopping condition, and the final leftover is simply the sum of unspent voter budgets.",
        complexityRationale:
            "Each round reprices every unfunded project, and pricing sorts its supporters, O(projects * voters log voters). There are at most projects rounds, for O(projects^2 * voters log voters) time. Budgets, approvals, and the funded list take O(voters + projects) space.",
        uses: [
            "Participatory budgeting where residents propose and vote on projects",
            "Spending a fixed endowment across competing community proposals",
            "Proportional allocation of a shared pool with costed options",
        ],
        references: [
            "Peters, Pierczynski, and Skowron, Proportional Participatory Budgeting with Additive Utilities (2021)",
            "Aziz and Shah, Participatory Budgeting: Models and Approaches (2021)",
            "Lackner, Maly, Rey, and Sornat, Improving the Price of Anarchy for Participatory Budgeting (2021)",
        ],
        workedExample:
            "Four voters share 120, so each has 30. Projects A costs 60 with backers 0, 1, 2, B costs 40 with 1, 2, 3, C costs 30 with 0, 3, and D costs 50 with 0, 1. The prices are A: 20, B: 13.33, C: 15, D: 25, so B is funded first, charging 13.33 each and leaving 30, 16.67, 16.67, 16.67. Next A prices at 26.67, C at 15, D unaffordable, so C is funded and charges 15. Now A needs 60 but its backers hold only 48.33, so nothing more is affordable and 50 remains unspent.",
    },
    id: "method-of-equal-shares",
    name: "Method of Equal Shares",
    category: "flow",
    complexity: { time: "O(projects^2 * voters log voters)", space: "O(voters + projects)" },
    defaultInput: {
        voters: ["V0", "V1", "V2", "V3"],
        projects: ["A", "B", "C", "D"],
        costs: DEFAULT_COSTS,
        approvals: DEFAULT_APPROVALS,
        budget: 120,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the budget, project costs, and approval sets",
        "give every voter an equal share of the budget",
        "for each project compute the per-supporter price that pays its cost",
        "keep projects whose price does not exceed the initial share",
        "fund the affordable project with the smallest price",
        "charge its supporters, capped at their remaining budgets",
        "repeat until no project is affordable",
        "done: report funded projects and leftover budgets",
    ],
};

export default module;
