/**
 * non-adaptive-group-testing.ts – Non-Adaptive Group Testing (COMP Decoding)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Group testing finds a small set of defective items among many by pooling
 * samples. In the adaptive version each test depends on earlier results; here
 * every test is fixed in advance, so all rows can be run in parallel. A fixed
 * t by n design matrix decides which items enter each test, and a test returns
 * positive exactly when it contains at least one defective item. Decoding uses
 * COMP: drop every item that appeared in a negative test, then repeatedly take
 * the candidate that explains the most still-unexplained positive tests.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(t·n) to build and run the design, O(d·t·n) to decode
 *   Space: O(t·n) for the design matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Matrix cells show whether an item is in a test row.
 *   - Cells in a positive row are PINK (highlight); cells in a negative row
 *     are RED (error) because their items are eliminated.
 *   - The outcome column shows + or -; picked items turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Tests never depend on outcomes, so they can all run at once.
 *   - A negative test is the strongest information: it clears every item in it.
 *   - COMP is exact when the design is d-separable; otherwise it returns one
 *     consistent explanation, which may not be unique.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface GroupTestingTask {
    items?: number;
    defectives?: number[];
    tests?: number;
    seed?: number;
}

function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function makeCells(
    design: boolean[][],
    outcomes: boolean[],
    revealed: number,
    itemCount: number,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    design.forEach((row, test) => {
        const shown = test < revealed;
        const positive = outcomes[test] === true;
        row.forEach((inside, item) => {
            let state: EntityState = inside ? "idle" : "unvisited";
            if (shown && inside) state = positive ? "highlight" : "error";
            state = states.get(`${test},${item}`) ?? state;
            cells.push({
                id: `cell-${test}-${item}`,
                type: "cell" as const,
                label: inside ? "1" : "0",
                value: inside ? 1 : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { test, item, inside, outcome: shown ? positive : -1 },
            });
        });
        cells.push({
            id: `out-${test}`,
            type: "cell" as const,
            label: shown ? (positive ? "+" : "-") : "?",
            value: shown ? (positive ? 1 : 0) : -1,
            state: shown ? (positive ? "sorted" : "error") : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { test, item: itemCount, outcome: shown ? positive : -1 },
        });
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GroupTestingTask | null) ?? {};
    const itemCount = typeof task.items === "number" ? Math.max(1, Math.trunc(task.items)) : 8;
    const trueDefectives = Array.isArray(task.defectives)
        ? [
              ...new Set(
                  task.defectives.filter(
                      (value) => Number.isInteger(value) && value >= 0 && value < itemCount,
                  ),
              ),
          ].sort((a, b) => a - b)
        : [2, 5];
    const testCount = typeof task.tests === "number" ? Math.max(1, Math.trunc(task.tests)) : 12;
    const seed = typeof task.seed === "number" ? Math.trunc(task.seed) : 12345;
    const rng = makeRng(seed);

    const design: boolean[][] = Array.from({ length: testCount }, () =>
        Array.from({ length: itemCount }, () => rng() < 0.5),
    );
    for (const row of design) {
        if (!row.some(Boolean)) row[rng() % itemCount] = true;
    }
    for (let item = 0; item < itemCount; item += 1) {
        if (!design.some((row) => row[item])) design[0]![item] = true;
    }
    const outcomes = design.map((row) => trueDefectives.some((item) => row[item]));
    const d = trueDefectives.length;

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        revealed: number,
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(design, outcomes, revealed, itemCount, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                items: itemCount,
                tests: testCount,
                bound: d,
                positives: outcomes.filter(Boolean).length,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Fixed design: ${testCount} tests over ${itemCount} items, at most ${d} defective.`,
        0,
        0,
    );

    for (let test = 0; test < testCount; test += 1) {
        yield emit(
            `Run test row ${test} in parallel with the others: outcome ${outcomes[test] ? "positive" : "negative"}.`,
            1,
            test + 1,
            new Map(
                design[test]!.map(
                    (inside, item) =>
                        [`${test},${item}`, inside && outcomes[test] ? "highlight" : "idle"] as [
                            string,
                            EntityState,
                        ],
                ),
            ),
            { test },
        );
    }

    const eliminated = new Set<number>();
    for (let item = 0; item < itemCount; item += 1) {
        if (design.some((row, test) => row[item] && !outcomes[test])) eliminated.add(item);
    }
    yield emit(
        `Negative tests eliminate ${[...eliminated].join(", ") || "nothing"}; ${itemCount - eliminated.size} candidates remain.`,
        2,
        testCount,
        new Map(),
        { eliminated: [...eliminated].join(",") },
    );

    const candidates = Array.from({ length: itemCount }, (_, item) => item).filter(
        (item) => !eliminated.has(item),
    );
    const remaining = new Set(
        outcomes.map((value, test) => (value ? test : -1)).filter((test) => test >= 0),
    );
    const picked: number[] = [];
    yield emit(
        `Candidate set has ${candidates.length} items and ${remaining.size} positive tests are unexplained.`,
        3,
        testCount,
        new Map(),
    );

    while (remaining.size > 0 && picked.length < d) {
        let bestItem = -1;
        let bestSupport = -1;
        for (const item of candidates) {
            if (picked.includes(item)) continue;
            const support = [...remaining].filter((test) => design[test]![item]).length;
            if (support > bestSupport) {
                bestSupport = support;
                bestItem = item;
            }
        }
        if (bestItem < 0 || bestSupport <= 0) break;
        const activeStates = new Map<string, EntityState>();
        for (const test of remaining) {
            if (design[test]![bestItem]) activeStates.set(`${test},${bestItem}`, "active");
        }
        yield emit(
            `Item ${bestItem} explains ${bestSupport} of the ${remaining.size} positive tests; pick it.`,
            4,
            testCount,
            activeStates,
            { pick: bestItem, support: bestSupport },
        );
        picked.push(bestItem);
        for (const test of [...remaining]) {
            if (design[test]![bestItem]) remaining.delete(test);
        }
        const pickedStates = new Map<string, EntityState>();
        design.forEach((row, test) => {
            if (row[bestItem]) pickedStates.set(`${test},${bestItem}`, "sorted");
        });
        yield emit(
            `Mark item ${bestItem} defective and remove the tests it explains; ${remaining.size} remain.`,
            5,
            testCount,
            pickedStates,
            { pick: bestItem },
        );
    }

    const success = remaining.size === 0;
    const finalStates = new Map<string, EntityState>();
    design.forEach((row, test) => {
        row.forEach((inside, item) => {
            if (inside && picked.includes(item)) finalStates.set(`${test},${item}`, "sorted");
        });
    });
    yield emit(
        success
            ? `Done: the design explains every positive test with ${picked.join(", ") || "no items"}.`
            : `Done: decoding failed; item(s) ${picked.join(", ") || "none"} left ${remaining.size} positive tests unexplained.`,
        6,
        testCount,
        finalStates,
        { success, picked: picked.join(",") },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Pool many items into each test. A positive test only says that at least one defective item is in the pool, but a negative test is conclusive: every item in it is clean. Eliminate all items seen in negative tests, then explain the remaining positive tests by greedily choosing the item that covers the most of them.",
        invariants: [
            "No eliminated item can be defective.",
            "Every positive test is either explained by a picked item or still in the remaining set.",
            "The number of picked items never exceeds the assumed bound d.",
        ],
        correctness:
            "An item in a negative test cannot be defective because a defective item would have made that test positive. For d-separable designs, the remaining positive tests have a unique explanation of size at most d, and COMP's greedy choice removes at least one test per pick, so it reconstructs that explanation. For weaker designs COMP still returns a set consistent with every outcome, though another set may explain them too.",
        complexityRationale:
            "The design has t·n entries and each test is evaluated against at most n items, so running the tests is O(t·n). Decoding makes at most d picks, and each pick scans O(t·n) support entries, giving O(d·t·n). The matrix dominates storage.",
        uses: [
            "Screening a population with pooled samples",
            "Finding faulty machines or genes with costly assays",
            "Parallel testing when only a fixed test kit is available",
        ],
        references: [
            "Dorfman, The Detection of Defective Members of Large Populations, Annals of Mathematical Statistics, 1943",
            "Du and Hwang, Combinatorial Group Testing and Its Applications, World Scientific, 2000",
            "Aldridge, Johnson, and Scarlett, Group Testing: An Information Theory Perspective, Foundations and Trends in Communications and Information Theory, 2019",
        ],
        workedExample:
            "With 8 items, defectives 2 and 5, and 12 random test rows, negative rows eliminate several clean items. Positive rows remaining are covered by item 2 first (it appears in the most of them), then by item 5, at which point no positive test is unexplained.",
    },
    id: "non-adaptive-group-testing",
    name: "Non-Adaptive Group Testing",
    category: "searching",
    complexity: { time: "O(d·t·n)", space: "O(t·n)" },
    defaultInput: { items: 8, defectives: [2, 5], tests: 12, seed: 12345 },
    visualType: "grid",
    run,
    pseudocode: [
        "build a fixed t by n design matrix M, independent of outcomes",
        "run every test row once and record its OR outcome",
        "eliminate every item that appears in a negative test",
        "while positive tests remain and fewer than d items are picked",
        "pick the candidate that covers the most positive tests",
        "remove the tests it explains and mark it defective",
        "done: report the picked items, or a decoding failure",
    ],
};

export default module;
