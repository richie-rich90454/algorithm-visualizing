/**
 * mipmap-generation.ts – Mipmap Pyramid Construction
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Build a mip pyramid by repeated 2×2 box filtering. Level 0 is the original
 * texture; each coarser level averages every 2×2 block of the level below, so
 * its dimensions halve until a single texel remains. The levels form a tree:
 * every texel is a child of the coarser texel it contributed to.
 *
 *   level[k+1][r][c] = mean( level[k][2r..2r+1][2c..2c+1] )
 *
 * The pyramid is what texture samplers use to pick a prefiltered resolution
 * for a given screen-space footprint and avoid aliasing.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N) for N base texels (the geometric series sums to 4N/3)
 *   Space: O(N) for all levels
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One node is one texel; its parent is the coarser texel it feeds.
 *   - The four texels of the current block are YELLOW (comparing).
 *   - The freshly stored average is BLUE (active).
 *   - Completed levels are GREEN (sorted); untouched texels stay GRAY.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every texel except the 1×1 root has exactly one parent.
 *   - The average of a level equals the average of the level above it weighted
 *     by area, so the overall mean is preserved.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualEdge, VisualFrame } from "@/types";

interface MipInput {
    texture?: number[][];
}

const DEFAULT_TEXTURE: number[][] = Array.from({ length: 8 }, (_, row) =>
    Array.from({ length: 8 }, (_, col) => ((row * 8 + col) % 16) / 15),
);

function deepCopy(texture: number[][]): number[][] {
    return texture.map((line) => line.map(Number));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MipInput | null) ?? {};
    const source = task.texture && task.texture.length > 0 ? deepCopy(task.texture) : deepCopy(DEFAULT_TEXTURE);
    const levels: number[][][] = [source];
    let step = 0;

    const nodeId = (level: number, row: number, col: number): string => `t-${level}-${row}-${col}`;

    const parentOf = (level: number, row: number, col: number): string => {
        if (level + 1 >= levels.length) return "root";
        return nodeId(level + 1, Math.floor(row / 2), Math.floor(col / 2));
    };

    const makeNodes = (states: Map<string, EntityState>): VisualEntity[] => {
        const nodes: VisualEntity[] = [];
        for (let level = 0; level < levels.length; level += 1) {
            const texels = levels[level]!;
            for (let row = 0; row < texels.length; row += 1) {
                for (let col = 0; col < (texels[row]?.length ?? 0); col += 1) {
                    const value = texels[row]![col]!;
                    const id = nodeId(level, row, col);
                    const known = Number.isFinite(value);
                    nodes.push({
                        id,
                        type: "node",
                        label: known ? value.toFixed(2) : "·",
                        value: known ? value : 0,
                        state: states.get(id) ?? (known ? "sorted" : "unvisited"),
                        x: 0,
                        y: 0,
                        width: 0,
                        height: 0,
                        metadata: { level, row, col, parentId: parentOf(level, row, col) },
                    });
                }
            }
        }
        return nodes;
    };

    const makeEdges = (): VisualEdge[] => {
        const edges: VisualEdge[] = [];
        for (let level = 0; level + 1 < levels.length; level += 1) {
            const texels = levels[level]!;
            for (let row = 0; row < texels.length; row += 1) {
                for (let col = 0; col < (texels[row]?.length ?? 0); col += 1) {
                    edges.push({
                        id: `e-${level}-${row}-${col}`,
                        sourceId: nodeId(level, row, col),
                        targetId: nodeId(level + 1, Math.floor(row / 2), Math.floor(col / 2)),
                        label: "",
                        state: "idle",
                        directed: false,
                    });
                }
            }
        }
        return edges;
    };

    const emit = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState> = new Map(),
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeNodes(states),
        edges: makeEdges(),
        description,
        codeLineNumber,
        layout: "tree",
        meta: {
            levels: levels.length,
            levelSizes: levels.map((texels) => [texels[0]?.length ?? 0, texels.length]),
            pyramid: levels.map((texels) => texels.map((line) => line.map((v) => (Number.isFinite(v) ? Number(v.toFixed(6)) : -1)))),
            ...meta,
        },
    });

    yield emit(`Start with the ${source[0]?.length ?? 0}×${source.length} base texture as level 0.`, 0, new Map(), {
        texels: source.reduce((sum, line) => sum + line.length, 0),
    });

    while (levels[levels.length - 1]!.length > 1 || (levels[levels.length - 1]![0]?.length ?? 1) > 1) {
        const current = levels[levels.length - 1]!;
        const height = current.length;
        const width = current[0]?.length ?? 1;
        const nextHeight = Math.max(1, Math.floor(height / 2));
        const nextWidth = Math.max(1, Math.floor(width / 2));
        const next: number[][] = Array.from({ length: nextHeight }, () =>
            new Array<number>(nextWidth).fill(Number.NaN),
        );
        const level = levels.length;
        levels.push(next);

        yield emit(`Build level ${level}: ${nextWidth}×${nextHeight}, half of the level below.`, 1, new Map(), {
            level,
        });

        for (let row = 0; row < nextHeight; row += 1) {
            for (let col = 0; col < nextWidth; col += 1) {
                const r0 = Math.floor((row * height) / nextHeight);
                const r1 = Math.floor(((row + 1) * height) / nextHeight);
                const c0 = Math.floor((col * width) / nextWidth);
                const c1 = Math.floor(((col + 1) * width) / nextWidth);
                const children: Array<[number, number]> = [];
                for (let r = r0; r < r1; r += 1) {
                    for (let c = c0; c < c1; c += 1) {
                        children.push([r, c]);
                    }
                }
                const childStates = new Map<string, EntityState>(
                    children.map(([r, c]) => [nodeId(level - 1, r, c), "comparing"]),
                );
                yield emit(
                    `Block (${row}, ${col}) gathers ${children.length} texels from level ${level - 1}.`,
                    2,
                    childStates,
                    { level, row, col },
                );

                const values = children.map(([r, c]) => current[r]![c]!);
                const average = values.reduce((sum, v) => sum + v, 0) / values.length;
                yield emit(
                    `Average [${values.map((v) => v.toFixed(2)).join(", ")}] = ${average.toFixed(4)}.`,
                    3,
                    childStates,
                    { level, row, col, average: Number(average.toFixed(6)) },
                );

                next[row]![col] = average;
                yield emit(
                    `Store ${average.toFixed(4)} at level ${level} texel (${row}, ${col}).`,
                    4,
                    new Map([[nodeId(level, row, col), "active"]]),
                    { level, row, col },
                );
            }
        }

        yield emit(
            `Level ${level} is complete at ${nextWidth}×${nextHeight}; ${nextWidth === 1 && nextHeight === 1 ? "the pyramid is finished." : "halve again."}`,
            5,
            new Map(),
            { level },
        );
    }

    yield emit(
        `Return the mip pyramid with ${levels.length} levels, from ${source[0]?.length ?? 0}×${source.length} down to 1×1.`,
        6,
        new Map(),
        { levels: levels.length },
    );
}

const module: AlgorithmModule = {
    id: "mipmap-generation",
    name: "Mipmap Generation",
    category: "computer-graphics",
    complexity: { time: "O(N)", space: "O(N)" },
    defaultInput: { texture: DEFAULT_TEXTURE },
    visualType: "tree",
    run,
    pseudocode: [
        "start with the base texture as level 0",
        "while the current level is larger than 1×1",
        "for each block of the current level",
        "average the texel values in the block",
        "store the average in the next level",
        "the next level is half the size",
        "return the mip pyramid",
    ],
    education: {
        intuition:
            "A texture seen at a distance covers many screen pixels per texel, so point sampling picks one texel and ignores the rest, producing shimmering aliasing. A mip pyramid stores prefiltered copies at every power-of-two scale; the sampler then reads the level whose texel density matches the pixel footprint.",
        invariants: [
            "Level k has dimensions max(1, ⌊w/2^k⌋) × max(1, ⌊h/2^k⌋).",
            "Each texel of level k+1 is the mean of the 2×2 block below it.",
            "For power-of-two textures, the mean of every level equals the mean of the base texture.",
        ],
        correctness:
            "By induction, level k is the box-filtered average of each 2^k × 2^k block of the base texture. The base case is level 0. The step averages four level-k texels, each already the mean of its block, and the four blocks tile the larger block exactly, so their mean is the mean of the whole. Every texel therefore stores the correct prefiltered value, and the parent links form a tree because each block has exactly one parent.",
        complexityRationale:
            "Level k has N/4^k texels and each costs a constant number of additions. The total is N + N/4 + N/16 + … < 4N/3, so O(N) time. All levels together hold the same geometric series, O(N) space.",
        uses: [
            "GPU texture sampling with trilinear filtering",
            "Level-of-detail selection for terrain and sprites",
            "Image pyramids in vision and compositing",
        ],
        references: [
            "Williams, 'Pyramidal Parametrics', SIGGRAPH 1983",
            "Akenine-Möller, Haines, and Hoffman, Real-Time Rendering",
            "Burt and Adelson, 'The Laplacian Pyramid as a Compact Image Code', 1983",
        ],
        workedExample:
            "A 4×4 texture [[0,2,4,6],[2,4,6,8],[4,6,8,10],[6,8,10,12]] has mean 6. Level 1 averages 2×2 blocks to [[2,5],[5,8]], whose mean is still 6. Level 2 averages that to [[4.5]], the root. Each halving keeps the overall mean, and the root is the mean of the whole texture.",
    },
};

export default module;
