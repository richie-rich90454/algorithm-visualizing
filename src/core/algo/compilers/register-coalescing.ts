/**
 * register-coalescing.ts - Register Coalescing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A copy instruction `a <- b` can often be removed by giving a and b the same
 * register. But only if that is safe: two values that are simultaneously live
 * must stay in different registers. The pass builds the interference graph
 * from liveness, collects the move pairs, and merges a pair only when the
 * merged node can still be colored with K registers. Two classic tests decide
 * that: Briggs asks whether the merged node has fewer than K neighbors of
 * significant degree, and George asks whether every neighbor of one endpoint is
 * either significant or already adjacent to the other.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(I * V) for I instructions and V variables
 *   Space: O(V^2) for the interference graph
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One node per group of coalesced variables, labeled by its members.
 *   - An edge means two groups interfere and cannot share a register.
 *   - The move pair under test is YELLOW; merged groups are GREEN.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Instruction {
    text: string;
    def: string | null;
    uses: string[];
    move: string | null;
}

interface Task {
    registers?: number;
    instructions?: string[];
}

const DEFAULT_REGISTERS = 3;
const DEFAULT_INSTRUCTIONS = [
    "a = 1",
    "b = 2",
    "t = a",
    "x = b + 1",
    "w = x",
    "y = t + x",
    "return y",
];

const IDENTIFIER = /[A-Za-z_][A-Za-z0-9_]*/g;

function identifiers(text: string): string[] {
    return text.match(IDENTIFIER) ?? [];
}

function parseInstruction(text: string): Instruction {
    const trimmed = text.trim();
    if (trimmed.startsWith("return")) {
        return { text: trimmed, def: null, uses: identifiers(trimmed.slice(6)), move: null };
    }
    const [rawLeft = "", rawRight = ""] = trimmed.split("=");
    const def = rawLeft.trim();
    const right = rawRight.trim();
    const uses = identifiers(right);
    const move = uses.length === 1 && /^[A-Za-z_][A-Za-z0-9_]*$/.test(right) ? uses[0] : null;
    return { text: trimmed, def: def.length > 0 ? def : null, uses, move };
}

function normalize(input: unknown): { registers: number; instructions: Instruction[] } {
    const task = (input as Task | null) ?? {};
    const registers = Number.isFinite(task.registers) ? Math.max(1, Math.floor(Number(task.registers))) : DEFAULT_REGISTERS;
    const source = Array.isArray(task.instructions) && task.instructions.length > 0 ? task.instructions : DEFAULT_INSTRUCTIONS;
    return { registers, instructions: source.filter((text) => typeof text === "string").map(parseInstruction) };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { registers, instructions } = normalize(input);
    const variables = [...new Set(instructions.flatMap((ins) => [...(ins.def ? [ins.def] : []), ...ins.uses]))].sort();
    const adjacency = new Map<string, Set<string>>(variables.map((name) => [name, new Set<string>()]));
    const parent = new Map<string, string>(variables.map((name) => [name, name]));
    const moves: Array<[string, string]> = [];
    const merged: string[] = [];
    const rejected: string[] = [];
    let pair: [string, string] | null = null;
    let step = 0;

    function find(name: string): string {
        let root = name;
        while (parent.get(root) !== root) root = parent.get(root) as string;
        while (parent.get(name) !== root) {
            const next = parent.get(name) as string;
            parent.set(name, root);
            name = next;
        }
        return root;
    }

    function members(root: string): string[] {
        return variables.filter((name) => find(name) === root);
    }

    function groupAdjacency(root: string): Set<string> {
        const result = new Set<string>();
        for (const member of members(root)) {
            for (const neighbor of adjacency.get(member) ?? []) {
                const other = find(neighbor);
                if (other !== root) result.add(other);
            }
        }
        return result;
    }

    function addEdge(a: string, b: string): boolean {
        if (a === b) return false;
        const first = adjacency.get(a) as Set<string>;
        const second = adjacency.get(b) as Set<string>;
        const fresh = !first.has(b);
        first.add(b);
        second.add(a);
        return fresh;
    }

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const roots = [...new Set(variables.map(find))].sort();
        const entities: VisualEntity[] = roots.map((root) => {
            const group = members(root);
            let state: EntityState = group.length > 1 ? "sorted" : "idle";
            if (pair && (find(pair[0]) === root || find(pair[1]) === root)) state = "comparing";
            return {
                id: `node-${root}`,
                type: "node" as const,
                label: group.join("|"),
                value: group.length,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { members: group.join(","), degree: groupAdjacency(root).size },
            };
        });
        const edges: VisualEdge[] = [];
        const seen = new Set<string>();
        for (const root of roots) {
            for (const other of groupAdjacency(root)) {
                const key = root < other ? `${root}-${other}` : `${other}-${root}`;
                if (seen.has(key)) continue;
                seen.add(key);
                const hot = pair !== null && ((find(pair[0]) === root && find(pair[1]) === other) || (find(pair[1]) === root && find(pair[0]) === other));
                edges.push({
                    id: `edge-${key}`,
                    sourceId: `node-${root}`,
                    targetId: `node-${other}`,
                    label: "",
                    state: hot ? "comparing" : "idle",
                    directed: false,
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                registers,
                groups: roots.map((root) => members(root).join("|")),
                moves: moves.map(([a, b]) => `${a}<-${b}`),
                merged,
                rejected,
                interference: [...seen].sort(),
                ...extra,
            },
        };
    };

    yield frame(`${instructions.length} instruction(s) over ${variables.length} variable(s) with ${registers} register(s).`, 0);

    const live = new Set<string>();
    for (let index = instructions.length - 1; index >= 0; index -= 1) {
        const ins = instructions[index] as Instruction;
        for (const name of live) {
            if (ins.def && name !== ins.def && name !== ins.move && addEdge(ins.def, name)) {
                yield frame(`Instruction ${index} defines ${ins.def} while ${name} is live: interference edge.`, 1, {
                    instruction: index,
                    edge: `${ins.def}-${name}`,
                });
            }
        }
        if (ins.def) live.delete(ins.def);
        for (const use of ins.uses) live.add(use);
        yield frame(`After scanning instruction ${index} backward, live = {${[...live].sort().join(",")}}.`, 0, {
            instruction: index,
            live: [...live].sort(),
        });
    }

    for (const ins of instructions) {
        if (ins.def && ins.move) moves.push([ins.def, ins.move]);
    }
    yield frame(`Move pairs from copy instructions: ${moves.map(([a, b]) => `${a}<-${b}`).join(", ") || "none"}.`, 2);

    for (const [a, b] of moves) {
        pair = [a, b];
        const rootA = find(a);
        const rootB = find(b);
        if (rootA === rootB) {
            yield frame(`${a} and ${b} already share a group; skip.`, 3, { pair: `${a}<-${b}` });
            continue;
        }
        if (groupAdjacency(rootA).has(rootB)) {
            rejected.push(`${a}<-${b}`);
            yield frame(`${a} and ${b} interfere, so they cannot share a register.`, 3, { pair: `${a}<-${b}` });
            continue;
        }
        yield frame(`${a} and ${b} do not interfere; test whether the merge stays ${registers}-colorable.`, 3, {
            pair: `${a}<-${b}`,
        });

        const neighborsA = groupAdjacency(rootA);
        const neighborsB = groupAdjacency(rootB);
        const unionNeighbors = new Set([...neighborsA, ...neighborsB]);
        unionNeighbors.delete(rootA);
        unionNeighbors.delete(rootB);
        const significant = [...unionNeighbors].filter((root) => groupAdjacency(root).size >= registers).length;
        const briggs = significant < registers;
        const george = [...neighborsB].every(
            (neighbor) => groupAdjacency(neighbor).size >= registers || neighborsA.has(neighbor),
        );
        yield frame(
            `Briggs: ${significant} significant neighbor(s) < ${registers} is ${briggs}; George is ${george}.`,
            4,
            { pair: `${a}<-${b}`, significant, briggs, george },
        );

        if (briggs || george) {
            parent.set(rootB, rootA);
            merged.push(`${a}<-${b}`);
            yield frame(`Merge ${b} into ${a}: the group is now {${members(rootA).join(",")}}.`, 5, {
                pair: `${a}<-${b}`,
            });
        } else {
            rejected.push(`${a}<-${b}`);
            yield frame(`Neither test passes; keep ${a} and ${b} in separate registers.`, 4, {
                pair: `${a}<-${b}`,
            });
        }
    }

    pair = null;
    yield frame(
        `Done: ${merged.length} move(s) coalesced into ${[...new Set(variables.map(find))].length} group(s); ${rejected.length} rejected.`,
        6,
    );
}

const module: AlgorithmModule = {
    id: "register-coalescing",
    name: "Register Coalescing",
    category: "compilers",
    complexity: { time: "O(I*V)", space: "O(V^2)" },
    defaultInput: { registers: DEFAULT_REGISTERS, instructions: DEFAULT_INSTRUCTIONS },
    visualType: "graph",
    run,
    pseudocode: [
        "scan instructions backward to compute liveness",
        "a definition interferes with every variable live afterward",
        "collect move pairs from copy instructions a <- b",
        "skip a pair that already shares a group or interferes",
        "test Briggs (significant neighbors < K) or George",
        "merge the pair when either test passes",
        "done: report the coalesced groups and rejected moves",
    ],
    education: {
        intuition:
            "A copy between registers is pure overhead if the two values could simply be the same register. They can share exactly when they are never needed at the same time, which is what the interference graph records. Merging shrinks the graph and removes the copy, but a careless merge can raise the register requirement, so Briggs and George are conservative tests that only allow merges which cannot make the graph harder to color.",
        invariants: [
            "Every group is an independent set of the interference graph.",
            "A merge only joins groups with no edge between them.",
            "Briggs or George holds for every accepted merge.",
            "Liveness of a variable is the union of the liveness of its uses minus its definitions.",
        ],
        correctness:
            "Liveness is the least fixed point of the backward equations, and a definition interferes with exactly the variables whose values must survive across it, so any valid register assignment colors the interference graph. Coalescing identifies two non-adjacent nodes. Briggs' condition guarantees that any K-coloring of the new graph extends to the old one, and George's condition does the same by ensuring the removed node's neighbors can all take the other node's color. Thus a sequence of safe merges preserves K-colorability, and every final group can share one register.",
        complexityRationale:
            "The backward scan visits each instruction and each variable live at it, so it is O(I*V). Each move test inspects at most V neighbors and their adjacency, and there are O(V) moves, giving O(V^3) in the worst case for the simple implementation. The graph stores up to V^2 edges.",
        uses: [
            "Removing register-to-register copies before allocation",
            "Shrinking interference graphs for faster coloring",
            "Cleaning up phi-related copies after SSA destruction",
            "Reducing spill code in optimizing compilers",
        ],
        references: [
            "Chaitin, G. et al., Register Allocation via Coloring, Computer Languages, 1981",
            "Briggs, P., Cooper, K., and Torczon, L., Improvements to Graph Coloring Register Allocation, TOPLAS 1994",
            "George, L. and Appel, A., Iterated Register Coalescing, TOPLAS 1996",
        ],
        workedExample:
            "For t = a with t later used alongside b, liveness makes t interfere with b while a is dead after the copy. Since t and a do not interfere, they merge into one node, the copy disappears, and the graph still has a coloring with three registers.",
    },
};

export default module;
