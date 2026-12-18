/**
 * remove-boxes.ts – Remove Boxes
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Removing a contiguous group of k equal boxes scores k^2. Groups of the same
 * color can be joined after the boxes between them disappear, so the state is
 * an interval plus a count of equal boxes hanging on its left boundary:
 * dp(l, r, k) is the best score for boxes[l..r] when k boxes equal to
 * boxes[l] are already attached. Either cash the group in now, or merge it
 * with a later equal box after clearing the middle.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^4) worst case – O(n^3) states with an O(n) merge scan
 *   Space: O(n^3) – memoized states
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The left boundary of the interval is YELLOW (comparing).
 *   - The right boundary is PURPLE (pivot).
 *   - A merge partner is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The empty interval scores zero.
 *   - Squaring rewards removing a group in one move.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeBars(boxes: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return boxes.map((value, index) => ({
        id: `box-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

type Emit = (
    states: Map<number, EntityState>,
    description: string,
    codeLineNumber: number,
    meta: Record<string, number>,
) => VisualFrame;

function* solve(
    l: number,
    r: number,
    k: number,
    boxes: number[],
    memo: Map<string, number>,
    emit: Emit,
): Generator<VisualFrame, number, unknown> {
    if (l > r) {
        yield emit(new Map(), "Empty interval scores 0.", 1, { l, r, k, value: 0 });
        return 0;
    }

    const key = `${l},${r},${k}`;
    const cached = memo.get(key);
    if (cached !== undefined) {
        yield emit(new Map(), `Reuse memo ${key} = ${cached}.`, 4, { l, r, k, value: cached });
        return cached;
    }

    const boundary = new Map<number, EntityState>([
        [l, "comparing"],
        [r, "pivot"],
    ]);
    yield emit(boundary, `Solve boxes[${l}..${r}] with ${k} attached equal box(es).`, 1, {
        l,
        r,
        k,
    });

    yield emit(boundary, `Option: remove the left group now for (${k} + 1)^2 points.`, 2, {
        l,
        r,
        k,
    });
    const rest = yield* solve(l + 1, r, 0, boxes, memo, emit);
    let best = (k + 1) * (k + 1) + rest;

    const matches: number[] = [];
    for (let m = l + 1; m <= r; m += 1) {
        if (boxes[m] === boxes[l]) matches.push(m);
    }
    yield emit(
        boundary,
        matches.length > 0
            ? `Later boxes equal to ${boxes[l]} at ${matches.join(", ")}.`
            : "No later box matches the left boundary.",
        3,
        { l, r, k },
    );

    for (const m of matches) {
        const mergeStates = new Map<number, EntityState>([
            [l, "comparing"],
            [m, "highlight"],
            [r, "pivot"],
        ]);
        yield emit(mergeStates, `Merge the group at ${m} into the left group.`, 4, { l, r, k, m });
        const left = yield* solve(l + 1, m - 1, 0, boxes, memo, emit);
        const right = yield* solve(m, r, k + 1, boxes, memo, emit);
        best = Math.max(best, left + right);
    }

    memo.set(key, best);
    yield emit(new Map(), `Memo ${key} = ${best}.`, 4, { l, r, k, value: best });
    return best;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { boxes?: number[] } | null) ?? {};
    const boxes = task.boxes ?? [1, 3, 2, 2, 2, 3, 1];
    // shortcut: the memo table is cubic, cap the default-sized inputs
    const n = Math.min(boxes.length, 40);
    const trimmed = boxes.slice(0, n);
    let step = 0;

    const emit: Emit = (states, description, codeLineNumber, meta) => ({
        stepNumber: step++,
        entities: makeBars(trimmed, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta,
    });

    yield emit(new Map(), `Boxes [${trimmed.join(", ")}].`, 0, { n });

    const memo = new Map<string, number>();
    const answer = yield* solve(0, n - 1, 0, trimmed, memo, emit);

    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < n; i += 1) finalStates.set(i, "sorted");
    yield emit(finalStates, `Best score = ${answer}.`, 5, { answer });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A removal scores the square of the group size, so it pays to make equal boxes adjacent before removing them. Between the two ends of a range, the only extra information needed is how many left-boundary boxes are already glued on. That gives a three-parameter state and a recurrence that either removes the boundary group or merges it with a later equal box.",
        invariants: [
            "dp(l, r, k) assumes k boxes equal to boxes[l] sit just before l.",
            "The empty interval always scores zero.",
            "Every merge keeps the attached count consistent with the remaining interval.",
        ],
        correctness:
            "Consider an optimal removal plan for boxes[l..r] with k attached boxes. The leftmost box either leaves in a group with only the attached boxes and possibly consecutive equals, or it eventually joins some later box m of the same color after the middle is cleared. The first case is the immediate-removal branch; the second is covered by splitting at every matching m. Induction on interval length shows the maximum over these branches is optimal.",
        complexityRationale:
            "There are O(n^2) intervals and k ranges up to n, for O(n^3) states. Each state scans O(n) merge positions, so time is O(n^4) worst case and the memo table uses O(n^3) space.",
        uses: [
            "Scoring puzzle games with group bonuses",
            "An illustration of interval DP with an extra boundary dimension",
            "Practice for memoized recursion with structural state",
        ],
        references: [
            "LeetCode 546, Remove Boxes",
            "Cormen et al., Introduction to Algorithms, Chapter 15",
        ],
        workedExample:
            "For [1, 3, 2, 2, 2, 3, 1], removing the three 2s scores 9, which joins the two 3s for 4 more and finally the two 1s for 4 more, totaling 17, which is optimal.",
    },
    id: "remove-boxes",
    name: "Remove Boxes",
    category: "dynamic-programming",
    complexity: { time: "O(n^4)", space: "O(n^3)" },
    defaultInput: { boxes: [1, 3, 2, 2, 2, 3, 1] },
    visualType: "array",
    run,
    pseudocode: [
        "start: read boxes[0..n-1]",
        "dp(l, r, k) is the best score for boxes l..r with k equal boxes attached before l; if l > r return 0",
        "best <- (k + 1)^2 + dp(l + 1, r, 0)  // remove the left group now",
        "for m <- l + 1 to r where boxes[m] = boxes[l]:",
        "  best <- max(best, dp(l + 1, m - 1, 0) + dp(m, r, k + 1)); memoize and return best",
        "answer <- dp(0, n - 1, 0)",
    ],
};

export default module;
