/**
 * talmud-bankruptcy.ts – Talmud (Contested Garment) Bankruptcy Rule
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An estate is smaller than the sum of the creditors' claims. How should it be
 * split? The Talmud's contested-garment principle answers by splitting every
 * claim into two equal halves:
 *
 *   1. Spend at most half of the total claims on the first halves, using
 *      constrained equal awards (every creditor grows together until a cap is
 *      hit, then the rest keep growing).
 *   2. If the estate is larger than that, every first half is paid in full and
 *      the remainder is shared the same way across the second halves.
 *
 * The two awards are added. Small estates are split almost equally, while
 * large estates increasingly honor the claims.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) for the water-filling levels
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One column per creditor with name, claim, half, both awards and payout.
 *   - The award row currently being filled is YELLOW (comparing).
 *   - The final payout row is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Payouts never exceed claims and always sum to the estate.
 *   - The rule is monotone: a larger claim never receives less.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface BankruptcyInput {
    estate?: number;
    claims?: number[];
    names?: string[];
}

/**
 * The Talmud bankruptcy generator.
 *
 * @param input `{ estate, claims, names }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BankruptcyInput | null) ?? {};
    const estate = Math.max(0, Number(task.estate ?? 400) || 0);
    const claims = (task.claims ?? [100, 200, 300]).map((claim) => Math.max(0, Number(claim) || 0));
    const names = task.names ?? claims.map((_, index) => String.fromCharCode(65 + index));

    const totalClaims = claims.reduce((sum, claim) => sum + claim, 0);
    const halves = claims.map((claim) => claim / 2);
    const firstBudget = Math.min(estate, totalClaims / 2);
    const firstAward = claims.map(() => 0);
    const secondAward = claims.map(() => 0);

    let step = 0;
    let phase: "first" | "second" | "final" = "first";

    const payout = (index: number): number => (firstAward[index] ?? 0) + (secondAward[index] ?? 0);

    const cells = (active: number): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        claims.forEach((claim, index) => {
            const rows: Array<[number, string, EntityState]> = [
                [0, names[index] ?? `C${index}`, "unvisited"],
                [1, String(claim), "unvisited"],
                [2, String(halves[index]), "unvisited"],
                [
                    3,
                    (firstAward[index] ?? 0).toFixed(1),
                    index === active && phase === "first" ? "comparing" : "unvisited",
                ],
                [
                    4,
                    (secondAward[index] ?? 0).toFixed(1),
                    index === active && phase === "second" ? "comparing" : "unvisited",
                ],
                [5, payout(index).toFixed(1), phase === "final" ? "sorted" : "unvisited"],
            ];
            for (const [row, label, state] of rows) {
                entities.push({
                    id: `cell-${index}-${row}`,
                    type: "cell" as const,
                    label,
                    value:
                        row === 0
                            ? (names[index] ?? "")
                            : row === 1
                              ? claim
                              : row === 2
                                ? (halves[index] ?? 0)
                                : row === 3
                                  ? (firstAward[index] ?? 0)
                                  : row === 4
                                    ? (secondAward[index] ?? 0)
                                    : payout(index),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col: index, creditor: names[index] ?? `C${index}` },
                });
            }
        });
        return entities;
    };

    const frame = (message: string, line: number, active = -1): VisualFrame => ({
        stepNumber: step,
        entities: cells(active),
        edges: [],
        description: message,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            estate,
            firstBudget,
            remainder: estate - firstBudget,
            payout: claims.map((_, index) => payout(index)),
        },
    });

    /**
     * Exact constrained-equal-awards water level: the level L such that
     * sum(min(cap_i, L)) equals amount (or every cap is saturated).
     */
    const ceaLevel = (amount: number, caps: number[]): number => {
        if (caps.length === 0) {
            return 0;
        }
        const sorted = [...caps].sort((a, b) => a - b);
        let remaining = amount;
        let level = 0;
        let active = caps.length;
        for (const cap of sorted) {
            if (cap <= level) {
                active -= 1;
                continue;
            }
            const cost = (cap - level) * active;
            if (remaining >= cost) {
                remaining -= cost;
                level = cap;
                active -= 1;
            } else if (active > 0) {
                level += remaining / active;
                remaining = 0;
                break;
            }
        }
        return level;
    };

    /** Fill `award` with min(cap, level) and animate the rising water level. */
    function* waterFill(
        amount: number,
        caps: number[],
        award: number[],
        line: number,
    ): Generator<VisualFrame, void, unknown> {
        const level = ceaLevel(amount, caps);
        yield frame(`Water level 0 – ${amount.toFixed(1)} to share.`, line);
        step += 1;

        const stops = [...new Set(caps)].sort((a, b) => a - b).filter((cap) => cap < level);
        for (const stop of stops) {
            caps.forEach((cap, index) => {
                award[index] = Math.min(cap, stop);
            });
            const active = caps.findIndex((cap) => cap > stop);
            yield frame(
                `Raise the level to ${stop.toFixed(1)} – creditors at their cap stop growing.`,
                line,
                active,
            );
            step += 1;
        }

        caps.forEach((cap, index) => {
            award[index] = Math.min(cap, level);
        });
        yield frame(
            level > 0
                ? `Final level ${level.toFixed(2)} – the budget is exhausted.`
                : "Nothing to share at this level – the award stays zero.",
            line,
        );
        step += 1;
    }

    yield frame(
        `Estate ${estate} against claims [${claims.join(", ")}] – split every claim in half.`,
        0,
    );
    step += 1;

    yield frame(`First phase budget is min(${estate}, ${totalClaims / 2}) = ${firstBudget}.`, 1);
    step += 1;

    phase = "first";
    for (const current of waterFill(firstBudget, halves, firstAward, 2)) {
        yield current;
    }

    yield frame(
        `${(estate - firstBudget).toFixed(1)} of the estate remains after the first halves.`,
        3,
    );
    step += 1;

    phase = "second";
    for (const current of waterFill(estate - firstBudget, halves, secondAward, 4)) {
        yield current;
    }

    yield frame("Add the first-half and second-half awards to get each payout.", 5);
    step += 1;

    phase = "final";
    const paid = claims.reduce((sum, _, index) => sum + payout(index), 0);
    yield frame(
        `Done – payouts [${claims.map((_, index) => payout(index).toFixed(1)).join(", ")}] sum to ${paid.toFixed(1)}${estate > totalClaims ? ` (estate ${estate} exceeds total claims ${totalClaims})` : ""}.`,
        6,
    );
}

/** The Talmud bankruptcy module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Picture each claim cut into two halves. The first half of every claim is the part everyone competes for, so it is shared by equal growth until a creditor hits their half. Once all first halves are paid, the second halves are shared the same way. Splitting the claim this way makes small estates nearly equal while large estates drift toward the original claims.",
        invariants: [
            "The total payout equals the estate, never more.",
            "No creditor receives more than their claim.",
            "A creditor with a larger claim never receives a smaller payout.",
        ],
        correctness:
            "Constrained equal awards is defined by the unique water level L with sum(min(cap_i, L)) equal to the budget. Applying it to the first halves and then to the second halves partitions the estate exactly, because the two budgets add to the estate and each phase respects its caps. The result is the Talmud rule characterized by consistency, claims monotonicity and the contested-garment property.",
        complexityRationale:
            "Sorting the caps once costs O(n log n); each water stop then updates n creditors, giving O(n log n) overall. The awards and caps are two arrays of length n, so space is O(n).",
        uses: [
            "Dividing an insolvent estate among creditors",
            "Fair allocation of a scarce budget when claims differ",
            "Resource sharing when entitlements are unequal but the pool is short",
        ],
        references: [
            "Aumann and Maschler, Game Theoretic Analysis of a Bankruptcy Problem from the Talmud, 1985",
            "O'Neill, A Problem of Rights Arbitration from the Talmud, 1982",
        ],
        workedExample:
            "Estate 400, claims 100, 200 and 300. Half the claims is 300, so all first halves (50, 100, 150) are paid. The remaining 100 is shared across the second halves by equal growth: each gets 33.3. Totals are 83.3, 133.3 and 183.3, which sum to 400.",
    },
    id: "talmud-bankruptcy",
    name: "Talmud Bankruptcy Rule",
    category: "flow",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { estate: 400, claims: [100, 200, 300], names: ["A", "B", "C"] },
    visualType: "grid",
    run,
    pseudocode: [
        "split every claim into two equal halves",
        "first budget ← min(estate, total claims / 2)",
        "share the first budget across the first halves by equal growth",
        "remainder ← estate − first budget",
        "share the remainder across the second halves by equal growth",
        "add both awards for each creditor",
        "done: payouts respect claims and sum to the estate",
    ],
};

export default module;
