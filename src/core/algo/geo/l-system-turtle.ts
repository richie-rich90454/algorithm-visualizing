/**
 * l-system-turtle.ts – Lindenmayer systems interpreted by a turtle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An L-system rewrites a string in parallel: every symbol is replaced by its
 * rule at the same time, generation after generation. The resulting string is
 * then read by a turtle, where a forward symbol draws a segment, plus and
 * minus rotate the heading, and brackets save and restore the turtle state.
 * Simple rules produce plants, snowflakes, and space-filling curves.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · generations) for the rewriting and O(n) for the trace
 *   Space: O(n) for the current string and the traced polyline
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The traced polyline is drawn as BLUE edges (active).
 *   - The turtle tip is a GREEN node (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Rewriting is context free: each symbol expands independently.
 *   - Brackets never change the drawn figure, only the turtle state.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

type Rules = Record<string, string>;

interface Trace {
    nodes: Pt[];
    edges: Array<[number, number]>;
}

const ANGLE = 25;
const GENERATIONS = 3;
const AXIOM = "X";
const RULES: Rules = { X: "F+[[X]-X]-F[-FX]+X", F: "FF" };

function expand(axiom: string, rules: Rules, generations: number): string[] {
    const stages: string[] = [axiom];
    let current = axiom;
    for (let g = 0; g < generations; g += 1) {
        let next = "";
        for (const ch of current) next += rules[ch] ?? ch;
        stages.push(next);
        current = next;
    }
    return stages;
}

function trace(str: string, angleDeg: number, step: number): Trace {
    const rad = (angleDeg * Math.PI) / 180;
    const nodes: Pt[] = [[0, 0]];
    const edges: Array<[number, number]> = [];
    const stack: Array<[number, number, number, number]> = [];
    let x = 0;
    let y = 0;
    let heading = 0;
    let current = 0;
    for (const ch of str) {
        if (ch === "F") {
            x += step * Math.cos(heading);
            y += step * Math.sin(heading);
            nodes.push([x, y]);
            edges.push([current, nodes.length - 1]);
            current = nodes.length - 1;
        } else if (ch === "+") {
            heading += rad;
        } else if (ch === "-") {
            heading -= rad;
        } else if (ch === "[") {
            stack.push([x, y, heading, current]);
        } else if (ch === "]") {
            const saved = stack.pop();
            if (saved) {
                [x, y, heading, current] = saved;
            }
        }
    }
    return { nodes, edges };
}

function entitiesFor(t: Trace, final: boolean): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = t.nodes.map(([x, y], index) => ({
        id: `pt-${index}`,
        type: "node" as const,
        label: index === t.nodes.length - 1 ? "turtle" : "",
        value: [x, y],
        state: index === t.nodes.length - 1 ? (final ? "sorted" : "active") : "visited",
        x: x * 120,
        y: -y * 120,
        width: 0,
        height: 0,
        metadata: { index, x, y },
    }));
    const edges: VisualEdge[] = t.edges.map(([from, to], index) => ({
        id: `seg-${index}`,
        sourceId: `pt-${from}`,
        targetId: `pt-${to}`,
        label: "",
        state: final ? "path" : "active",
        directed: false,
    }));
    return { entities, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { axiom?: string; rules?: Rules; generations?: number; angle?: number } | null) ?? {};
    const axiom = task.axiom ?? AXIOM;
    const rules = task.rules ?? RULES;
    const generations = Math.max(0, Math.min(4, Math.floor(task.generations ?? GENERATIONS)));
    const angle = task.angle ?? ANGLE;

    const stages = expand(axiom, rules, generations);
    let step = 0;

    const start = trace(axiom, angle, 1);
    yield {
        stepNumber: step,
        entities: entitiesFor(start, false).entities,
        edges: entitiesFor(start, false).edges,
        description: `Axiom "${axiom}" traced with a ${angle} degree turn.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { generation: 0, stringLength: axiom.length, segments: start.edges.length },
    };
    step += 1;

    for (let g = 1; g <= generations; g += 1) {
        const str = stages[g] ?? "";
        const scale = 1 / 3 ** g;
        const t = trace(str, angle, scale);

        yield {
            stepNumber: step,
            entities: entitiesFor(t, false).entities,
            edges: entitiesFor(t, false).edges,
            description: `Generation ${g}: rewrote every symbol simultaneously to ${str.length} symbols.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { generation: g, stringLength: str.length, segments: t.edges.length },
        };
        step += 1;

        if (g === 1) {
            for (let i = 0; i < str.length; i += 1) {
                const ch = str[i] ?? "";
                const prefix = trace(str.slice(0, i + 1), angle, scale);
                const line = ch === "F" ? 4 : ch === "+" || ch === "-" ? 5 : ch === "[" || ch === "]" ? 6 : 3;
                const action =
                    ch === "F"
                        ? "draw a segment forward"
                        : ch === "+"
                          ? "turn left"
                          : ch === "-"
                            ? "turn right"
                            : ch === "["
                              ? "push the turtle state"
                              : ch === "]"
                                ? "pop the turtle state"
                                : `ignore "${ch}"`;
                yield {
                    stepNumber: step,
                    entities: entitiesFor(prefix, false).entities,
                    edges: entitiesFor(prefix, false).edges,
                    description: `Turtle reads "${ch}": ${action}.`,
                    codeLineNumber: line,
                    layout: "point",
                    meta: { generation: g, symbol: i, segments: prefix.edges.length },
                };
                step += 1;
            }
        }

        yield {
            stepNumber: step,
            entities: entitiesFor(t, false).entities,
            edges: entitiesFor(t, false).edges,
            description: `Generation ${g} complete: ${t.edges.length} segments.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { generation: g, stringLength: str.length, segments: t.edges.length },
        };
        step += 1;
    }

    const finalStr = stages[stages.length - 1] ?? axiom;
    const finalTrace = trace(finalStr, angle, 1 / 3 ** generations);
    const last = entitiesFor(finalTrace, true);
    const firstNode = finalTrace.nodes[0] ?? [0, 0];
    const endNode = finalTrace.nodes[finalTrace.nodes.length - 1] ?? [0, 0];
    yield {
        stepNumber: step,
        entities: last.entities,
        edges: last.edges,
        description: `Done: ${finalTrace.edges.length} segments from ${finalStr.length} symbols; closed = ${Math.hypot(endNode[0] - firstNode[0], endNode[1] - firstNode[1]) < 1e-9}.`,
        codeLineNumber: 7,
        layout: "point",
        meta: {
            generation: generations,
            stringLength: finalStr.length,
            segments: finalTrace.edges.length,
            ruleString: finalStr,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An L-system is a grammar for shapes. A short string is repeatedly rewritten by parallel rules, the way a plant grows by repeating a bud pattern. A turtle then walks the long final string: forward draws, turns rotate, and brackets let it branch and return. A handful of characters can therefore describe an intricate snowflake or fern.",
        invariants: [
            "Every symbol expands independently of its neighbors at each generation.",
            "The number of forward symbols is multiplied by the number of forward symbols in their rule.",
            "A bracket pair returns the turtle to exactly the saved position and heading."
        ],
        correctness:
            "The rewriting step applies each rule to every symbol of the current string, which is exactly the parallel derivation defined by the L-system. The turtle interpreter consumes the derived string left to right: forward symbols advance by one step along the heading, signs rotate it, and brackets restore a saved state. Because the bracket restore is exact, the traced polyline is precisely the figure the grammar describes.",
        complexityRationale:
            "If the string grows to n symbols, one rewriting pass scans n symbols and the turtle scans n symbols once, so a generation costs O(n). Over all generations the total is O(n · generations). The current string and the traced polyline each need O(n) space.",
        uses: [
            "Procedural generation of plants and branching structures",
            "Describing fractal curves such as the Koch snowflake",
            "Teaching parallel rewriting and turtle geometry"
        ],
        references: [
            "Lindenmayer, Mathematical Models for Cellular Interactions in Development, 1968",
            "Prusinkiewicz and Lindenmayer, The Algorithmic Beauty of Plants, 1990"
        ],
        workedExample:
            "With axiom F--F--F, rule F → F+F--F+F, and a 60 degree turn, generation 1 has 12 forward symbols instead of 3. Rescaling each segment by 1/3 keeps the figure inside the original triangle while the perimeter grows by 4/3 per generation, which is the classic Koch snowflake."
    },

    id: "l-system-turtle",
    name: "L-System Turtle Graphics",
    category: "geometry",
    complexity: { time: "O(n · generations)", space: "O(n)" },
    defaultInput: { axiom: AXIOM, rules: RULES, generations: GENERATIONS, angle: ANGLE },
    visualType: "graph",
    run,
    pseudocode: [
        "start from the axiom string and the rewrite rules",
        "replace every symbol simultaneously using its rule",
        "repeat the rewriting for the chosen number of generations",
        "walk the final string with a turtle, one symbol at a time",
        "draw a segment for a forward symbol",
        "turn left or right for a plus or minus symbol",
        "push and pop the turtle state for the bracket symbols",
        "done: the traced polyline is the L-system figure",
    ],
};

export default module;
