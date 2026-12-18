/**
 * threshold-algorithm.ts - Fagin's Threshold Algorithm for Top-k
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Several sources each rank the same objects by a different score, and the
 * goal is the k objects with the largest total score. The threshold algorithm
 * reads the sources in parallel, round-robin, in sorted order. For every
 * object it encounters it performs random access on all sources, sums the
 * scores, and keeps the best k. The threshold is the sum of the current head
 * score of every source: no unseen object can score higher, because each
 * source is sorted. Once the k-th best object is at least the threshold, the
 * answer is final and the scan stops.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(S * m) sorted accesses for S objects read and m sources
 *   Space: O(m * L + S) for the lists, the score table, and the top-k heap
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per list entry, row = source and column = rank.
 *   - The entry just read is YELLOW (comparing); consumed entries are GREEN
 *     (sorted); untouched entries stay GRAY (idle).
 *   - meta carries the pointers, the total scores seen so far, the top-k set,
 *     and the current threshold.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Entry {
    id: string;
    score: number;
}

interface Task {
    k: number;
    lists: Entry[][];
}

const DEFAULT_LISTS: Entry[][] = [
    [
        { id: "A", score: 9 },
        { id: "B", score: 7 },
        { id: "C", score: 5 },
        { id: "D", score: 3 },
    ],
    [
        { id: "B", score: 8 },
        { id: "C", score: 6 },
        { id: "A", score: 4 },
        { id: "D", score: 2 },
    ],
];

function normalize(input: unknown): Task {
    const task = (input as { k?: unknown; lists?: unknown } | null) ?? {};
    const k = Number.isFinite(task.k) ? Math.max(1, Math.min(6, Math.floor(Number(task.k)))) : 2;
    const rawLists =
        Array.isArray(task.lists) && task.lists.length > 0 ? task.lists : DEFAULT_LISTS;
    const lists: Entry[][] = (rawLists as unknown[][]).map((raw) => {
        const entries: Entry[] = Array.isArray(raw)
            ? (raw as Array<{ id?: unknown; score?: unknown }>)
                  .filter((entry) => typeof entry?.id === "string" && entry.id.length > 0)
                  .map((entry) => ({
                      id: entry.id as string,
                      score: Number.isFinite(entry.score) ? Number(entry.score) : 0,
                  }))
            : [];
        const sorted = entries.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
        const seen = new Set<string>();
        return sorted.filter((entry) => {
            if (seen.has(entry.id)) return false;
            seen.add(entry.id);
            return true;
        });
    });
    const nonEmpty = lists.filter((list) => list.length > 0);
    return {
        k,
        lists:
            nonEmpty.length > 0
                ? nonEmpty
                : DEFAULT_LISTS.map((list) => list.map((entry) => ({ ...entry }))),
    };
}
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { k, lists } = normalize(input);
    const m = lists.length;
    const pointers = new Array<number>(m).fill(0);
    const scores = new Map<string, number>();
    let topk: Array<{ id: string; score: number }> = [];
    let nextList = 0;
    let current: { list: number; position: number; id: string } | null = null;
    let step = 0;

    const threshold = (): number =>
        lists.reduce(
            (sum, list, index) =>
                sum + (pointers[index]! < list.length ? list[pointers[index]!]!.score : 0),
            0,
        );

    const kth = (): number =>
        topk.length >= k ? topk[topk.length - 1]!.score : Number.NEGATIVE_INFINITY;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        lists.forEach((list, row) => {
            list.forEach((entry, col) => {
                let state: EntityState = "idle";
                if (current && current.list === row && current.position === col)
                    state = "comparing";
                else if (col < pointers[row]!) state = "sorted";
                entities.push({
                    id: `L${row}-${col}`,
                    type: "cell",
                    label: `${entry.id}:${entry.score}`,
                    value: entry.score,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row,
                        col,
                        object: entry.id,
                        score: entry.score,
                        consumed: col < pointers[row]!,
                    },
                });
            });
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: m,
                cols: Math.max(...lists.map((list) => list.length)),
                k,
                pointers: [...pointers],
                threshold: threshold(),
                kth: kth(),
                topk: topk.map((entry) => `${entry.id}:${entry.score}`),
                scores: [...scores.entries()]
                    .sort(([a], [b]) => a.localeCompare(b))
                    .map(([id, score]) => `${id}:${score}`),
                seenCount: scores.size,
                ...extra,
            },
        };
    };

    yield frame(`Rank ${m} source(s); return the ${k} objects with the largest total score.`, 0, {
        lists: lists.map((list) => list.map((entry) => `${entry.id}:${entry.score}`).join(" ")),
    });
    yield frame(`Pointers at rank 0; top-k is empty and the threshold is ${threshold()}.`, 1);

    let guard = 0;
    const limit = lists.reduce((sum, list) => sum + list.length, 0) + 4;
    while (guard < limit) {
        guard += 1;
        yield frame(
            `Iteration ${guard}: ${topk.length}/${k} top-k filled, threshold ${threshold()}, k-th best ${Number.isFinite(kth()) ? kth() : "none"}.`,
            2,
        );

        if (pointers.every((pointer, index) => pointer >= lists[index]!.length)) {
            break;
        }
        if (topk.length >= k && kth() >= threshold()) {
            yield frame(
                `The k-th best ${kth()} is at least the threshold ${threshold()}, so no unseen object can beat it.`,
                7,
                {
                    stop: "threshold reached",
                },
            );
            break;
        }

        let attempts = 0;
        while (attempts < m && pointers[nextList]! >= lists[nextList]!.length) {
            nextList = (nextList + 1) % m;
            attempts += 1;
        }
        const listIndex = nextList;
        const position = pointers[listIndex]!;
        const entry = lists[listIndex]![position]!;
        pointers[listIndex] = position + 1;
        nextList = (nextList + 1) % m;
        current = { list: listIndex, position, id: entry.id };

        yield frame(
            `Read ${entry.id} (score ${entry.score}) from source ${listIndex} at rank ${position}.`,
            3,
            {
                object: entry.id,
                source: listIndex,
            },
        );

        if (scores.has(entry.id)) {
            yield frame(`${entry.id} was already scored; skip the random accesses.`, 4, {
                repeated: true,
            });
        } else {
            const perList = lists.map(
                (list) => list.find((candidate) => candidate.id === entry.id)?.score ?? 0,
            );
            const total = perList.reduce((sum, value) => sum + value, 0);
            scores.set(entry.id, total);
            yield frame(`Random access ${entry.id}: [${perList.join(", ")}] sums to ${total}.`, 4, {
                object: entry.id,
                total,
                perList: perList.join(","),
            });

            topk = [...topk, { id: entry.id, score: total }]
                .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
                .slice(0, k);
            yield frame(
                `Insert ${entry.id} into the top-k set: {${topk.map((e) => `${e.id}:${e.score}`).join(", ")}}.`,
                5,
                {
                    topkSize: topk.length,
                },
            );
        }

        yield frame(
            `Threshold is now ${threshold()}: the sum of the head scores still reachable.`,
            6,
            {
                threshold: threshold(),
            },
        );

        if (topk.length >= k && kth() >= threshold()) {
            yield frame(`Stop: k-th best ${kth()} is at least the threshold ${threshold()}.`, 7, {
                stop: "threshold reached",
            });
            break;
        }
        current = null;
    }

    current = null;
    yield frame(
        `Done: top-${k} is {${topk.map((entry) => `${entry.id}:${entry.score}`).join(", ")}} after ${scores.size} random access(es).`,
        8,
        { answer: topk.map((entry) => entry.id).join(",") },
    );
}

const module: AlgorithmModule = {
    id: "threshold-algorithm",
    name: "Threshold Algorithm (Top-k)",
    category: "databases",
    complexity: { time: "O(S * m)", space: "O(m * L + S)" },
    defaultInput: { k: 2, lists: DEFAULT_LISTS },
    visualType: "grid",
    run,
    pseudocode: [
        "input: m lists sorted by descending score, and k",
        "set a pointer at the head of each list and keep an empty top-k set",
        "repeat until the threshold stops the scan",
        "take the next object from the lists in round-robin order",
        "random-access its score in every list and sum them",
        "insert the object into the top-k set, evicting the smallest if full",
        "set threshold to the sum of the last seen score in each list",
        "until the k-th best score is at least the threshold",
        "done: return the top-k objects",
    ],
    education: {
        intuition:
            "Every source is sorted, so the best score any unread object could still have in that source is the score at its pointer. Adding those head scores gives an optimistic bound for every unseen object. Once even the k-th object already found is better than that bound, nothing unseen can enter the answer, and the algorithm can stop without reading the rest.",
        invariants: [
            "The threshold is an upper bound on the total score of every unseen object.",
            "The top-k set always holds the k best totals among the objects scored so far.",
            "Pointers only advance, so the threshold never increases.",
            "Every object is random-accessed at most once.",
        ],
        correctness:
            "For any unseen object, its score in each source is at most that source's head score because the source is sorted, so its total is at most the threshold. If the k-th best found so far is at least the threshold, then no unseen object can beat it, and the top-k set is final. Before that point the algorithm has not stopped, and if the lists are exhausted there is nothing left to read. Thus the returned set is exactly the k largest totals, with ties broken deterministically.",
        complexityRationale:
            "Each iteration reads one list entry and performs m random accesses, at most one per source, so S read objects cost O(S * m) work plus the linear scans inside random access. The lists hold m * L entries and the score table holds at most S entries, giving the stated space. The threshold evaluation is O(m) per iteration.",
        uses: [
            "Middleware aggregation over ranked search engines or product catalogs",
            "Distributed top-k queries where random access is a remote lookup",
            "Online recommender systems combining several scoring models",
        ],
        references: [
            "R. Fagin, A. Lotem, M. Naor, 'Optimal Aggregation Algorithms for Middleware', PODS 2001",
            "R. Fagin, 'Combining Fuzzy Information from Multiple Systems', PODS 1996",
            "Ilyas, Beskales, Soliman, 'A Survey of Top-k Query Processing Techniques', ACM Computing Surveys, 2008",
        ],
        workedExample:
            "With lists A:9 B:7 C:5 D:3 and B:8 C:6 A:4 D:2 and k = 2, reading A first scores it 9 + 4 = 13 and sets the threshold to 7 + 8 = 15. Reading B next scores it 7 + 8 = 15 and lowers the threshold to 7 + 6 = 13. The k-th best is 13, equal to the threshold, so the answer {B:15, A:13} is final after two objects.",
    },
};

export default module;
