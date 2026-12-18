/**
 * unequal-letter-cost-code-dp.ts - Optimal prefix code when code letters cost
 * different amounts (a simplified Karp frontier DP).
 *
 * With letter costs 1 and 2, a code tree is full: every internal node has one
 * child one level deeper and one child two levels deeper. Process cost levels
 * in increasing order. At level t there are `a` nodes available and `b` nodes
 * already scheduled for level t+1. Choosing e of the a nodes to expand makes
 * the other a - e into leaves at cost t, and schedules e new nodes at t+1 and
 * e at t+2. Since leaves appear in nondecreasing cost order, the largest
 * remaining symbol weights are assigned to the cheapest leaves. The state is
 * therefore just (level, a, b, leaves used).
 *
 * Time: O(levels * n^3) states with constant branching per state.
 * Space: O(levels * n^2) for the memo table.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const INF = Number.POSITIVE_INFINITY;

const module: AlgorithmModule = {
    id: "unequal-letter-cost-code-dp",
    name: "Unequal Letter Cost Prefix Code (DP)",
    category: "dynamic-programming",
    complexity: { time: "O(levels * n^3)", space: "O(levels * n^2)" },
    defaultInput: { weights: [8, 5, 3, 2, 1] },
    visualType: "grid",
    run: function* run(input: unknown): Generator<VisualFrame, void, unknown> {
        const task = (input as { weights?: number[] } | null) ?? {};
        const raw =
            Array.isArray(task.weights) && task.weights.length > 0
                ? task.weights.filter((w) => Number.isFinite(w) && w >= 0).slice(0, 8)
                : [8, 5, 3, 2, 1];
        const weights = raw.length > 0 ? [...raw].sort((a, b) => b - a) : [8, 5, 3, 2, 1];
        const n = weights.length;
        const maxLevel = 2 * n + 2;
        const prefix = [0];
        for (const w of weights) prefix.push((prefix[prefix.length - 1] ?? 0) + w);

        interface Trace {
            level: number;
            available: number;
            scheduled: number;
            used: number;
            internal: number;
            leaves: number;
            best: number;
        }
        const memo = new Map<string, number>();
        const trace: Trace[] = [];
        const solve = (
            level: number,
            available: number,
            scheduled: number,
            used: number,
        ): number => {
            if (used >= n) return 0;
            if (level > maxLevel) return INF;
            const a = Math.min(available, n - used);
            const b = Math.min(scheduled, n - used);
            if (a === 0 && b === 0) return INF;
            const key = `${level},${a},${b},${used}`;
            const cached = memo.get(key);
            if (cached !== undefined) return cached;

            let best = INF;
            let bestInternal = 0;
            let bestLeaves = 0;
            for (let e = 0; e <= a; e += 1) {
                const leaves = a - e;
                if (used + leaves > n) continue;
                const future = solve(level + 1, b + e, e, used + leaves);
                if (future === INF) continue;
                const leafCost = level * ((prefix[used + leaves] ?? 0) - (prefix[used] ?? 0));
                const cost = leafCost + future;
                if (cost < best) {
                    best = cost;
                    bestInternal = e;
                    bestLeaves = leaves;
                }
            }
            memo.set(key, best);
            trace.push({
                level,
                available: a,
                scheduled: b,
                used,
                internal: bestInternal,
                leaves: bestLeaves,
                best,
            });
            return best;
        };

        const bestCost = solve(0, 1, 0, 0);

        let step = 0;
        const rows = maxLevel + 1;
        const frame = (
            level: number,
            available: number,
            scheduled: number,
            leaves: number,
            cost: number,
            description: string,
            line: number,
        ): VisualFrame => {
            const entities: VisualEntity[] = [];
            for (let row = 0; row <= maxLevel; row += 1) {
                const fields = row === level ? [available, scheduled, leaves, cost] : [0, 0, 0, 0];
                for (let col = 0; col < 4; col += 1) {
                    const isCurrent = row === level;
                    const state: EntityState = isCurrent
                        ? col === 3
                            ? "sorted"
                            : "active"
                        : "idle";
                    entities.push({
                        id: `cell-${row}-${col}`,
                        type: "cell" as const,
                        label: isCurrent ? String(fields[col]) : "",
                        value: fields[col] ?? 0,
                        state,
                        x: 0,
                        y: 0,
                        width: 0,
                        height: 0,
                        metadata: { row, col, level },
                    });
                }
            }
            return {
                stepNumber: step++,
                entities,
                edges: [],
                description,
                codeLineNumber: line,
                layout: "grid",
                meta: {
                    symbols: n,
                    weights,
                    level,
                    available,
                    scheduled,
                    leavesUsed: leaves,
                    cost,
                    bestCost,
                    states: memo.size,
                },
            };
        };

        yield frame(0, 0, 0, 0, 0, `Sort the ${n} symbol weights from largest to smallest.`, 0);
        yield frame(0, 1, 0, 0, 0, `Start at cost level 0 with one available node.`, 1);

        let shownLevel = -1;
        const shownStates = new Set<string>();
        for (const entry of trace) {
            if (entry.level !== shownLevel) {
                shownLevel = entry.level;
                yield frame(
                    entry.level,
                    entry.available,
                    entry.scheduled,
                    entry.used,
                    entry.best,
                    `Process cost level ${entry.level} in increasing order.`,
                    2,
                );
            }
            const stateKey = `${entry.level},${entry.available},${entry.scheduled},${entry.used}`;
            if (!shownStates.has(stateKey)) {
                shownStates.add(stateKey);
                yield frame(
                    entry.level,
                    entry.available,
                    entry.scheduled,
                    entry.used,
                    entry.best,
                    `Level ${entry.level}: expand ${entry.internal} of ${entry.available} node(s).`,
                    3,
                );
                yield frame(
                    entry.level,
                    entry.available,
                    entry.scheduled,
                    entry.used + entry.leaves,
                    entry.best,
                    `Level ${entry.level}: ${entry.leaves} node(s) become leaves and take the next largest weights.`,
                    4,
                );
                yield frame(
                    entry.level,
                    entry.available,
                    entry.scheduled,
                    entry.used,
                    entry.best,
                    `Level ${entry.level}: ${entry.internal} child at ${entry.level + 1} and ${entry.internal} at ${entry.level + 2}.`,
                    5,
                );
            }
            yield frame(
                entry.level,
                entry.available,
                entry.scheduled,
                entry.used,
                entry.best,
                `Memoize level ${entry.level} frontier (${entry.available}, ${entry.scheduled}, ${entry.used}) = ${entry.best}.`,
                2,
            );
        }

        yield frame(
            maxLevel,
            0,
            0,
            n,
            bestCost,
            `Done: the minimum weighted code length is ${bestCost}.`,
            6,
        );
    },
    pseudocode: [
        "sort the symbol weights from largest to smallest",
        "start at cost level zero with one available node",
        "for each cost level in increasing order: keep the cheapest cost for each frontier state",
        "choose how many available nodes become internal",
        "the rest become leaves at this cost and take the next largest weights",
        "internal nodes schedule one child one level later and one two levels later",
        "done: the best cost is the minimum weighted code length",
    ],
    education: {
        intuition:
            "When letters cost different amounts, a codeword is priced by its path cost, not its length. The cheapest codewords should go to the heaviest symbols, so we only need to know how many codewords appear at each cost level. The frontier DP tracks that count exactly: at each level some available nodes stop as leaves and the rest expand into children at the next two levels.",
        invariants: [
            "Every state counts only nodes at the current or next cost level.",
            "Leaves are assigned in nondecreasing cost order with nonincreasing weights.",
            "Expanding a node always creates exactly one child at each of the next two levels.",
        ],
        correctness:
            "Any full code tree induces a sequence of frontier states, and the DP enumerates that sequence with the same cost. Conversely every DP path describes a valid full tree: expanding e nodes and keeping the rest as leaves is a legal local choice, and the process stops after exactly n leaves. Because leaf costs are generated in nondecreasing order, the exchange argument shows that assigning the largest available weights to the earliest leaves is optimal. Hence the minimum over DP paths equals the minimum over code trees.",
        complexityRationale:
            "The frontier counts are at most n, and there are at most 2n + 2 cost levels, so there are O(n^3) memo states up to the level factor. Each state tries at most n expansion counts. The memo table dominates the space.",
        uses: [
            "Designing Morse-like codes with expensive dashes",
            "Modeling transmission time when symbols take different durations",
            "Teaching dynamic programming on tree frontiers",
        ],
        references: [
            "Karp, Minimum-redundancy coding for the discrete noiseless channel, IRE Transactions on Information Theory, 1961",
            "Golin, A dynamic programming algorithm for constructing optimal prefix-free codes with unequal letter costs, IEEE Transactions on Information Theory, 1998",
        ],
        workedExample:
            "For weights 8, 5, 3 with letter costs 1 and 2, the two three-leaf trees have leaf costs 2, 2, 3 or 1, 3, 4. Both cost 8*2 + 5*2 + 3*3 = 35 or 8*1 + 5*3 + 3*4 = 35, and the DP returns 35.",
    },
};

export default module;
