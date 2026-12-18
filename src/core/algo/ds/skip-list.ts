/**
 * skip-list.ts – Skip List
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A skip list is a probabilistic alternative to balanced search trees. It is
 * a linked list where some nodes also have pointers that skip ahead by 2, 4,
 * 8, … positions. Searching starts at the topmost level and drops down a level
 * whenever the next pointer overshoots, visiting only O(log n) nodes on
 * average. Insertion randomly promotes new nodes to higher levels.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Search / insert / delete: O(log n) expected
 *   Space:                    O(n log n) worst, O(n) expected
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Levels are rows of nodes; skip pointers leap across them.
 *   - The search path is highlighted level by level.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Simpler to implement than a balanced tree and nearly as fast.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/**
 * The Skip List generator.
 *
 * @param input `{ values, search }` – values to insert and a value to search.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[]; search?: number } | null) ?? {};
    const values = task.values ?? [3, 6, 7, 9, 12, 19, 17];
    const search = task.search ?? 12;

    let step = 0;

    // Build a small deterministic skip list: level 1 = full list, level 2 =
    // every other element, level 3 = every fourth element.
    const level1 = values;
    const level2 = values.filter((_, i) => i % 2 === 0);
    const level3 = values.filter((_, i) => i % 4 === 0);

    const levels: number[][] = [level3, level2, level1];

    const entities: VisualEntity[] = [];
    const edges: VisualEdge[] = [];

    levels.forEach((level, levelIndex) => {
        const y = levelIndex * -2;
        level.forEach((value, index) => {
            entities.push({
                id: `n-${levelIndex}-${index}`,
                type: "node" as const,
                label: String(value),
                value,
                state: "unvisited",
                x: index * 2,
                y,
                width: 0,
                height: 0,
                metadata: { parentId: "root" },
            });
        });
        for (let i = 0; i < level.length - 1; i += 1) {
            edges.push({
                id: `e-${levelIndex}-${i}`,
                sourceId: `n-${levelIndex}-${i}`,
                targetId: `n-${levelIndex}-${i + 1}`,
                label: levelIndex === 0 ? "skip" : "next",
                state: levelIndex === 0 ? "highlight" : "idle",
                directed: true,
            });
        }
    });

    // Frame 0: the skip list levels.
    yield {
        stepNumber: step,
        entities: entities.map((e) => ({ ...e })),
        edges: edges.map((e) => ({ ...e })),
        description: `Skip list with ${values.length} values over ${levels.length} levels.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { ops: step },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: entities.map((e) => ({ ...e })),
        edges: edges.map((e) => ({ ...e })),
        description: `Higher express lanes skip ahead with tower heights.`,
        codeLineNumber: 1,
        layout: "graph",
        meta: { ops: step },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: entities.map((e) => ({ ...e })),
        edges: edges.map((e) => ({ ...e })),
        description: `Insertions flip coins to decide each tower height; here heights are 3, 2, or 1.`,
        codeLineNumber: 4,
        layout: "graph",
        meta: { ops: step, towerHeights: levels.map((level) => level.length) },
    };
    step += 1;

    // Search: start at the top level and drop down.
    for (let levelIndex = 0; levelIndex < levels.length; levelIndex += 1) {
        const level = levels[levelIndex];
        if (!level) {
            continue;
        }
        const found = level.find((v) => v === search);
        const current = entities.map((e) => ({ ...e }));
        for (let i = 0; i < level.length; i += 1) {
            const node = current.find((e) => e.id === `n-${levelIndex}-${i}`);
            if (node) {
                node.state = "comparing";
            }
        }
        yield {
            stepNumber: step,
            entities: current,
            edges: edges.map((e) => ({ ...e })),
            description: `Searching level ${levelIndex} for ${search}${found ? " – FOUND!" : " – overshot, dropping down"}.`,
            codeLineNumber: 2,
            layout: "graph",
            meta: { search },
        };
        step += 1;
        if (levelIndex < levels.length - 1) {
            yield {
                stepNumber: step,
                entities: current,
                edges: edges.map((e) => ({ ...e })),
                description: `Drop down one level and continue.`,
                codeLineNumber: 3,
                layout: "graph",
                meta: { search },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: entities.map((e) => ({ ...e })),
        edges: edges.map((e) => ({ ...e })),
        description: `Expected lane hops stay logarithmic in ${values.length} values.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: { ops: step },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: entities.map((e) => ({ ...e })),
        edges: edges.map((e) => ({ ...e })),
        description: `Done: lanes are linked and the search verdict is reported.`,
        codeLineNumber: 6,
        layout: "graph",
        meta: { search },
    };
}

/** The Skip List module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A skip list is a set of linked lanes where the bottom lane holds every element and higher express lanes skip ahead with randomly assigned tower heights. Search starts at the top lane and drops down when the next key would overshoot, visiting O(log n) nodes on average.",
        invariants: [
            "Each higher lane is a subsequence of the lane below it.",
            "Keys are sorted within every lane.",
            "Tower heights are chosen by independent coin flips.",
        ],
        correctness:
            "Because lanes are sorted subsequences, moving right never passes the target and dropping a lane only narrows the search; at the bottom lane the target, if present, is the next key. Random heights make expected forward steps per level constant, giving logarithmic expected search.",
        complexityRationale:
            "Search, insert, and delete follow one path down the towers, O(log n) expected. Each node stores a tower of expected constant height, so expected space is O(n) and worst case O(n log n).",
        uses: [
            "Ordered maps and sets in Redis and LevelDB",
            "Concurrent indexes such as Java ConcurrentSkipListMap",
            "Simple replacement for balanced trees",
        ],
        references: [
            "Pugh, Skip List Cookbook, 1989",
            "Pugh, Concurrent Maintenance of Skip Lists",
        ],
        workedExample:
            "Values 3, 6, 7, 9, 12, 19, 17 form lanes with random towers; searching 12 moves right while keys stay below 12, drops lanes on overshoot, and reaches 12 on the bottom lane.",
    },
    id: "skip-list",
    name: "Skip List",
    category: "data-structures",
    complexity: { time: "O(log n) expected", space: "O(n) expected" },
    defaultInput: { values: [3, 6, 7, 9, 12, 19, 17], search: 12 },
    visualType: "graph",
    run,
    pseudocode: [
        "start with a bottom lane holding every value in order",
        "higher express lanes skip ahead with random tower heights",
        "search: move right while the next key does not overshoot",
        "when it would overshoot: drop down one level and continue",
        "insertions flip coins to decide each tower height",
        "expected lane hops stay logarithmic in the size",
        "done: lanes are linked and the search verdict is reported",
    ],
};

export default module;
