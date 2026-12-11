/**
 * memoization-theater.ts - Memoization Theater
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The classic fix for exponential recursion is to cache every subproblem. This
 * module does the theatrical version: it wraps only the outermost call in a
 * cache. The root is looked up once, the untouched exponential recursion runs
 * underneath, and the root answer is stored at the end. The cache records the
 * answer, but every child is still recomputed over and over.
 *
 * It runs the honest naive Fibonacci recursion and tallies how many times each
 * subproblem k is called. The tally satisfies calls(0) = calls(1) = 1 and
 * calls(k) = 1 + calls(k-1) + calls(k-2), which is exponential in k.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(phi^n) calls, where phi is about 1.618
 *   Space: O(n) recursion depth
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per subproblem k, whose height is the number of calls to fib(k).
 *   - The bar just revealed is YELLOW (comparing); earlier bars are GREEN.
 *   - The final frame marks the cache hit counter, which stays at zero.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface TheaterResult {
    result: number;
    calls: number[];
    totalCalls: number;
    cacheHits: number;
}

/** Naive recursion that records one call per visit to fib(k). */
function naiveFib(n: number, calls: number[]): number {
    calls[n] = (calls[n] ?? 0) + 1;
    if (n < 2) return n;
    return naiveFib(n - 1, calls) + naiveFib(n - 2, calls);
}

/** Root-only memoization: the cache is read and written exactly at the top. */
function fibTheater(n: number): TheaterResult {
    const cache = new Map<number, number>();
    let cacheHits = 0;
    const calls = new Array<number>(n + 1).fill(0);

    if (cache.has(n)) {
        cacheHits += 1;
        return { result: cache.get(n) as number, calls, totalCalls: 0, cacheHits };
    }
    const result = naiveFib(n, calls);
    cache.set(n, result);
    const totalCalls = calls.reduce((sum, count) => sum + count, 0);
    return { result, calls, totalCalls, cacheHits };
}

function makeBars(calls: number[], active: number, done: boolean): VisualEntity[] {
    return calls.map((count, index) => {
        let state: EntityState = "idle";
        if (done) state = "sorted";
        else if (index === active) state = "comparing";
        else if (index < active) state = "visited";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: `fib(${index}): ${count}`,
            value: count,
            state,
            x: index,
            y: 0,
            width: 0,
            height: 0,
            metadata: { n: index, calls: count },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const requested = Number(task.n);
    const n = Number.isFinite(requested) ? Math.max(0, Math.min(12, Math.trunc(requested))) : 8;
    const outcome = fibTheater(n);

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(
            outcome.calls.map(() => 0),
            -1,
            false,
        ),
        edges: [],
        description: `Wrap the top-level call fib(${n}) in a cache.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, cacheHits: 0, totalCalls: 0 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(
            outcome.calls.map(() => 0),
            n,
            false,
        ),
        edges: [],
        description: `The cache is empty, so the root lookup for ${n} misses.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { n, lookup: n, hit: false },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(
            outcome.calls.map(() => 0),
            -1,
            false,
        ),
        edges: [],
        description: `Recurse naively into fib(${n - 1}) and fib(${n - 2}) without consulting the cache.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { n, children: [Math.max(0, n - 1), Math.max(0, n - 2)] },
    };
    step += 1;

    for (let k = 0; k <= n; k += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(outcome.calls, k, false),
            edges: [],
            description: `fib(${k}) was recomputed ${outcome.calls[k] ?? 0} time(s).`,
            codeLineNumber: 3,
            layout: "array",
            meta: {
                n,
                k,
                calls: outcome.calls[k] ?? 0,
                runningTotal: outcome.calls.slice(0, k + 1).reduce((a, b) => a + b, 0),
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(outcome.calls, -1, true),
        edges: [],
        description: `Store the root answer ${outcome.result} in the cache; the children were never cached.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { n, cacheHits: outcome.cacheHits, cachedKeys: 1 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(outcome.calls, -1, true),
        edges: [],
        description: `Done: fib(${n}) = ${outcome.result} after ${outcome.totalCalls} calls and ${outcome.cacheHits} cache hit(s).`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            n,
            result: outcome.result,
            totalCalls: outcome.totalCalls,
            cacheHits: outcome.cacheHits,
            cachedKeys: 1,
            honestCalls: n + 1,
        },
    };
}

const module: AlgorithmModule = {
    id: "memoization-theater",
    name: "Memoization Theater",
    category: "dynamic-programming",
    complexity: { time: "O(phi^n) calls", space: "O(n)" },
    defaultInput: { n: 8 },
    visualType: "array",
    run,
    pseudocode: [
        "wrap the top-level call in a cache",
        "at the root, look up n in the cache: the first call misses",
        "recurse naively into fib(n-1) and fib(n-2)",
        "count how many times each subproblem k is recomputed",
        "store only the root's answer in the cache",
        "done: report the result, the call count, and the cache hits",
    ],
    education: {
        intuition:
            "A cache only pays off if the expensive work asks the cache for help. Here the wrapper caches the one call that happens once, while the exponential fan-out below it runs untouched. The result is correct and the cache is real, but the running time is exactly the naive recursion's.",
        invariants: [
            "The returned value always equals the naive Fibonacci number.",
            "The cache contains exactly one key, the root n.",
            "Every subproblem call except the root bypasses the cache.",
        ],
        correctness:
            "The computation is the ordinary recursive definition fib(n) = fib(n-1) + fib(n-2) with base cases zero and one. The root cache neither changes the value nor the children's work: it is checked once when empty and written once at the end. The tally therefore matches the true call tree, and the result is correct by the same induction as naive Fibonacci.",
        complexityRationale:
            "The number of calls satisfies C(n) = 1 + C(n-1) + C(n-2) with C(0) = C(1) = 1, which grows like phi^n, about 1.618^n. A cache applied to every subproblem would make it O(n), because each k would be computed once. Space is O(n) for the recursion stack and O(n) for the tally.",
        uses: [
            "A cautionary example of caching the wrong layer",
            "Profiling cache hit rates instead of assuming them",
            "Teaching why dynamic programming memoizes every subproblem",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 15",
            "Knuth, The Art of Computer Programming, Volume 1, on Fibonacci numbers",
        ],
        workedExample:
            "For n = 5 the call counts are fib(0) = 3, fib(1) = 5, fib(2) = 3, fib(3) = 2, fib(4) = 1, and fib(5) = 1, for 15 calls in total. A full memoization would make one call per k, just 6 calls, and the root-only cache still makes 15.",
    },
};

export default module;
