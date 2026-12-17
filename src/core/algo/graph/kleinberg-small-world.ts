/**
 * kleinberg-small-world.ts - Kleinberg Navigable Small World
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Kleinberg's model places vertices on an n by n grid and gives every vertex a
 * long-range contact chosen with probability proportional to 1/d^2, where d is
 * the Manhattan distance between the endpoints. The inverse-square exponent is
 * special: greedy routing, which always moves to the neighbor closest to the
 * target, then finds the target in O(log^2 n) expected hops. With a flatter
 * distribution the long links are too short to help, and with a steeper one
 * they are too random to steer; 1/d^2 is the critical balance.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2 * G) to build links plus O(H * D) for H greedy hops
 *   Space: O(n^2 + L) for the grid, the long-range links, and the route
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Grid edges are plain; long-range contacts are BLUE (active) arrows.
 *   - The current vertex is YELLOW (comparing), the target is GREEN (sorted),
 *     and vertices already on the route are ORANGE (visited).
 *   - meta reports the hop count, the remaining distance, and the route.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface KleinbergInput {
    size?: number;
    seed?: number;
    source?: string;
    target?: string;
}

function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as KleinbergInput | null) ?? {};
    const size = Math.max(2, Math.min(8, Math.floor(Number(task.size ?? 6)) || 6));
    const seed = Math.floor(Number(task.seed ?? 7)) || 7;
    const rng = makeRng(seed);
    const label = (row: number, col: number): string =>
        `${String.fromCharCode(65 + row)}${col + 1}`;
    const coord = new Map<string, [number, number]>();
    for (let row = 0; row < size; row += 1) {
        for (let col = 0; col < size; col += 1) {
            coord.set(label(row, col), [row, col]);
        }
    }
    const labels = [...coord.keys()];
    const nodes = makeGraphNodes(labels);
    const sourceLabel = coord.has(String(task.source)) ? String(task.source) : "A1";
    const targetLabel = coord.has(String(task.target))
        ? String(task.target)
        : label(size - 1, size - 1);

    const gridNeighbors = (name: string): string[] => {
        const [row, col] = coord.get(name) as [number, number];
        const result: string[] = [];
        if (row > 0) result.push(label(row - 1, col));
        if (row < size - 1) result.push(label(row + 1, col));
        if (col > 0) result.push(label(row, col - 1));
        if (col < size - 1) result.push(label(row, col + 1));
        return result;
    };
    const distance = (a: string, b: string): number => {
        const [r1, c1] = coord.get(a) as [number, number];
        const [r2, c2] = coord.get(b) as [number, number];
        return Math.abs(r1 - r2) + Math.abs(c1 - c2);
    };

    const longRange = new Map<string, string>();
    const gridEdges: Array<[string, string]> = [];
    for (const name of labels) {
        for (const other of gridNeighbors(name)) {
            if (name < other) {
                gridEdges.push([name, other]);
            }
        }
    }

    let step = 0;
    const frame = (
        description: string,
        line: number,
        longRangeShown: Map<string, string>,
        current: string | null,
        route: string[],
        usedLong: Set<string>,
    ): VisualFrame => {
        const routeSet = new Set(route);
        const entities = nodes.map((node) => {
            const name = String(node.value);
            let state: EntityState = "unvisited";
            if (name === targetLabel) state = "sorted";
            else if (name === current) state = "comparing";
            else if (routeSet.has(name)) state = "visited";
            return { ...node, state };
        });
        const edges = [
            ...gridEdges.map(([a, b]) => ({
                id: `edge-grid-${a}-${b}`,
                sourceId: `node-${a}`,
                targetId: `node-${b}`,
                label: "",
                state: "idle" as EntityState,
                directed: false,
            })),
            ...[...longRangeShown.entries()].map(([a, b]) => ({
                id: `edge-lr-${a}-${b}`,
                sourceId: `node-${a}`,
                targetId: `node-${b}`,
                label: "1/d²",
                state: (usedLong.has(`${a}-${b}`) ? "active" : "highlight") as EntityState,
                directed: true,
            })),
        ];
        return {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                gridSize: size,
                source: sourceLabel,
                target: targetLabel,
                hops: Math.max(0, route.length - 1),
                remainingDistance: current ? distance(current, targetLabel) : 0,
                route: [...route],
                longRange: [...longRangeShown.entries()].map(([a, b]) => `${a}->${b}`),
                longRangeLinks: longRangeShown.size,
            },
        };
    };

    yield frame(
        `Place a ${size} by ${size} grid and connect horizontal and vertical neighbors.`,
        0,
        new Map(),
        null,
        [],
        new Set(),
    );
    step += 1;

    for (let row = 0; row < size; row += 1) {
        for (let col = 0; col < size; col += 1) {
            const from = label(row, col);
            const candidates = labels.filter((other) => other !== from);
            const weights = candidates.map((other) => {
                const d = distance(from, other);
                return 1 / (d * d);
            });
            const total = weights.reduce((sum, value) => sum + value, 0);
            let draw = rng() * total;
            let chosen = candidates[candidates.length - 1] as string;
            for (let i = 0; i < candidates.length; i += 1) {
                draw -= weights[i] as number;
                if (draw <= 0) {
                    chosen = candidates[i] as string;
                    break;
                }
            }
            longRange.set(from, chosen);
        }
        const visible = new Map(
            [...longRange.entries()].filter(([a]) => a <= label(row, size - 1)),
        );
        yield frame(
            `Row ${String.fromCharCode(65 + row)}: added long-range contacts with weight 1/d².`,
            1,
            visible,
            null,
            [],
            new Set(),
        );
        step += 1;
    }

    const route: string[] = [sourceLabel];
    const usedLong = new Set<string>();
    yield frame(
        `Start greedy routing at ${sourceLabel}; the target is ${targetLabel}.`,
        2,
        longRange,
        sourceLabel,
        route,
        usedLong,
    );
    step += 1;

    let current = sourceLabel;
    let guard = 0;
    const limit = size * size;
    while (current !== targetLabel && guard < limit) {
        guard += 1;
        const outgoing = longRange.get(current);
        const candidates = [...gridNeighbors(current), ...(outgoing ? [outgoing] : [])];
        let best = candidates[0] as string;
        let bestDistance = distance(best, targetLabel);
        for (const candidate of candidates) {
            const d = distance(candidate, targetLabel);
            if (d < bestDistance || (d === bestDistance && candidate < best)) {
                best = candidate;
                bestDistance = d;
            }
        }
        yield frame(
            `From ${current}, the closest neighbor to ${targetLabel} is ${best} at distance ${bestDistance}.`,
            3,
            longRange,
            current,
            route,
            usedLong,
        );
        step += 1;

        if (best === outgoing && outgoing) {
            usedLong.add(`${current}-${outgoing}`);
        }
        current = best;
        route.push(current);
        yield frame(
            `Move to ${current}; ${route.length - 1} hop(s) taken.`,
            4,
            longRange,
            current,
            route,
            usedLong,
        );
        step += 1;
    }

    yield frame(
        current === targetLabel
            ? `Target ${targetLabel} reached after ${route.length - 1} hop(s); stop.`
            : `Hop limit reached at ${current}; stop.`,
        5,
        longRange,
        current,
        route,
        usedLong,
    );
    step += 1;

    yield frame(
        `Done: greedy route ${route.join(" -> ")} uses ${route.length - 1} hop(s) on a ${size} by ${size} grid.`,
        6,
        longRange,
        targetLabel,
        route,
        usedLong,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A grid alone is a bad place to route: you can only shave one step off the distance at a time. Long-range shortcuts fix that, but only if they are distributed just right. Kleinberg showed that choosing a contact at distance d with probability proportional to 1/d^2 makes greedy routing efficient, because each hop halves the expected remaining distance in a scale-free way.",
        invariants: [
            "Every vertex has exactly one outgoing long-range contact.",
            "Each greedy hop strictly decreases the Manhattan distance to the target.",
            "Grid edges are undirected; long-range contacts are directed from their owner.",
        ],
        correctness:
            "On a grid, at least one grid neighbor is closer to the target unless the target is reached, so greedy routing never stalls. The inverse-square law guarantees that the probability of landing inside the ball of radius r around the target is proportional to the number of scales crossed, giving O(log^2 n) expected hops. A steeper or flatter exponent breaks this harmonic balance and the expected route length becomes polynomial in n.",
        complexityRationale:
            "Sampling one contact per vertex over O(n^2) vertices costs O(n^2 * G) with G the number of candidate distances. Each greedy hop inspects at most four grid neighbors plus one long-range contact, so H hops cost O(H). The grid, links, and route occupy O(n^2 + L) space.",
        uses: [
            "Explaining why real social networks support short greedy chains",
            "Designing peer-to-peer overlays with efficient decentralized lookup",
            "Studying the effect of link-length distributions on navigability",
        ],
        references: [
            "Kleinberg, The small-world phenomenon: an algorithm perspective, 2000",
            "Watts and Strogatz, Collective dynamics of small-world networks, 1998",
        ],
        workedExample:
            "On a 3 by 3 grid from A1 to C3, the farthest corner is four grid steps away. A long-range contact from A1 to B3 cuts the remaining distance to one, so the route takes two hops instead of four. The weight of B3 is 1/9 versus 1/16 for B2 at distance two, so farther contacts are individually less likely but there are many more of them.",
    },
    id: "kleinberg-small-world",
    name: "Kleinberg Small World",
    category: "graph",
    complexity: { time: "O(n^2 * G + H * D)", space: "O(n^2 + L)" },
    defaultInput: { size: 6, seed: 7, source: "A1", target: "F6" },
    visualType: "graph",
    run,
    pseudocode: [
        "place an n by n grid and connect horizontal and vertical neighbors",
        "give every node one long-range link, farther nodes less likely by 1/d^2",
        "start greedy routing at the source node",
        "among grid and long-range neighbors, pick the one closest to the target",
        "move there and record the hop",
        "stop when the target is reached",
        "done: report the route length",
    ],
};

export default module;
