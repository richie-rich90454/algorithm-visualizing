/**
 * loop-fission.ts - Loop Fission (Loop Distribution)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A single loop body can often be split into several loops that sweep the
 * same iteration space. The split is legal for a group of statements when
 * every dependence among them stays inside the group or points forward to a
 * later group. Building the dependence graph on the statements and taking its
 * strongly connected components gives the coarsest legal split: statements
 * that depend on each other cyclically must share a loop, while acyclic
 * statements can run in separate loops in topological order.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m^3) for m statements using the reachability closure
 *   Space: O(m^2) for the dependence matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Column 0 holds one cell per statement, labeled with its source text.
 *   - Column 1 holds the loop number each statement was assigned to.
 *   - The statement under inspection is YELLOW (comparing); assigned
 *     statements are GREEN (sorted). Statements in one component share a
 *     loop number.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Stmt {
    text: string;
    reads: string[];
    writes: string[];
}

interface Task {
    statements?: Stmt[];
}

const DEFAULT_STATEMENTS: Stmt[] = [
    { text: "A[i] = B[i] + 1", reads: ["B"], writes: ["A"] },
    { text: "C[i] = A[i] * 2", reads: ["A"], writes: ["C"] },
    { text: "B[i] = C[i] - 1", reads: ["C"], writes: ["B"] },
    { text: "D[i] = A[i] + B[i]", reads: ["A", "B"], writes: ["D"] },
];

function normalize(input: unknown): Stmt[] {
    const task = (input as Task | null) ?? {};
    const raw = Array.isArray(task.statements) && task.statements.length > 0 ? task.statements : DEFAULT_STATEMENTS;
    const cleaned = raw
        .filter((stmt): stmt is Stmt => !!stmt && typeof stmt.text === "string")
        .map((stmt) => ({
            text: stmt.text,
            reads: Array.isArray(stmt.reads) ? stmt.reads.filter((name) => typeof name === "string") : [],
            writes: Array.isArray(stmt.writes) ? stmt.writes.filter((name) => typeof name === "string") : [],
        }))
        .slice(0, 10);
    return cleaned.length > 0
        ? cleaned
        : DEFAULT_STATEMENTS.map((stmt) => ({ ...stmt, reads: [...stmt.reads], writes: [...stmt.writes] }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const statements = normalize(input);
    const m = statements.length;
    const edges: [number, number][] = [];
    const adjacency: boolean[][] = Array.from({ length: m }, () => new Array<boolean>(m).fill(false));
    const component: number[] = new Array<number>(m).fill(-1);
    const loopOf: number[] = new Array<number>(m).fill(-1);
    let current = -1;
    let step = 0;

    const membersOf = (target: number[]): number[][] => {
        const groups = new Map<number, number[]>();
        target.forEach((id, index) => {
            if (id < 0) return;
            const list = groups.get(id) ?? [];
            list.push(index);
            groups.set(id, list);
        });
        return [...groups.keys()].sort((a, b) => a - b).map((id) => groups.get(id) as number[]);
    };

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let index = 0; index < m; index += 1) {
            const assigned = loopOf[index]! >= 0;
            entities.push({
                id: `stmt-${index}`,
                type: "cell",
                label: statements[index]!.text,
                value: index,
                state: index === current ? "comparing" : assigned ? "sorted" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: index, col: 0 },
            });
            entities.push({
                id: `loop-${index}`,
                type: "cell",
                label: assigned ? `L${loopOf[index]}` : "-",
                value: loopOf[index]!,
                state: assigned ? "highlight" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: index, col: 1 },
            });
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                statements: statements.map((stmt) => stmt.text),
                edges: edges.map(([from, to]) => `${from}->${to}`),
                components: component.slice(),
                loopOf: loopOf.slice(),
                loops: membersOf(loopOf),
                ...extra,
            },
        };
    };

    yield frame(`Loop body with ${m} statement(s); look for a legal split into separate loops.`, 0);
    yield frame("Build the statement dependence graph G.", 1);

    for (let i = 0; i < m; i += 1) {
        for (let j = i + 1; j < m; j += 1) {
            current = j;
            const forward = statements[i]!.writes.some(
                (name) => statements[j]!.reads.includes(name) || statements[j]!.writes.includes(name),
            );
            const anti = statements[i]!.reads.some((name) => statements[j]!.writes.includes(name));
            if (forward || anti) {
                adjacency[i]![j] = true;
                edges.push([i, j]);
                yield frame(`Statements ${i} and ${j} touch a common array: add edge ${i} -> ${j}.`, 2, {
                    pair: [i, j],
                    added: true,
                });
            } else {
                yield frame(`Statements ${i} and ${j} touch no common array: no edge.`, 2, {
                    pair: [i, j],
                    added: false,
                });
            }
        }
    }
    current = -1;

    const reach: boolean[][] = adjacency.map((row) => row.slice());
    for (let k = 0; k < m; k += 1) {
        for (let i = 0; i < m; i += 1) {
            for (let j = 0; j < m; j += 1) {
                if (reach[i]![k] && reach[k]![j]) reach[i]![j] = true;
            }
        }
    }

    const compIds: number[] = new Array<number>(m).fill(-1);
    let compCount = 0;
    for (let i = 0; i < m; i += 1) {
        if (compIds[i] !== -1) continue;
        for (let j = i; j < m; j += 1) {
            if (compIds[j] === -1 && (j === i || (reach[i]![j] && reach[j]![i]))) {
                compIds[j] = compCount;
                component[j] = compCount;
            }
        }
        compCount += 1;
    }

    for (let c = 0; c < compCount; c += 1) {
        const members = component.map((id, index) => (id === c ? index : -1)).filter((index) => index >= 0);
        current = members[0] ?? -1;
        yield frame(`Component ${c} = {${members.join(", ")}} from mutual reachability.`, 3, {
            componentId: c,
            members,
        });
    }
    current = -1;

    let fused = 0;
    for (let c = 0; c < compCount; c += 1) {
        const members = component.map((id, index) => (id === c ? index : -1)).filter((index) => index >= 0);
        if (members.length > 1) {
            fused += 1;
            current = members[0] ?? -1;
            yield frame(
                `Component ${c} has ${members.length} mutually dependent statements; they must stay in one loop.`,
                4,
                { componentId: c, members },
            );
        }
    }
    current = -1;
    if (fused === 0) yield frame("Every component is a single statement; nothing must stay fused.", 4, { fused: 0 });

    const compEdges: Set<string> = new Set<string>();
    for (const [from, to] of edges) {
        const a = component[from]!;
        const b = component[to]!;
        if (a !== b) compEdges.add(`${a}->${b}`);
    }
    const indegree = new Array<number>(compCount).fill(0);
    for (const edge of compEdges) {
        const to = Number(edge.split("->")[1]);
        indegree[to] = (indegree[to] ?? 0) + 1;
    }
    const ready = Array.from({ length: compCount }, (_unused, id) => id).filter((id) => indegree[id] === 0);
    const order: number[] = [];
    while (ready.length > 0) {
        ready.sort((a, b) => a - b);
        const next = ready.shift() as number;
        order.push(next);
        for (const edge of compEdges) {
            const [from, to] = edge.split("->").map(Number);
            if (from === next) {
                indegree[to!] = (indegree[to!] ?? 0) - 1;
                if (indegree[to!] === 0) ready.push(to!);
            }
        }
    }

    for (let position = 0; position < order.length; position += 1) {
        const c = order[position] as number;
        yield frame(`Place component ${c} at position ${position} of the topological order.`, 5, {
            componentId: c,
            position,
        });
    }

    for (let loopIndex = 0; loopIndex < order.length; loopIndex += 1) {
        const c = order[loopIndex] as number;
        const members = component.map((id, index) => (id === c ? index : -1)).filter((index) => index >= 0);
        for (const index of members) loopOf[index] = loopIndex;
        yield frame(`Loop L${loopIndex} runs statements {${members.join(", ")}}.`, 6, {
            loop: loopIndex,
            members,
        });
    }

    yield frame(`Done: ${order.length} loop(s) from ${m} statement(s).`, 7, { loopCount: order.length });
}

const module: AlgorithmModule = {
    id: "loop-fission",
    name: "Loop Fission (Loop Distribution)",
    category: "compilers",
    complexity: { time: "O(m^3)", space: "O(m^2)" },
    defaultInput: { statements: DEFAULT_STATEMENTS },
    visualType: "grid",
    run,
    pseudocode: [
        "input: a loop body with m statements, each with read and write sets",
        "build a directed dependence graph G on the statements",
        "for each pair i < j: if they touch a common array, add the edge i -> j",
        "compute the strongly connected components of G",
        "each component with several statements must stay in one loop",
        "order the components topologically",
        "emit one loop per component, in that order",
        "done: report the number of loops and their statements",
    ],
    education: {
        intuition:
            "Splitting a fat loop into several thin loops can help each loop fit a register budget or vectorize on its own. The split is safe only when no statement in a later loop feeds a statement in an earlier one, because the sequential loop would have interleaved them iteration by iteration. Statements that feed each other in a cycle cannot be separated at all, so the strongly connected components of the dependence graph are exactly the groups that must travel together, and the rest can be ordered freely.",
        invariants: [
            "Every statement belongs to exactly one component and one loop.",
            "Two statements share a component exactly when each is reachable from the other.",
            "Every dependence edge either stays inside a component or points forward in the topological order.",
            "The condensation of the components is an acyclic graph, so a topological order always exists.",
        ],
        correctness:
            "Within one iteration of the original loop, executing the statements in order produces the same values as executing the source order of each dependence. If the statements are regrouped so that no edge points from a later group to an earlier group, then every producer still runs before every consumer, so the values seen are unchanged; iteration independence is preserved because each group still runs the full iteration space. Statements in a cycle must remain together because separating them would place a producer after its consumer somewhere in the cycle. The condensation of an SCC graph is a DAG, so the topological order always exists and the transformation is legal.",
        complexityRationale:
            "There are O(m^2) statement pairs to inspect, and the reachability closure takes O(m^3) with the Warshall triple loop. The dependence matrix holds m^2 booleans, which dominates the space.",
        uses: [
            "Enabling vectorization of one statement at a time",
            "Reducing register pressure in a hot loop",
            "Improving instruction-cache locality by shrinking each loop body",
            "Exposing independent loops for parallel execution",
        ],
        references: [
            "K. Kennedy and J. R. Allen, Optimizing Compilers for Modern Architectures, Chapter 6",
            "K. Cooper and L. Torczon, Engineering a Compiler, Chapter 8",
            "M. Wolfe, High Performance Compilers for Parallel Computing, Chapter 5",
        ],
        workedExample:
            "With A[i] = B[i] + 1, C[i] = A[i] * 2, B[i] = C[i] - 1, D[i] = A[i] + B[i], the first three statements form a cycle A to C to B to A, so they stay in one loop. D depends on A and B but nothing depends on D, so D moves to a second loop that runs after the first.",
    },
};

export default module;
