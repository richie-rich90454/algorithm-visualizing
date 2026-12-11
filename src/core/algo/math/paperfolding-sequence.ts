/**
 * paperfolding-sequence.ts - The Regular Paperfolding Curve.
 *
 * Fold a strip of paper in half repeatedly, always the same way, then open it
 * to a right angle at every crease. The crease directions form an automatic
 * sequence built by mirroring and flipping the previous generation. Walking
 * the sequence as turns traces the paperfolding fractal.
 *
 *   Time:  O(L)
 *   Space: O(L)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_SEGMENTS = 32;
/** East, north, west, south. */
const DIRECTIONS: ReadonlyArray<readonly [number, number]> = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
];

/** Turn the fold word into vertex coordinates, starting east at the origin. */
function pathFor(folds: number[]): Array<[number, number]> {
    const vertices: Array<[number, number]> = [[0, 0]];
    let x = 0;
    let y = 0;
    let direction = 0;
    for (const fold of folds) {
        direction = (direction + (fold === 1 ? 1 : 3)) % 4;
        const [dx, dy] = DIRECTIONS[direction] ?? [1, 0];
        x += dx;
        y += dy;
        vertices.push([x, y]);
    }
    return vertices;
}

/** Nodes and edges for the first `count` vertices of a path. */
function makeScene(vertices: Array<[number, number]>, count: number): {
    entities: VisualEntity[];
    edges: VisualFrame["edges"];
} {
    const entities: VisualEntity[] = [];
    for (let i = 0; i < count; i += 1) {
        const [x, y] = vertices[i] ?? [0, 0];
        entities.push({
            id: `vertex-${i}`,
            type: "node" as const,
            label: "",
            value: { x, y },
            state: (i === count - 1 ? "active" : "visited") as EntityState,
            x,
            y,
            width: 0,
            height: 0,
            metadata: { x, y, index: i },
        });
    }
    const edges: VisualFrame["edges"] = [];
    for (let i = 0; i + 1 < count; i += 1) {
        edges.push({
            id: `edge-${i}`,
            sourceId: `vertex-${i}`,
            targetId: `vertex-${i + 1}`,
            label: "",
            state: "visited" as EntityState,
            directed: false,
        });
    }
    return { entities, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { segments?: number } | null) ?? {};
    const segments = Math.max(
        8,
        Math.min(128, typeof task.segments === "number" ? Math.trunc(task.segments) : DEFAULT_SEGMENTS),
    );
    const targetFolds = segments - 1;
    let folds: number[] = [1];
    let step = 0;

    const scene = (foldWord: number[], count: number): { entities: VisualEntity[]; edges: VisualFrame["edges"] } =>
        makeScene(pathFor(foldWord), count);

    const emit = (
        codeLineNumber: number,
        description: string,
        foldWord: number[],
        count: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const { entities, edges } = scene(foldWord, count);
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "point",
            meta: { folds: foldWord.slice(), vertices: count, ...meta },
        };
    };

    yield emit(0, "Start at the origin facing east with the fold word [1].", folds, 1);

    while (folds.length < targetFolds) {
        const shown = folds.slice(0, targetFolds);
        yield emit(1, `Mirror the ${folds.length} fold(s) with flipped directions.`, folds, shown.length + 1);
        const mirrored = folds
            .slice()
            .reverse()
            .map((fold) => 1 - fold);
        folds = [...folds, 1, ...mirrored];
        const nextShown = folds.slice(0, targetFolds);
        yield emit(2, `Appended the mirror, giving ${folds.length} fold(s).`, folds, nextShown.length + 1);
    }

    folds = folds.slice(0, targetFolds);
    for (let i = 0; i < folds.length; i += 1) {
        const fold = folds[i] ?? 0;
        yield emit(
            3,
            `Fold ${i + 1} is ${fold}; turn ${fold === 1 ? "right" : "left"}.`,
            folds,
            i + 1,
            { fold, turnedRight: fold === 1 },
        );
        yield emit(4, `Step forward to vertex ${i + 1}.`, folds, i + 2);
    }

    const path = pathFor(folds);
    const xs = path.map(([x]) => x);
    const ys = path.map(([, y]) => y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    yield emit(5, `Done: ${segments} segments spanning x in [${minX}, ${maxX}] and y in [${minY}, ${maxY}].`, folds, path.length, {
        path: path.map(([x, y]) => [x, y]),
        boundingBox: { minX, maxX, minY, maxY },
    });
}

/** The paperfolding curve module. */
const module: AlgorithmModule = {
    id: "paperfolding-sequence",
    name: "Paperfolding Sequence",
    category: "math",
    complexity: { time: "O(L)", space: "O(L)" },
    defaultInput: { segments: DEFAULT_SEGMENTS },
    visualType: "point",
    run,
    pseudocode: [
        "start at the origin facing east with the fold word [1]",
        "while the fold word is shorter than needed, mirror it with flipped directions",
        "append the mirrored copy around a new center fold",
        "walk the word: turn right on a 1 and left on a 0",
        "step forward one unit and record the vertex",
        "done: report the path and its bounding box",
    ],
    education: {
        intuition:
            "Each physical fold doubles the strip and reverses the order of the older creases, while their directions alternate because the paper is flipped over. Mirroring and complementing the word captures exactly that, and walking the result as ninety-degree turns draws a self-similar dragon-like curve.",
        invariants: [
            "Generation k has 2^k - 1 folds and 2^k segments.",
            "Each generation begins with the previous generation as its first half.",
            "Walking the word always produces unit steps between consecutive vertices.",
        ],
        correctness:
            "The construction appends 1 followed by the reversed and complemented word, which is the recursive definition of the regular paperfolding sequence. The walk applies each fold as a quarter turn and then moves one unit, so consecutive vertices are adjacent by construction. An equivalent closed form is that fold i (1-based) is 1 when the odd part of i is 1 modulo 4 and 0 otherwise, which the doubling construction reproduces by induction on the power of two.",
        complexityRationale:
            "Each generation copies and reverses the previous word, and the total length is dominated by the last generation, so the whole build is O(L) amortized. The path stores L vertices, so space is O(L).",
        uses: [
            "Generating fractal curves and self-similar tiles",
            "Studying automatic sequences and their 2-kernel",
            "Creating test patterns for geometry and rendering code",
        ],
        references: [
            "Davis and Knuth, 'Number representations and dragon curves', Journal of Recreational Mathematics, 1970",
            "Allouche and Shallit, Automatic Sequences: Theory, Applications, Generalizations",
        ],
        workedExample:
            "The first generations are 1, then 1 1 0, then 1 1 0 1 1 0 0. Walking them with right turns on 1 produces the familiar folded curve, and the odd-part rule gives fold 6 as 0 because 6 = 2 * 3 and 3 is 3 modulo 4.",
    },
};

export default module;
