/**
 * chair-substitution-tiling.ts – Self-similar substitution tiling by L-shaped chairs.
 *
 * A chair is an L triomino made of three unit squares. In one substitution
 * step a chair of side two is tiled by four chairs of side one in a pinwheel:
 * one at the corner, one rotated at the next corner, one rotated again, and
 * one in the middle. Repeating the rule produces a hierarchical tiling whose
 * cell count multiplies by four per level.
 *
 * Time O(4^L) cells for L levels, Space O(4^L).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Chair {
    x: number;
    y: number;
    rot: number;
}

const CHILDREN: Array<[number, number, number]> = [
    [0, 0, 0],
    [2, 0, 3],
    [0, 2, 1],
    [1, 1, 0],
];

function rotateCell(cx: number, cy: number, rot: number): [number, number] {
    if (rot === 1) return [cy, 1 - cx];
    if (rot === 2) return [1 - cx, 1 - cy];
    if (rot === 3) return [1 - cy, cx];
    return [cx, cy];
}

function chairCells(chair: Chair): Array<[number, number]> {
    const base: Array<[number, number]> = [
        [0, 0],
        [1, 0],
        [0, 1],
    ];
    return base.map(([cx, cy]) => {
        const [rx, ry] = rotateCell(cx, cy, chair.rot);
        return [chair.x + rx, chair.y + ry];
    });
}

function substitute(chairs: Chair[]): Chair[] {
    const out: Chair[] = [];
    for (const chair of chairs) {
        for (const [cx, cy, rot] of CHILDREN) {
            let rx = cx;
            let ry = cy;
            for (let turn = 0; turn < chair.rot; turn += 1) {
                [rx, ry] = [ry, 3 - rx];
            }
            out.push({
                x: 2 * chair.x + rx,
                y: 2 * chair.y + ry,
                rot: (rot + chair.rot) % 4,
            });
        }
    }
    return out;
}

function cellsToEntities(chairs: Chair[], highlightLast: boolean): VisualEntity[] {
    const entities: VisualEntity[] = [];
    chairs.forEach((chair, index) => {
        const state: EntityState =
            highlightLast && index >= chairs.length - 4
                ? "active"
                : index % 2 === 0
                  ? "sorted"
                  : "highlight";
        for (const [x, y] of chairCells(chair)) {
            entities.push({
                id: `c-${x}-${y}`,
                type: "cell",
                label: String(index % 10),
                value: index,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: y, col: x, chair: index, rot: chair.rot },
            });
        }
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { levels?: number } | null) ?? {};
    const levels = Math.max(1, Math.min(3, Math.round(task.levels ?? 2)));
    let chairs: Chair[] = [{ x: 0, y: 0, rot: 0 }];
    let step = 0;
    const frame = (entities: VisualEntity[], description: string, line: number, meta: Record<string, number>): VisualFrame => ({
        stepNumber: step++,
        entities,
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(cellsToEntities(chairs, false), "Start with one chair tile.", 0, {
        level: 0,
        chairs: chairs.length,
        cells: chairs.length * 3,
    });
    yield frame(cellsToEntities(chairs, true), "A chair occupies three unit squares in an L shape.", 1, {
        level: 0,
        chairs: chairs.length,
        cells: chairs.length * 3,
    });

    for (let level = 1; level <= levels; level += 1) {
        chairs = substitute(chairs);
        yield frame(cellsToEntities(chairs, true), `Level ${level}: replace every chair by four half-size chairs.`, 2, {
            level,
            chairs: chairs.length,
            cells: chairs.length * 3,
        });
        yield frame(cellsToEntities(chairs, true), "Rotate each child so the four pinwheel together.", 3, {
            level,
            chairs: chairs.length,
            rotations: 4,
        });
        yield frame(cellsToEntities(chairs, true), "The whole tiling is scaled by two around its corner.", 4, {
            level,
            chairs: chairs.length,
            cells: chairs.length * 3,
        });
        yield frame(
            cellsToEntities(chairs, false),
            level < levels ? "Repeat the substitution at the next level." : "Stop after the requested levels.",
            5,
            { level, chairs: chairs.length, cells: chairs.length * 3 },
        );
    }

    yield frame(cellsToEntities(chairs, false), "Done: a hierarchical chair tiling.", 6, {
        level: levels,
        chairs: chairs.length,
        cells: chairs.length * 3,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The chair tiling is built by repeatedly replacing each L-shaped tile with four smaller copies. The copies are arranged in a pinwheel, so the shape of the union stays an L of twice the size. Because every tile is subdivided the same way, the pattern is self-similar: zooming into a corner shows the same structure again.",
        invariants: [
            "Every chair covers exactly three unit cells.",
            "The cells of all chairs are disjoint and cover the scaled region exactly once.",
            "Each level multiplies the chair count by four and the linear size by two.",
            "The orientation of a child is the parent orientation plus its local rotation.",
        ],
        correctness:
            "The four children are placed at local origins (0,0), (2,0), (0,2), and (1,1) inside the 4x4 bounding box of a scaled chair. Their cell sets partition the 4x4 box minus the 2x2 corner that the parent does not occupy, which is exactly the scaled chair. Rotating the entire local pattern by the parent orientation maps this partition onto the parent's actual placement. Induction on the level therefore gives an exact, non-overlapping tiling at every step.",
        complexityRationale:
            "Level L contains 4^L chairs and 3*4^L cells. Producing each level visits every chair once, so the total work is proportional to the final cell count, O(4^L). Storing the cells also takes O(4^L) space.",
        uses: [
            "Generating hierarchical textures and decorative patterns",
            "Teaching substitution tilings and self-similarity",
            "Procedural level-of-detail geometry",
        ],
        references: [
            "Grünbaum and Shephard, Tilings and Patterns, Chapter 6",
            "Radin, The pinwheel tilings of the plane, Annals of Mathematics 139 (1994)",
        ],
        workedExample:
            "Start with the chair cells (0,0), (1,0), (0,1). After one substitution the four children contribute twelve cells inside the 4x4 box minus its top-right 2x2 corner. For instance the child at (2,0) with rotation 1 covers (2,0), (3,0), and (3,1), while the middle child at (1,1) covers (1,1), (2,1), and (1,2). Every cell of the scaled chair is covered exactly once.",
    },
    id: "chair-substitution-tiling",
    name: "Chair Substitution Tiling",
    category: "geometry",
    complexity: { time: "O(4^L)", space: "O(4^L)" },
    defaultInput: { levels: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with one chair tile",
        "a chair covers three unit squares",
        "replace each chair by four half-size chairs",
        "rotate each child to fit the pinwheel",
        "scale the tiling by two around the corner",
        "repeat until the requested level",
        "done: a hierarchical chair tiling",
    ],
};

export default module;
