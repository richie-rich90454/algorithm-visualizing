/**
 * blue-red-hackenbush.ts - Blue-Red Hackenbush Stalk Value
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Hackenbush stalk is a chain of edges rooted at the ground. Left may cut a
 * blue edge, Right may cut a red edge, and cutting an edge removes it together
 * with everything above it. Every stalk is a number, and its value is the
 * simplest dyadic rational strictly between the best left option and the best
 * right option. Positive values favor Left, negative values favor Right, and
 * the magnitude measures how many moves of advantage the position is worth.
 *
 * This is the partizan counterpart of green Hackenbush: green edges are
 * impartial nim-heaps, while blue and red edges produce surreal numbers such as
 * 1/2, 3/4, and -1/4.
 *
 * ---------------------------------------------------------------------------
 * Scope of the model
 * ---------------------------------------------------------------------------
 * This handles a single stalk with blue and red edges only. It does not model
 * branching stalks, green edges, or sums of games, though the value of a sum
 * would simply be the sum of the values.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(3^n) worst case for n edges without memoization, less with it
 *   Space: O(2^n) for the memo table of sub-stalks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per edge of the stalk, showing the value of that prefix.
 *   - Blue edges are Left's moves and red edges are Right's moves.
 *   - The final frame is green and reports the signed value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Color = "blue" | "red";

interface HackenbushInput {
    stalk?: string[];
}

interface Stats {
    hits: number;
}

function parseStalk(raw: unknown): Color[] {
    if (!Array.isArray(raw)) return ["blue", "red", "blue", "red"];
    const out: Color[] = [];
    for (const entry of raw) {
        const text = String(entry).toLowerCase();
        if (text === "blue" || text === "b" || text === "1" || text === "left") out.push("blue");
        else if (text === "red" || text === "r" || text === "0" || text === "right")
            out.push("red");
    }
    return out;
}

/**
 * The simplest dyadic rational strictly between left and right.
 * Candidates are ordered by birthday, which for k/2^n in lowest terms is
 * ceil(|k/2^n|) + n.
 */
function simplest(left: number, right: number, bound: number): number {
    if (left === -Infinity && right === Infinity) return 0;
    const span = Math.max(
        bound + 2,
        Number.isFinite(left) ? Math.abs(left) + 2 : 0,
        Number.isFinite(right) ? Math.abs(right) + 2 : 0,
    );
    const candidates: Array<{ value: number; birthday: number }> = [];
    for (let n = 0; n <= 6; n += 1) {
        const denominator = 2 ** n;
        const limit = Math.ceil(span * denominator);
        for (let k = -limit; k <= limit; k += 1) {
            if (n > 0 && k % 2 === 0) continue;
            const value = k / denominator;
            if (!(value > left && value < right)) continue;
            candidates.push({ value, birthday: Math.ceil(Math.abs(value)) + n });
        }
    }
    candidates.sort(
        (a, b) =>
            a.birthday - b.birthday || Math.abs(a.value) - Math.abs(b.value) || a.value - b.value,
    );
    const best = candidates[0];
    if (best) return best.value;
    return Number.isFinite(left) && Number.isFinite(right) ? (left + right) / 2 : 0;
}

function value(stalk: Color[], memo: Map<string, number>, stats: Stats, bound: number): number {
    const key = stalk.join(",");
    const cached = memo.get(key);
    if (cached !== undefined) {
        stats.hits += 1;
        return cached;
    }
    if (stalk.length === 0) {
        memo.set(key, 0);
        return 0;
    }
    let left = -Infinity;
    let right = Infinity;
    for (let i = 0; i < stalk.length; i += 1) {
        const below = stalk.slice(0, i);
        if (stalk[i] === "blue") left = Math.max(left, value(below, memo, stats, bound));
        else right = Math.min(right, value(below, memo, stats, bound));
    }
    const result = simplest(left, right, bound);
    memo.set(key, result);
    return result;
}

function options(
    stalk: Color[],
    memo: Map<string, number>,
    stats: Stats,
    bound: number,
): { left: number[]; right: number[] } {
    const left: number[] = [];
    const right: number[] = [];
    for (let i = 0; i < stalk.length; i += 1) {
        const below = stalk.slice(0, i);
        if (stalk[i] === "blue") left.push(value(below, memo, stats, bound));
        else right.push(value(below, memo, stats, bound));
    }
    return { left, right };
}

function makeBars(stalk: Color[], values: number[], known: number, done: boolean): VisualEntity[] {
    return stalk.map((color, index) => {
        const isKnown = index < known;
        let state: EntityState = "idle";
        if (done) state = "sorted";
        else if (index === known - 1) state = "comparing";
        else if (isKnown) state = color === "blue" ? "active" : "error";
        return {
            id: `edge-${index}`,
            type: "bar" as const,
            label: `${color === "blue" ? "B" : "R"}${index}: ${isKnown ? (values[index] ?? 0).toFixed(4) : "?"}`,
            value: isKnown ? (values[index] ?? 0) : 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                index,
                color,
                known: isKnown,
                prefixValue: isKnown ? (values[index] ?? 0) : 0,
            },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HackenbushInput | null) ?? {};
    const stalk = parseStalk(task.stalk);
    const bound = stalk.length + 2;
    const memo = new Map<string, number>();
    const stats: Stats = { hits: 0 };
    const values: number[] = [];

    const meta = (extra: Record<string, number | string | number[] | boolean> = {}) => ({
        edges: stalk.length,
        prefixValues: values.slice(),
        memoSize: memo.size,
        memoHits: stats.hits,
        stalk: stalk.map((color) => (color === "blue" ? "B" : "R")).join(""),
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(stalk, values, 0, false),
        edges: [],
        description: `Reading a stalk of ${stalk.length} edge(s) from the ground up; the empty stalk has value zero.`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta(),
    };
    step += 1;

    for (let length = 1; length <= stalk.length; length += 1) {
        const prefix = stalk.slice(0, length);
        const { left, right } = options(prefix, memo, stats, bound);

        yield {
            stepNumber: step,
            entities: makeBars(stalk, values, length - 1, false),
            edges: [],
            description: `Prefix ${length}: the left options are ${left.map((x) => x.toFixed(3)).join(", ") || "none"}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: meta({ leftOptions: left, rightOptions: right }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(stalk, values, length - 1, false),
            edges: [],
            description: `Prefix ${length}: the right options are ${right.map((x) => x.toFixed(3)).join(", ") || "none"}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: meta({ leftOptions: left, rightOptions: right }),
        };
        step += 1;

        const bestLeft = left.length > 0 ? Math.max(...left) : -Infinity;
        const bestRight = right.length > 0 ? Math.min(...right) : Infinity;
        const prefixValue = value(prefix, memo, stats, bound);
        (values as number[])[length - 1] = prefixValue;
        yield {
            stepNumber: step,
            entities: makeBars(stalk, values, length, false),
            edges: [],
            description: `Prefix ${length}: the simplest dyadic between ${Number.isFinite(bestLeft) ? bestLeft.toFixed(3) : "-inf"} and ${Number.isFinite(bestRight) ? bestRight.toFixed(3) : "inf"} is ${prefixValue.toFixed(5)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: meta({
                bestLeft: Number.isFinite(bestLeft) ? bestLeft : -99,
                bestRight: Number.isFinite(bestRight) ? bestRight : 99,
            }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(stalk, values, stalk.length, false),
        edges: [],
        description: `Bottom-up evaluation filled ${memo.size} memo entry(s) with ${stats.hits} cache hit(s).`,
        codeLineNumber: 4,
        layout: "array",
        meta: meta(),
    };
    step += 1;

    const finalValue = values[stalk.length - 1] ?? value(stalk, memo, stats, bound);
    const blueCount = stalk.filter((color) => color === "blue").length;
    const redCount = stalk.length - blueCount;
    yield {
        stepNumber: step,
        entities: makeBars(stalk, values, stalk.length, false),
        edges: [],
        description: `There are ${blueCount} blue edge(s) favoring Left and ${redCount} red edge(s) favoring Right, giving value ${finalValue.toFixed(5)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: meta({ value: finalValue, sign: Math.sign(finalValue) }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(stalk, values, stalk.length, true),
        edges: [],
        description:
            finalValue > 0
                ? `The position is worth ${finalValue.toFixed(5)} to Left, the blue player.`
                : finalValue < 0
                  ? `The position is worth ${finalValue.toFixed(5)} to Right, the red player.`
                  : "The position is a zero game: the second player wins.",
        codeLineNumber: 6,
        layout: "array",
        meta: meta({ value: finalValue, sign: Math.sign(finalValue) }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A stalk is a stack of movables. Cutting a lower edge throws away everything above it, so the lower edges matter more. The value records how many moves ahead a player is: a blue edge at the bottom is worth a whole point, mixed colors above it refine that into fractions. The simplest-number rule says: find the best each player can do, then take the least complicated number between those bounds.",
        invariants: [
            "The value is always a dyadic rational.",
            "The best left option is strictly less than the best right option for any position that is a number.",
            "Swapping every color negates the value.",
            "A stalk of n edges of one color has value plus or minus n.",
        ],
        correctness:
            "Every Hackenbush position is a short partizan game, and the number avoidance theorem says that if every left option is less than every right option the game is a number, equal to the simplest number between them. For a stalk, cutting any edge leaves a shorter stalk, so induction on length shows the options are numbers and the recursion terminates. The simplest-number rule then produces the unique canonical value. Since blue options are left options, more blue edges can only raise the value, and color symmetry gives V(swapped) = -V(stalk).",
        complexityRationale:
            "A stalk of length n has at most n options, each a prefix, so a naive recursion explores a tree of prefixes. Memoizing by the prefix string collapses it to at most 2^n distinct sub-stalks, each doing O(n) work. The dyadic search is bounded by a fixed maximum denominator.",
        uses: [
            "Teaching combinatorial game theory and surreal numbers",
            "Modeling partizan endgames in chess and Go endgame analysis",
            "A worked example of the simplicity rule",
        ],
        references: [
            "Berlekamp, Conway, and Guy, Winning Ways for Your Mathematical Plays, Volume 1",
            "Conway, On Numbers and Games (1976)",
            "Siegel, Combinatorial Game Theory, Chapter 2",
        ],
        workedExample:
            "One blue edge is {0 | } = 1. Adding a red edge on top gives left option 0 and right option 1, so the value is the simplest number between them, which is 1/2. Adding another blue edge on top leaves left options 0 and 1/2 and right option 1, so the value is the simplest number between 1/2 and 1, namely 3/4.",
    },
    id: "blue-red-hackenbush",
    name: "Blue-Red Hackenbush",
    category: "game",
    complexity: { time: "O(3^n) worst case", space: "O(2^n)" },
    defaultInput: { stalk: ["blue", "red", "blue", "red"] },
    visualType: "array",
    run,
    pseudocode: [
        "read the stalk from the ground up; the empty stalk has value zero",
        "list the left options by removing a blue edge and everything above it",
        "list the right options by removing a red edge and everything above it",
        "the value is the simplest dyadic strictly between the best left and right options",
        "evaluate prefixes bottom-up and memoize repeated sub-stalks",
        "blue edges favor the left player and red edges favor the right player",
        "done: report the value and its sign",
    ],
};

export default module;
