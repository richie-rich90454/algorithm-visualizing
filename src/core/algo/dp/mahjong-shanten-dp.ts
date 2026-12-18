/**
 * mahjong-shanten-dp.ts – Mahjong Shanten Number
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The shanten number is the minimum number of tile swaps needed to reach a
 * ready hand. For a standard hand of four melds plus a pair it is
 *
 *   shanten = 8 - 2·melds - partials - pair
 *
 * where partials are capped so that melds + partials never exceeds four.
 * A memoized decomposition search over the 34 tile types finds the
 * decomposition that maximizes that score.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(states) with a small constant per state
 *   Space: O(states)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The tile type under consideration is YELLOW (comparing).
 *   - Tiles used by the current group are BLUE (active).
 *   - A stored state is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Only three neighboring counts can change, so the memo key stays small.
 *   - The search never removes tiles it has already passed.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Display label for each of the 34 tile types. */
const TILE_LABELS = [
    "1m",
    "2m",
    "3m",
    "4m",
    "5m",
    "6m",
    "7m",
    "8m",
    "9m",
    "1p",
    "2p",
    "3p",
    "4p",
    "5p",
    "6p",
    "7p",
    "8p",
    "9p",
    "1s",
    "2s",
    "3s",
    "4s",
    "5s",
    "6s",
    "7s",
    "8s",
    "9s",
    "E",
    "S",
    "W",
    "N",
    "P",
    "F",
    "C",
];

/** Default 13-tile hand: three melds, a pair, and one floating tile. */
const DEFAULT_HAND = [0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 7, 8];

/**
 * One cell for a tile type.
 *
 * @param index Tile type in 0..33.
 * @param count Copies still available.
 * @param state Visual state for the cell.
 * @returns A grid cell entity.
 */
function tileCell(index: number, count: number, state: EntityState): VisualEntity {
    const row = index < 27 ? Math.floor(index / 9) : 3;
    const col = index < 27 ? index % 9 : index - 27;
    const label = TILE_LABELS[index] ?? "?";
    return {
        id: `tile-${index}`,
        type: "cell" as const,
        label: count === 0 ? label : `${label}×${count}`,
        value: count,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col, tile: index },
    };
}

/**
 * The Mahjong Shanten generator.
 *
 * @param input `{ hand }` where hand is an array of tile types in 0..33.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { hand?: number[] } | null) ?? {};
    const hand = task.hand ?? DEFAULT_HAND;
    const counts = new Array<number>(34).fill(0);
    for (const tile of hand) {
        if (Number.isInteger(tile) && tile >= 0 && tile < 34) {
            counts[tile] = (counts[tile] ?? 0) + 1;
        }
    }

    let step = 0;
    let frames = 0;
    const MAX_FRAMES = 500;
    const memo = new Map<string, number>();

    const entities = (states: Map<number, EntityState>): VisualEntity[] =>
        counts.map((count, index) => tileCell(index, count, states.get(index) ?? "idle"));

    const emit = function* (
        line: number,
        description: string,
        states: Map<number, EntityState> = new Map(),
        meta: Record<string, number | string | boolean> = {},
        force = false,
    ): Generator<VisualFrame, void, unknown> {
        if (!force && frames >= MAX_FRAMES) {
            return;
        }
        frames += 1;
        yield {
            stepNumber: step,
            entities: entities(states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta,
        };
        step += 1;
    };

    yield* emit(0, `Counted ${hand.length} tiles into the 34 tile types.`, new Map(), {
        handSize: hand.length,
    });
    yield* emit(1, "Start the search at tile 1m with zero melds, partials, and pair.", new Map(), {
        melds: 0,
        partials: 0,
        pair: 0,
    });

    function* search(
        index: number,
        melds: number,
        partials: number,
        pair: number,
    ): Generator<VisualFrame, number, unknown> {
        if (index === 34) {
            const capped = Math.min(partials, 4 - melds);
            const score = 2 * melds + capped + pair;
            yield* emit(
                1,
                `All 34 types decided: ${melds} melds, ${capped} partials, ${pair} pair → score ${score}.`,
                new Map(),
                { score },
            );
            return score;
        }

        const key = [
            index,
            melds,
            partials,
            pair,
            counts[index] ?? 0,
            counts[index + 1] ?? 0,
            counts[index + 2] ?? 0,
        ].join(",");
        const cached = memo.get(key);
        if (cached !== undefined) {
            yield* emit(
                3,
                `State at ${TILE_LABELS[index]} is memoized → score ${cached}.`,
                new Map([[index, "comparing"]]),
                { score: cached },
            );
            return cached;
        }

        let best = -1;
        const update = function* (
            value: number,
            what: string,
        ): Generator<VisualFrame, void, unknown> {
            if (value > best) {
                best = value;
                yield* emit(4, `New best after ${what}: ${value}.`, new Map([[index, "pivot"]]), {
                    score: value,
                });
            }
        };

        if ((counts[index] ?? 0) >= 3) {
            counts[index] = (counts[index] ?? 0) - 3;
            yield* emit(
                2,
                `Take a triplet of ${TILE_LABELS[index]}.`,
                new Map([[index, "active"]]),
                {
                    tile: index,
                },
            );
            yield* update(yield* search(index, melds + 1, partials, pair), "a triplet");
            counts[index] = (counts[index] ?? 0) + 3;
        }

        if (
            index < 27 &&
            index % 9 <= 6 &&
            (counts[index] ?? 0) > 0 &&
            (counts[index + 1] ?? 0) > 0 &&
            (counts[index + 2] ?? 0) > 0
        ) {
            counts[index] = (counts[index] ?? 0) - 1;
            counts[index + 1] = (counts[index + 1] ?? 0) - 1;
            counts[index + 2] = (counts[index + 2] ?? 0) - 1;
            yield* emit(
                7,
                `Take the run ${TILE_LABELS[index]} ${TILE_LABELS[index + 1]} ${TILE_LABELS[index + 2]}.`,
                new Map([
                    [index, "active"],
                    [index + 1, "active"],
                    [index + 2, "active"],
                ]),
                { tile: index },
            );
            yield* update(yield* search(index, melds + 1, partials, pair), "a run");
            counts[index] = (counts[index] ?? 0) + 1;
            counts[index + 1] = (counts[index + 1] ?? 0) + 1;
            counts[index + 2] = (counts[index + 2] ?? 0) + 1;
        }

        if ((counts[index] ?? 0) >= 2 && pair === 0) {
            counts[index] = (counts[index] ?? 0) - 2;
            yield* emit(5, `Take a pair of ${TILE_LABELS[index]}.`, new Map([[index, "pivot"]]), {
                tile: index,
            });
            yield* update(yield* search(index, melds, partials, 1), "a pair");
            counts[index] = (counts[index] ?? 0) + 2;
        }

        if ((counts[index] ?? 0) >= 2) {
            counts[index] = (counts[index] ?? 0) - 2;
            yield* emit(
                6,
                `Take two ${TILE_LABELS[index]} as a partial pair.`,
                new Map([[index, "comparing"]]),
                { tile: index },
            );
            yield* update(yield* search(index, melds, partials + 1, pair), "a partial pair");
            counts[index] = (counts[index] ?? 0) + 2;
        }

        if (
            index < 27 &&
            index % 9 <= 7 &&
            (counts[index] ?? 0) > 0 &&
            (counts[index + 1] ?? 0) > 0
        ) {
            counts[index] = (counts[index] ?? 0) - 1;
            counts[index + 1] = (counts[index + 1] ?? 0) - 1;
            yield* emit(
                6,
                `Take ${TILE_LABELS[index]} ${TILE_LABELS[index + 1]} as a partial run.`,
                new Map([
                    [index, "comparing"],
                    [index + 1, "comparing"],
                ]),
                { tile: index },
            );
            yield* update(yield* search(index, melds, partials + 1, pair), "a partial run");
            counts[index] = (counts[index] ?? 0) + 1;
            counts[index + 1] = (counts[index + 1] ?? 0) + 1;
        }

        yield* emit(
            4,
            `Leave ${counts[index]} ${TILE_LABELS[index]} unused and advance.`,
            new Map([[index, "unvisited"]]),
            { tile: index },
        );
        yield* update(yield* search(index + 1, melds, partials, pair), "advancing");

        memo.set(key, best);
        yield* emit(
            7,
            `Memoize ${TILE_LABELS[index]} state → ${best}.`,
            new Map([[index, "sorted"]]),
            {
                score: best,
            },
        );
        return best;
    }

    const best = yield* search(0, 0, 0, 0);
    yield* emit(8, `Shanten = 8 − ${best} = ${8 - best}.`, new Map(), { shanten: 8 - best }, true);
    yield* emit(9, "Return the shanten number.", new Map(), { shanten: 8 - best }, true);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A mahjong hand is ready when it can be split into four melds, each a triplet or run, plus one pair. Shanten counts how many useful tiles are still missing. Instead of trying every discard, the search decomposes the 34 tile types into disjoint groups and scores the best combination of melds, two-tile partials, and one pair.",
        invariants: [
            "Every tile is used by at most one group.",
            "Melds plus partials never exceed four, because a hand has only four meld slots.",
            "The pair contributes at most one bonus.",
            "The shanten value never increases when a group is added to an optimal decomposition.",
        ],
        correctness:
            "Any complete hand has a decomposition into four melds and a pair, so maximizing 2·melds + partials + pair over all decompositions minimizes the distance to one. Capping partials at 4 − melds prevents counting partials that could never become melds. The memo key records the tile index, group counts, and the only counts that can still change, so identical subproblems return identical scores.",
        complexityRationale:
            "At tile type i the key contains i, three group counters, and the counts of i, i+1, and i+2. Each state branches a constant number of ways, so the memoized search visits at most a constant times 34·5·5·2·5·5·5 states, and each state does constant work. The memo table dominates the space.",
        uses: [
            "Teaching shanten counting in mahjong trainers",
            "Evaluating hand efficiency and discard choices",
            "Demonstrating memoized decomposition search on a fixed tile alphabet",
        ],
        references: [
            "Mahjong: The Art of the Game, Japan Mahjong Organizing Association rules",
            "T. Nakahara, Mahjong shanten calculation notes (public domain algorithms)",
            "Cormen et al., Introduction to Algorithms, Chapter 15 on overlapping subproblems",
        ],
        workedExample:
            "The hand 111m 234m 567m 88m 9m has three melds, one pair, and one floating tile. The score is 2·3 + 0 + 1 = 7, so shanten = 8 − 7 = 1: one more useful tile, such as a second 9m or an 8m, would create a partial and make the hand ready.",
    },
    id: "mahjong-shanten-dp",
    name: "Mahjong Shanten (DP)",
    category: "dynamic-programming",
    complexity: { time: "O(states)", space: "O(states)" },
    defaultInput: { hand: DEFAULT_HAND },
    visualType: "grid",
    run,
    pseudocode: [
        "count the hand into the 34 tile types and start the search",
        "if every tile type is decided, score the decomposition",
        "take a triplet when three copies remain",
        "if this state is memoized, reuse its score",
        "leave the remaining copies unused and advance; keep the best and memoize it",
        "take a pair when no pair is chosen yet",
        "take a two-tile partial for a future meld",
        "take a run of three consecutive suited tiles",
        "shanten ← 8 − best score",
        "return shanten",
    ],
};

export default module;
