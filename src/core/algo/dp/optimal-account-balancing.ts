/**
 * optimal-account-balancing.ts – Settle Debts with the Fewest Transfers
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each person has a net balance: positive means they are owed money, negative
 * means they owe. A transfer moves money from one person to another, so a
 * group whose balances sum to zero can always be settled with size - 1
 * transfers. Splitting the people into as many zero-sum groups as possible
 * therefore minimizes the total:
 *
 *   transfers = n - (maximum number of zero-sum groups)
 *
 * The bitmask DP computes that maximum. Let sum[S] be the total balance of the
 * people in S and groups[S] the best partition of S:
 *
 *   sum[S]    = sum[S \ {v}] + balance[v]
 *   groups[S] = 1                                  if sum[S] = 0
 *   groups[S] = max(groups[T] + groups[S \ T])      over T ⊂ S with sum[T] = 0
 *
 * Every zero-sum mask can be a single group, and splitting it at another
 * zero-sum submask can only help.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(3^n) over n people
 *   Space: O(2^n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - People in the current mask are BLUE (active).
 *   - The submask being tested is YELLOW (comparing).
 *   - The rest of the mask is PINK (highlight).
 *   - At the end each settled group gets its own state: GREEN, BLUE, PINK.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - A person already at zero forms a group of size one and needs no
 *     transfer.
 *   - The answer is at most n - 1 and at least 0.
 * ---------------------------------------------------------------------------
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/**
 * The account balancing generator.
 *
 * @param input `{ balances }` – net balances, conventionally summing to zero.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { balances?: number[] } | null) ?? {};
    const raw = task.balances ?? [6, -4, -2, 3, -1, -2];
    const ledger = raw
        .filter((value) => Number.isFinite(value))
        .map((value) => Math.trunc(value))
        .slice(0, 10);
    if (ledger.length === 0) ledger.push(0);
    const total = ledger.reduce((sum, value) => sum + value, 0);
    if (total !== 0) ledger[ledger.length - 1] = (ledger[ledger.length - 1] ?? 0) - total;
    const n = ledger.length;

    let step = 0;
    const snapshot = (
        line: number,
        description: string,
        states: Map<number, EntityState> = new Map(),
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = ledger.map((balance, index) => ({
            id: `acct-${index}`,
            type: "cell" as const,
            label: String(balance),
            value: balance,
            state: states.get(index) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, row: 0, col: index },
        }));
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta,
        };
    };

    yield snapshot(
        0,
        `Settle balances [${ledger.join(", ")}] with the fewest transfers.`,
        new Map(),
        {
            people: n,
            total: ledger.reduce((sum, value) => sum + value, 0),
        },
    );

    const size = 1 << n;
    const sum = new Array<number>(size).fill(0);
    const groups = new Array<number>(size).fill(0);
    const split = new Array<number>(size).fill(-1);

    for (let mask = 1; mask < size; mask += 1) {
        const low = mask & -mask;
        const bit = 31 - Math.clz32(low);
        sum[mask] = (sum[mask ^ low] ?? 0) + (ledger[bit] ?? 0);
        yield snapshot(
            1,
            `Mask ${mask}: sum = ${sum[mask ^ low] ?? 0} + balance[${bit}] = ${sum[mask] ?? 0}.`,
            new Map(
                ledger.map((_, index) => [
                    index,
                    (mask & (1 << index)) !== 0
                        ? ("active" as EntityState)
                        : ("idle" as EntityState),
                ]),
            ),
            { mask, sum: sum[mask] ?? 0 },
        );
    }

    for (let mask = 1; mask < size; mask += 1) {
        if ((sum[mask] ?? 0) !== 0) continue;
        groups[mask] = 1;
        yield snapshot(
            2,
            `Mask ${mask} sums to zero, so it can be one group (groups = 1).`,
            new Map(
                ledger.map((_, index) => [
                    index,
                    (mask & (1 << index)) !== 0
                        ? ("highlight" as EntityState)
                        : ("idle" as EntityState),
                ]),
            ),
            { mask, groups: 1 },
        );

        for (let sub = (mask - 1) & mask; sub > 0; sub = (sub - 1) & mask) {
            if ((sum[sub] ?? 0) !== 0) continue;
            const other = mask ^ sub;
            if (sub > other) continue;
            const candidate = (groups[sub] ?? 0) + (groups[other] ?? 0);
            if (candidate <= (groups[mask] ?? 0)) continue;
            groups[mask] = candidate;
            split[mask] = sub;
            yield snapshot(
                3,
                `Split mask ${mask} into ${sub} and ${other}: ${groups[sub] ?? 0} + ${groups[other] ?? 0} = ${candidate} groups beats the current best.`,
                new Map(
                    ledger.map((_, index) => [
                        index,
                        (sub & (1 << index)) !== 0
                            ? ("comparing" as EntityState)
                            : (other & (1 << index)) !== 0
                              ? ("highlight" as EntityState)
                              : ("idle" as EntityState),
                    ]),
                ),
                { mask, sub, groups: candidate },
            );
            yield snapshot(
                4,
                `Record split[${mask}] = ${sub} for reconstruction.`,
                new Map(
                    ledger.map((_, index) => [
                        index,
                        (sub & (1 << index)) !== 0
                            ? ("comparing" as EntityState)
                            : ("idle" as EntityState),
                    ]),
                ),
                { mask, split: sub },
            );
        }
    }

    const full = size - 1;
    const zeroGroups: number[][] = [];
    const walk = (mask: number): void => {
        if (mask === 0) return;
        const sub = split[mask] ?? -1;
        if (sub > 0 && (sum[mask] ?? 0) === 0) {
            walk(sub);
            walk(mask ^ sub);
            return;
        }
        const members: number[] = [];
        for (let index = 0; index < n; index += 1) {
            if ((mask & (1 << index)) !== 0) members.push(index);
        }
        if (members.length > 0) zeroGroups.push(members);
    };
    walk(full);

    const bestGroups = groups[full] ?? zeroGroups.length;
    const transfers = n - bestGroups;

    const finalStates = new Map<number, EntityState>();
    const palette: EntityState[] = ["sorted", "visited", "active", "highlight", "pivot"];
    zeroGroups.forEach((members, groupIndex) => {
        for (const member of members) {
            finalStates.set(member, palette[groupIndex % palette.length] ?? "sorted");
        }
    });

    yield snapshot(
        5,
        `Answer: ${transfers} transfer(s) = ${n} people - ${bestGroups} zero-sum group(s): ${zeroGroups
            .map((members) => `[${members.join(", ")}]`)
            .join(" ")}.`,
        finalStates,
        { groups: bestGroups, transfers },
    );
}

/** The optimal account balancing module, registered with the engine. */
const module: AlgorithmModule = {
    id: "optimal-account-balancing",
    name: "Optimal Account Balancing",
    category: "dynamic-programming",
    complexity: { time: "O(3^n)", space: "O(2^n)" },
    // Two disjoint zero-sum groups of three people.
    defaultInput: { balances: [6, -4, -2, 3, -1, -2] },
    visualType: "array",
    run,
    pseudocode: [
        "set up net balances b[0..n-1] that sum to zero",
        "for each mask: sum[mask] <- sum[mask without its lowest bit] + b[lowest bit]",
        "for each mask in increasing order: if sum[mask] equals zero, groups[mask] <- 1",
        "for each proper submask T of a zero-sum mask: groups[mask] <- max(groups[mask], groups[T] + groups[mask - T])",
        "record the submask that achieved the maximum for reconstruction",
        "answer <- n - groups[full]; each zero-sum group of size s settles in s - 1 transfers",
    ],
    education: {
        intuition:
            "Money is conserved, so a set of people whose balances sum to zero can settle among themselves: repeatedly move the balance of one person to another and the group is done in size - 1 transfers. Keeping groups separate never costs more, because a group of size s already needs s - 1 transfers. Maximizing the number of zero-sum groups therefore minimizes the total.",
        invariants: [
            "sum[mask] is the net balance of the people in mask.",
            "groups[mask] is the largest number of zero-sum groups that mask can be partitioned into.",
            "Every recorded split divides a zero-sum mask into two zero-sum parts.",
        ],
        correctness:
            "Any settlement of a zero-sum group of size s uses at least s - 1 transfers, since each transfer can reduce the number of non-zero accounts by at most one. Conversely s - 1 transfers always suffice by funneling everyone into one account. For a partition into g zero-sum groups the total is n - g, so maximizing g is optimal. The DP considers every zero-sum submask as a split point, so it finds the maximum g by induction on mask size.",
        complexityRationale:
            "There are 2^n masks and computing their sums is O(2^n). For each zero-sum mask the inner loop walks all submasks, which sums to O(3^n) overall. Arrays indexed by mask take O(2^n) space.",
        uses: [
            "Debt settlement and expense splitting among friends or teams",
            "Clearing balances between banks or trading accounts",
            "Teaching subset enumeration and bitmask dynamic programming",
        ],
        references: [
            "Cormen et al., Introduction to Algorithms, dynamic programming chapters",
            "Laaksonen, Guide to Competitive Programming, bitmask DP section",
        ],
        workedExample:
            "With balances [6, -4, -2, 3, -1, -2], the masks {0,1,2} and {3,4,5} each sum to zero. The DP finds two groups, so the answer is 6 - 2 = 4 transfers: two inside the first group and two inside the second.",
    },
};

export default module;
