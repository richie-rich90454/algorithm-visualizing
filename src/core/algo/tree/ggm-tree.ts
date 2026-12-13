/**
 * ggm-tree.ts - Goldreich-Goldwasser-Micali pseudorandom function tree.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A GGM tree turns a short random seed into a pseudorandom function. The seed
 * labels the root. Every node label is stretched into two child labels by a
 * pseudorandom generator, one for bit 0 and one for bit 1. A query bit string
 * walks from the root to a leaf, and that leaf label is the function output.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^depth) - every node of the expanded tree is derived
 *   Space: O(2^depth) for the labels and the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being expanded is YELLOW (comparing).
 *   - The query path is CYAN (path).
 *   - The selected leaf is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A child label depends only on its parent label and its bit.
 *   - Different paths reach different leaves of the full binary tree.
 *   - The same seed and path always produce the same output.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface Task {
    depth?: number;
    path?: number[];
    seed?: number;
}

const DEFAULT_DEPTH = 3;
const DEFAULT_PATH = [0, 1, 0];
const DEFAULT_SEED = 7;

/** Toy 32-bit linear congruential generator used as the GGM stretcher. */
function prg(value: number): number {
    return (Math.imul(value, 1664525) + 1013904223) >>> 0;
}

function hex(value: number): string {
    return (value >>> 0).toString(16).padStart(8, "0").slice(-4);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const rawDepth =
        typeof task.depth === "number" && Number.isFinite(task.depth) ? Math.floor(task.depth) : DEFAULT_DEPTH;
    const depth = Math.min(4, Math.max(1, rawDepth));
    const sourcePath = Array.isArray(task.path) ? task.path : DEFAULT_PATH;
    const path = Array.from({ length: depth }, (_, index) => (sourcePath[index] === 1 ? 1 : 0));
    const seed =
        typeof task.seed === "number" && Number.isFinite(task.seed) ? Math.floor(task.seed) >>> 0 : DEFAULT_SEED;

    const ids: string[] = [""];
    for (let level = 0; level < depth; level += 1) {
        const frontier = ids.filter((id) => id.length === level);
        for (const id of frontier) {
            ids.push(`${id}0`, `${id}1`);
        }
    }

    const parentMap = new Map<string, string | null>(ids.map((id) => [id, null]));
    const labels = new Map<string, number>();
    const stateOf = new Map<string, EntityState>(ids.map((id) => [id, "unvisited"]));
    const placed = new Set<string>();
    let step = 0;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const visible = ids.filter((id) => placed.has(id));
        return {
            stepNumber: step,
            entities: makeTreeNodes(parentMap, visible).map((node) => {
                const nodePath = node.label;
                const value = labels.get(nodePath) ?? 0;
                return {
                    ...node,
                    label: hex(value),
                    state: stateOf.get(nodePath) ?? "unvisited",
                    metadata: { ...node.metadata, path: nodePath, label: value },
                };
            }),
            edges: makeTreeEdges(parentMap, visible).map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
    };

    placed.add("");
    labels.set("", seed);

    yield snapshot(`Read seed ${seed}, depth ${depth}, and query path ${path.join("")}.`, 0, {
        seed,
        depth,
        path: path.join(""),
    });
    step += 1;

    stateOf.set("", "comparing");
    yield snapshot(`The root label is the seed ${hex(seed)}.`, 1, { root: hex(seed) });
    step += 1;

    for (let level = 0; level < depth; level += 1) {
        const frontier = ids.filter((id) => id.length === level);
        for (const id of frontier) {
            const base = labels.get(id) ?? 0;
            for (const bit of [0, 1]) {
                const child = `${id}${bit}`;
                parentMap.set(child, id);
                placed.add(child);
                labels.set(child, prg((base + (bit === 0 ? 0x9e3779b9 : 0x85ebca6b)) >>> 0));
            }
            stateOf.set(id, "visited");
        }
        yield snapshot(
            `Level ${level + 1}: expand ${frontier.length} node${frontier.length === 1 ? "" : "s"} into left and right children.`,
            2,
            { level: level + 1, expanded: frontier.length },
        );
        step += 1;
        yield snapshot(`Hash every parent label with its bit to derive the level ${level + 1} labels.`, 3, {
            level: level + 1,
            labels: ids.filter((id) => id.length === level + 1).map((id) => labels.get(id) ?? 0),
        });
        step += 1;
    }

    yield snapshot(`The expansion reached the requested depth ${depth}.`, 4, { depth });
    step += 1;

    let cursor = "";
    for (const bit of path) {
        cursor = `${cursor}${bit}`;
        for (const [id, state] of stateOf) {
            if (state === "comparing") {
                stateOf.set(id, "visited");
            }
        }
        stateOf.set(cursor, "comparing");
        yield snapshot(`Query bit ${bit} moves to path ${cursor}, label ${hex(labels.get(cursor) ?? 0)}.`, 5, {
            path: cursor,
            label: labels.get(cursor) ?? 0,
        });
        step += 1;
    }

    stateOf.set(cursor, "path");
    const output = labels.get(cursor) ?? 0;
    yield snapshot(`The leaf at ${cursor} yields the pseudorandom output ${hex(output)}.`, 6, {
        output: hex(output),
        path: cursor,
        depth,
        seed,
    });
}

const module: AlgorithmModule = {
    id: "ggm-tree",
    name: "GGM Pseudorandom Tree",
    category: "tree",
    complexity: { time: "O(2^depth)", space: "O(2^depth)" },
    defaultInput: { depth: DEFAULT_DEPTH, path: DEFAULT_PATH, seed: DEFAULT_SEED },
    visualType: "tree",
    run,
    pseudocode: [
        "read the seed, the depth, and the query path",
        "set the root label from the seed",
        "expand every node into a left and a right child",
        "derive each child label by hashing the parent label and the bit",
        "repeat the expansion until the requested depth",
        "walk the query bits from the root downward",
        "return the label reached at the leaf",
    ],
    education: {
        intuition:
            "Think of the seed as a master key. At each node you use a one-way stretcher to manufacture two independent-looking keys, one per outgoing bit. Following a bit string down the tree gives you a key that depends on the whole string, yet you only had to store the seed.",
        invariants: [
            "The label at a node depends only on the seed and the path that reaches it.",
            "The two children of a node receive different labels because the bit changes the stretcher input.",
            "Every query path ends at exactly one leaf of the full binary tree.",
        ],
        correctness:
            "By induction on the path length, the label at path p equals the seed pushed through the stretcher once per bit of p. The walk in the algorithm follows exactly those bits, so the final cursor is at the leaf for the query and its label is the defined function value. Because the stretcher is a deterministic function, the output is reproducible for the same seed and path.",
        complexityRationale:
            "The full binary tree of depth d has 2^(d+1) - 1 nodes, and every node is derived once, so both time and space are O(2^d). The query walk itself is only O(d). In practice the tree is not materialized: a query derives only the d labels on its path.",
        uses: [
            "Building pseudorandom functions from pseudorandom generators",
            "Key derivation trees for symmetric cryptography",
            "Private information retrieval and secure computation protocols",
        ],
        references: [
            "Goldreich, Goldwasser, and Micali, How to Construct Random Functions, Journal of the ACM 33(4), 1986",
            "Katz and Lindell, Introduction to Modern Cryptography, Chapter 6 (pseudorandom functions)",
        ],
        workedExample:
            "With depth 2, seed 7, and path 1,0, the root label 7 is stretched into labels for paths 0 and 1. The walk takes the right child at bit 1, stretches that label again, and takes its left child at bit 0. The returned leaf label is the PRF value for input 10.",
    },
};

export default module;
