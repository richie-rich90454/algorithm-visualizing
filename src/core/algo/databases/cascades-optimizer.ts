/**
 * cascades-optimizer.ts - Cascades query optimizer memo
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Cascades optimizer keeps a memo of equivalent expressions. A group holds
 * every logical expression that computes the same result, and transformation
 * rules (commutativity, associativity) add new expressions to existing groups
 * instead of duplicating work. After exploration, each group is implemented
 * with physical alternatives, costed from its children, and only the cheapest
 * plan is retained and propagated upward.
 *
 * The demo optimizes a join over four relations. Join cost is modeled as the
 * sum of intermediate cardinalities, so the cheapest plan depends on the order
 * in which relations are combined.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(3^n) group splits for n relations
 *   Space: O(2^n) memo groups
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each cell is one memo group named by its relations.
 *   - Cells show the cheapest cost found for that group.
 *   - The final frame reports the winning root plan cost.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Relation {
    name: string;
    rows: number;
}

function parseRelations(value: unknown): Relation[] {
    if (!Array.isArray(value)) return [];
    const relations: Relation[] = [];
    for (const entry of value) {
        if (!entry || typeof entry !== "object") continue;
        const name = String((entry as Relation).name ?? "").trim();
        const rows = Math.floor(Number((entry as Relation).rows));
        if (name.length > 0 && Number.isFinite(rows) && rows > 0) relations.push({ name, rows });
    }
    return relations;
}

function popcount(mask: number): number {
    let count = 0;
    for (let value = mask; value > 0; value &= value - 1) count += 1;
    return count;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { relations?: unknown } | null) ?? {};
    const parsed = parseRelations(task.relations);
    const relations: Relation[] =
        parsed.length >= 2
            ? parsed.slice(0, 4)
            : [
                  { name: "A", rows: 10 },
                  { name: "B", rows: 100 },
                  { name: "C", rows: 5 },
                  { name: "D", rows: 40 },
              ];
    const n = relations.length;
    const full = (1 << n) - 1;

    const card = (mask: number): number => {
        let product = 1;
        for (let index = 0; index < n; index += 1)
            if (mask & (1 << index)) product *= relations[index]?.rows ?? 1;
        return product;
    };
    const groupName = (mask: number): string =>
        relations
            .filter((_relation, index) => (mask & (1 << index)) !== 0)
            .map((relation) => relation.name)
            .join("") || "{}";

    const seen = new Set<number>();
    const best = new Map<number, number>();
    const bestSplit = new Map<number, [number, number]>();
    let step = 0;

    const snap = (description: string, line: number): VisualFrame => {
        const groups = [...seen].sort((a, b) => popcount(a) - popcount(b) || a - b);
        const entities: VisualEntity[] = groups.map((mask, index) => ({
            id: `group-${mask}`,
            type: "cell" as const,
            label: best.has(mask)
                ? `${groupName(mask)}: ${best.get(mask)}`
                : `${groupName(mask)}: ?`,
            value: best.get(mask) ?? 0,
            state: (best.has(mask) ? "sorted" : "active") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: popcount(mask), col: index },
        }));
        return {
            stepNumber: step,
            entities:
                entities.length > 0
                    ? entities
                    : [
                          {
                              id: "empty",
                              type: "cell" as const,
                              label: "(empty)",
                              value: 0,
                              state: "idle" as EntityState,
                              x: 0,
                              y: 0,
                              width: 0,
                              height: 0,
                              metadata: { row: 0, col: 0 },
                          },
                      ],
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                groups: groups.map((mask) => ({
                    mask,
                    name: groupName(mask),
                    best: best.get(mask) ?? null,
                })),
                bestCost: best.get(full) ?? null,
                bestPlan: bestSplit.has(full)
                    ? `${groupName(bestSplit.get(full)?.[0] ?? 0)} | ${groupName(bestSplit.get(full)?.[1] ?? 0)}`
                    : "",
            },
        };
    };

    yield snap(
        `Insert the root join over ${relations.map((relation) => relation.name).join(", ")} into the memo.`,
        0,
    );
    step += 1;

    const queue: number[] = [full];
    while (queue.length > 0) {
        const mask = queue.shift() as number;
        if (seen.has(mask)) {
            yield snap(
                `Group ${groupName(mask)} already exists; deduplicate instead of exploring it again.`,
                2,
            );
            step += 1;
            continue;
        }
        seen.add(mask);
        if (popcount(mask) <= 1) continue;
        yield snap(`Explore group ${groupName(mask)} with commutativity and associativity.`, 1);
        step += 1;
        for (let left = (mask - 1) & mask; left > 0; left = (left - 1) & mask) {
            const right = mask ^ left;
            if (left > right) continue;
            queue.push(left, right);
        }
    }

    const order = Array.from({ length: full }, (_unused, index) => index + 1).sort(
        (a, b) => popcount(a) - popcount(b) || a - b,
    );
    for (const mask of order) {
        if (!seen.has(mask)) continue;
        if (popcount(mask) === 1) {
            best.set(mask, 0);
            yield snap(`Implement ${groupName(mask)} as a base scan with cost 0.`, 3);
            step += 1;
            continue;
        }
        let cheapest = Number.POSITIVE_INFINITY;
        let chosen: [number, number] = [0, 0];
        for (let left = (mask - 1) & mask; left > 0; left = (left - 1) & mask) {
            const right = mask ^ left;
            if (left > right) continue;
            const leftCost = best.get(left);
            const rightCost = best.get(right);
            if (leftCost === undefined || rightCost === undefined) continue;
            const candidate = leftCost + rightCost + card(left) * card(right);
            yield snap(`Cost ${groupName(left)} join ${groupName(right)} at ${candidate}.`, 4);
            step += 1;
            if (candidate < cheapest) {
                cheapest = candidate;
                chosen = [left, right];
                yield snap(
                    `Keep ${groupName(left)} join ${groupName(right)} as the cheapest plan for ${groupName(mask)}.`,
                    5,
                );
                step += 1;
            }
        }
        best.set(mask, cheapest);
        bestSplit.set(mask, chosen);
        yield snap(`Implement ${groupName(mask)} with its cheapest physical plan.`, 3);
        step += 1;
    }

    yield snap(`Propagate the winning plan for ${groupName(full)} up to the root.`, 6);
    step += 1;
    yield snap(`Done: the cheapest complete plan costs ${best.get(full) ?? 0}.`, 7);
}

const module: AlgorithmModule = {
    id: "cascades-optimizer",
    name: "Cascades Optimizer",
    category: "databases",
    complexity: { time: "O(3^n) splits", space: "O(2^n) groups" },
    defaultInput: {
        relations: [
            { name: "A", rows: 10 },
            { name: "B", rows: 100 },
            { name: "C", rows: 5 },
            { name: "D", rows: 40 },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "insert the root query expression into the memo",
        "explore: apply transformation rules to expand equivalents",
        "deduplicate equivalent expressions into memo groups",
        "implement: generate physical plans for every group",
        "cost each physical alternative from child costs",
        "keep the cheapest plan in each group",
        "propagate the winning plan upward to the root",
        "done: return the cheapest complete plan",
    ],
    education: {
        intuition:
            "The same logical query can be written many ways. Cascades stores all of them in a memo keyed by what they compute, so equivalent expressions share one group. Exploration adds alternatives, implementation attaches physical plans and costs, and each group keeps only its cheapest plan.",
        invariants: [
            "Every expression in a group computes the same relation.",
            "A group's cost is the minimum over its implemented alternatives.",
            "Once a group is explored, re-adding it only deduplicates.",
            "The root group's best plan is the cheapest complete plan.",
        ],
        correctness:
            "Transformation rules only generate expressions equivalent to the original, so all members of a group are interchangeable. Costs are computed from children that are already optimal by processing groups in increasing size, and the minimum over all splits covers every binary join tree. Induction on group size therefore proves the root holds the globally cheapest plan.",
        complexityRationale:
            "There are 2^n subsets of n relations, and each group of size k is split into 2^(k-1) unordered partitions, giving O(3^n) split work in total. The memo stores one entry per subset, so space is O(2^n). Costing each split is constant work.",
        uses: [
            "Cost-based query optimizers in analytical databases",
            "Rule-driven plan enumeration in modern engines",
            "Choosing join orders and physical operators",
            "Extensible optimizer frameworks",
        ],
        references: [
            "Graefe, The Cascades Framework for Query Optimization, IEEE Data Engineering Bulletin, 1995",
            "Selinger et al., Access Path Selection in a Relational Database Management System, 1979",
            "Green, Karvounarakis, and Tannen, Provenance Semirings, 2007",
        ],
        workedExample:
            "With cardinalities A=10, B=100, C=5 the plan (A join C) join B costs 50 for A join C plus 50*100 for the second join, total 5050. Joining A and B first costs 1000 and then 1000*5, far more. The memo keeps the cheaper split for the group {A,B,C} and reports it at the root.",
    },
};

export default module;
