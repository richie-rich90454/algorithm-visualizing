/**
 * music-playlist-count.ts – Counting Playlists with a Repeat Gap
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * We build playlists of L songs drawn from G available songs. The playlist must
 * use exactly N distinct songs, and a song may only repeat after at least K
 * OTHER songs have played since its last occurrence.
 *
 * The DP is indexed by length and by how many distinct songs were used:
 *
 *   dp[i][j] = playlists of length i using exactly j distinct songs
 *
 * Extending by one song has two cases:
 *
 *   new song:   dp[i+1][j+1] += dp[i][j] · (G - j)
 *   repeat:     dp[i+1][j]   += dp[i][j] · max(0, j - K)
 *
 * The repeat factor j - K is the number of distinct songs that are far enough
 * back to be legal again: with j songs used, the most recent K are still
 * "cooling down".
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(L · N)
 *   Space: O(L · N) for the table (O(N) with rolling rows)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are playlist length, columns are the distinct-song count.
 *   - The state being expanded is YELLOW (comparing).
 *   - The state it writes is BLUE (active).
 *   - Zero states are RED (error): they contribute nothing.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - If N > G or N > L the answer is 0.
 *   - With K = 0 repeats are unrestricted and the answer is G! / (G - N)! times
 *     the number of surjections onto N songs, the classic playlist count.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build a matrix of cell entities for a frame.
 *
 * @param matrix The DP table.
 * @param states Optional `row,col` → state overrides.
 * @returns Cell entities with row/col metadata (grid layout).
 */
function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const matrixRow = matrix[row];
        if (!matrixRow) {
            continue;
        }
        for (let col = 0; col < matrixRow.length; col += 1) {
            const value = matrixRow[col];
            if (value === undefined) {
                continue;
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/**
 * The Playlist Counting generator.
 *
 * @param input `{ songs, length, distinct, gap }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            songs?: number;
            length?: number;
            distinct?: number;
            gap?: number;
        } | null) ?? {};
    const clamp = (value: number | undefined, fallback: number): number =>
        Number.isFinite(value) ? Math.max(0, Math.floor(value as number)) : fallback;
    const songs = Math.min(30, clamp(task.songs, 3));
    const length = Math.min(60, clamp(task.length, 3));
    const distinct = Math.min(30, clamp(task.distinct, 3));
    const gap = Math.min(30, clamp(task.gap, 1));
    let step = 0;

    const dp: number[][] = Array.from({ length: length + 1 }, () =>
        new Array<number>(distinct + 1).fill(0),
    );
    dp[0]![0] = 1;

    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `${songs} songs, playlist length ${length}, exactly ${distinct} distinct, repeat gap ${gap}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { songs, length, distinct, gap },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(dp, new Map([[`0,0`, "highlight"]])),
        edges: [],
        description:
            "dp[i][j] counts playlists of length i that use exactly j distinct songs; the empty playlist is one way.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { songs, length, distinct, gap },
    };
    step += 1;

    for (let i = 0; i < length; i += 1) {
        for (let j = 0; j <= Math.min(i, distinct); j += 1) {
            const ways = dp[i]?.[j] ?? 0;

            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map<string, EntityState>([[`${i},${j}`, "comparing"]])),
                edges: [],
                description: `Expand dp[${i}][${j}] = ${ways}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { i, j, ways },
            };
            step += 1;

            if (ways === 0) {
                yield {
                    stepNumber: step,
                    entities: makeCells(dp, new Map<string, EntityState>([[`${i},${j}`, "error"]])),
                    edges: [],
                    description: `dp[${i}][${j}] is zero – no playlist reaches this state, so it contributes nothing.`,
                    codeLineNumber: 5,
                    layout: "grid",
                    meta: { i, j, ways },
                };
                step += 1;
                continue;
            }

            if (j < songs && j + 1 <= distinct) {
                dp[i + 1]![j + 1] = (dp[i + 1]?.[j + 1] ?? 0) + ways * (songs - j);
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        dp,
                        new Map<string, EntityState>([
                            [`${i + 1},${j + 1}`, "active"],
                            [`${i},${j}`, "highlight"],
                        ]),
                    ),
                    edges: [],
                    description: `New song: ${ways} · (${songs} - ${j}) = ${ways * (songs - j)} added to dp[${i + 1}][${j + 1}].`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: { i, j, added: ways * (songs - j) },
                };
                step += 1;
            }

            const eligible = Math.max(0, j - gap);
            if (eligible > 0) {
                dp[i + 1]![j] = (dp[i + 1]?.[j] ?? 0) + ways * eligible;
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        dp,
                        new Map<string, EntityState>([
                            [`${i + 1},${j}`, "active"],
                            [`${i},${j}`, "highlight"],
                        ]),
                    ),
                    edges: [],
                    description: `Repeat: ${ways} · max(0, ${j} - ${gap}) = ${ways * eligible} added to dp[${i + 1}][${j}].`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { i, j, added: ways * eligible },
                };
                step += 1;
            }
        }
    }

    const count = dp[length]?.[distinct] ?? 0;
    yield {
        stepNumber: step,
        entities: makeCells(
            dp,
            new Map<string, EntityState>([[`${length},${distinct}`, "sorted"]]),
        ),
        edges: [],
        description: `Answer: dp[${length}][${distinct}] = ${count} valid playlists.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { count },
    };
}

/** The Playlist Counting module, registered with the engine. */
const module: AlgorithmModule = {
    id: "music-playlist-count",
    name: "Music Playlist Counting",
    category: "dynamic-programming",
    complexity: { time: "O(L·N)", space: "O(L·N)" },
    defaultInput: { songs: 3, length: 3, distinct: 3, gap: 1 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[0][0] <- 1, the empty playlist",
        "dp[i][j] counts playlists of length i using exactly j distinct songs",
        "for each length i and distinct count j reachable so far",
        "start a fresh song: dp[i+1][j+1] += dp[i][j] * (totalSongs - j)",
        "replay an eligible song: dp[i+1][j] += dp[i][j] * max(0, j - gap)",
        "skip states with zero ways, they cannot contribute",
        "answer <- dp[length][distinct]",
    ],
    education: {
        intuition:
            "A playlist is built one song at a time, so the only things that matter are how long it is and how many distinct songs it has used. Adding a brand-new song always works and shrinks the pool by one. Repeating a song is allowed only for songs that are not still cooling down: out of j used songs, the last K are blocked, leaving j - K choices.",
        invariants: [
            "dp[i][j] counts exactly the valid playlists of length i with j distinct songs.",
            "Every playlist is counted once, classified by its final song being new or a repeat.",
            "States with j > i are unreachable and stay zero.",
        ],
        correctness:
            "Each valid playlist of length i+1 with j distinct songs either just introduced its last distinct song (previous state j-1, G-(j-1) choices) or repeated one of the j already-used songs that is legal (j - K choices). The recurrence sums exactly these disjoint cases, so by induction dp matches the true counts, and dp[L][N] is the answer.",
        complexityRationale:
            "The table has (L+1)(N+1) entries and each is expanded once with constant work, so time is O(L·N). The table itself is O(L·N) space; only the previous length row is needed, giving O(N).",
        uses: [
            "Counting constrained sequences in shufflers and recommendation systems",
            "Sanity checks for combinatorial counting with exclusion windows",
            "A template for DP over (length, resource used) state pairs",
        ],
        references: [
            "LeetCode 920, 'Number of Music Playlists'",
            "Graham, Knuth, and Patashnik, Concrete Mathematics, Addison-Wesley",
        ],
        workedExample:
            "With 3 songs, length 3, 3 distinct and gap 1: the first song has 3 choices, the second 2, the third 1, so dp[3][3] = 6, exactly the permutations of the three songs. A repeat would need j - 1 > 0, which only happens on the last row with dp[3][2] = 6, but the requested distinct count is 3.",
    },
};

export default module;
