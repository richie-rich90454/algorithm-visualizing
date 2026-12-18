/**
 * st-numbering.ts – st-Numbering by Ear Insertion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An st-numbering of a 2-connected graph labels the vertices 1..n so that
 * s = 1, t = n, and every other vertex has a neighbor with a smaller label and
 * a neighbor with a larger label. This module starts from an s-t path and
 * repeatedly inserts an "ear" – a path whose ends are already numbered and
 * whose interior is new – between its two endpoints.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V * (V + E)) – one BFS per inserted ear
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Numbered vertices are green; the current ear is yellow/cyan.
 *   - The final frame lists the numbering.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame, VisualEntity } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface GraphTask {
    adjacency?: Record<string, string[]>;
    s?: string;
    t?: string;
}

const DEFAULT_ADJACENCY: Record<string, string[]> = {
    A: ["B", "E"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "A"],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GraphTask | null) ?? {};
    const raw = task.adjacency ?? DEFAULT_ADJACENCY;
    const vertices = [...new Set([...Object.keys(raw), ...Object.values(raw).flat()])].sort();
    const adjacency = new Map<string, string[]>(vertices.map((v) => [v, []]));
    const seen = new Set<string>();
    const visualEdges: VisualEdge[] = [];
    for (const [a, list] of Object.entries(raw)) {
        for (const b of list) {
            if (!adjacency.has(a) || !adjacency.has(b) || a === b) continue;
            if (!adjacency.get(a)?.includes(b)) adjacency.get(a)?.push(b);
            if (!adjacency.get(b)?.includes(a)) adjacency.get(b)?.push(a);
            const key = a < b ? `${a}-${b}` : `${b}-${a}`;
            if (seen.has(key)) continue;
            seen.add(key);
            visualEdges.push({
                id: `edge-${key}`,
                sourceId: `node-${a}`,
                targetId: `node-${b}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    }
    for (const v of vertices) adjacency.get(v)?.sort();

    const nodes: VisualEntity[] = makeGraphNodes(vertices.length > 0 ? vertices : ["A"]);
    let step = 0;
    let order: string[] = [];
    let complete = false;
    let s = vertices[0] ?? "A";
    let t = vertices[1] ?? s;

    const snap = (
        description: string,
        line: number,
        states: Record<string, EntityState>,
        ear: string[] = [],
    ): VisualFrame => {
        const earSet = new Set(ear);
        return {
            stepNumber: step,
            entities: nodes.map((n) => {
                const id = String(n.value);
                return { ...n, state: states[id] ?? (earSet.has(id) ? "active" : "idle") };
            }),
            edges: visualEdges.map((e) => ({
                ...e,
                state:
                    earSet.has(e.sourceId.replace("node-", "")) &&
                    earSet.has(e.targetId.replace("node-", ""))
                        ? "comparing"
                        : order.includes(e.sourceId.replace("node-", "")) &&
                            order.includes(e.targetId.replace("node-", ""))
                          ? "visited"
                          : "idle",
            })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                order: [...order],
                position: Object.fromEntries(order.map((v, i) => [v, i + 1])),
                s,
                t,
                complete,
            },
        };
    };

    if (vertices.length === 0) {
        complete = true;
        yield snap("Empty graph – the st-numbering is empty.", 0, {});
        return;
    }

    if (task.s && vertices.includes(task.s)) s = task.s;
    if (task.t && vertices.includes(task.t) && task.t !== s) t = task.t;
    else if (t === s) t = vertices.find((v) => v !== s) ?? s;

    // Initial s-t path by BFS.
    const parent = new Map<string, string | null>([[s, null]]);
    const queue = [s];
    while (queue.length > 0) {
        const u = queue.shift() as string;
        if (u === t) break;
        for (const v of adjacency.get(u) ?? []) {
            if (!parent.has(v)) {
                parent.set(v, u);
                queue.push(v);
            }
        }
    }
    if (!parent.has(t)) {
        order = [s];
        yield snap(`No ${s}-${t} path exists – the graph is not connected.`, 0, { [s]: "error" });
        return;
    }
    const path: string[] = [];
    let cursor: string | null = t;
    while (cursor !== null) {
        path.push(cursor);
        cursor = parent.get(cursor) ?? null;
    }
    path.reverse();
    order = [...path];
    const inOrder = new Set(order);

    const baseStates = (): Record<string, EntityState> =>
        Object.fromEntries(order.map((v) => [v, "visited" as EntityState]));

    yield snap(
        `Initial ${s}-${t} path: ${path.join(" → ")} (${s} first, ${t} last).`,
        0,
        baseStates(),
        path,
    );
    step += 1;

    let guard = 0;
    while (inOrder.size < vertices.length && guard <= vertices.length) {
        guard += 1;
        yield snap(
            `Still ${vertices.length - inOrder.size} unnumbered – look for an ear into the current order.`,
            1,
            baseStates(),
        );
        step += 1;

        // Find a component of unnumbered vertices with at least two attachments.
        const visited = new Set<string>();
        let component: string[] = [];
        let attachments: string[] = [];
        for (const start of vertices) {
            if (inOrder.has(start) || visited.has(start)) continue;
            const comp: string[] = [];
            const attach = new Set<string>();
            const q = [start];
            visited.add(start);
            while (q.length > 0) {
                const u = q.shift() as string;
                comp.push(u);
                for (const v of adjacency.get(u) ?? []) {
                    if (inOrder.has(v)) attach.add(v);
                    else if (!visited.has(v)) {
                        visited.add(v);
                        q.push(v);
                    }
                }
            }
            if (attach.size >= 2) {
                component = comp;
                attachments = [...attach].sort();
                break;
            }
        }

        if (component.length === 0 || attachments.length < 2) {
            break;
        }

        const a = attachments[0] as string;
        const b = attachments[1] as string;
        yield snap(
            `Component {${component.sort().join(", ")}} attaches to {${attachments.join(", ")}} – grow an ear from ${a}.`,
            2,
            baseStates(),
            component,
        );
        step += 1;

        // BFS from the unnumbered neighbors of a inside the component to b.
        const earParent = new Map<string, string | null>();
        const earQueue: string[] = [];
        for (const x of adjacency.get(a) ?? []) {
            if (!inOrder.has(x) && !earParent.has(x)) {
                earParent.set(x, a);
                earQueue.push(x);
            }
        }
        let reached = false;
        while (earQueue.length > 0 && !reached) {
            const u = earQueue.shift() as string;
            for (const v of adjacency.get(u) ?? []) {
                if (v === b) {
                    earParent.set(b, u);
                    reached = true;
                    break;
                }
                if (inOrder.has(v) || earParent.has(v)) continue;
                earParent.set(v, u);
                earQueue.push(v);
            }
        }
        if (!reached) {
            break;
        }

        const earPath: string[] = [];
        let node: string | null = b;
        while (node !== null) {
            earPath.push(node);
            node = earParent.get(node) ?? null;
        }
        earPath.reverse();
        yield snap(`Ear found: ${earPath.join(" → ")}.`, 3, baseStates(), earPath);
        step += 1;

        const earlier = earPath[0] as string;
        const later = earPath[earPath.length - 1] as string;
        const normalized =
            order.indexOf(earlier) < order.indexOf(later) ? earPath : [...earPath].reverse();
        const internal = normalized.slice(1, -1);
        const insertAt = order.indexOf(normalized[0] as string) + 1;
        order.splice(insertAt, 0, ...internal);
        for (const v of internal) inOrder.add(v);

        yield snap(
            `Insert {${internal.join(", ")}} between ${normalized[0]} and ${normalized[normalized.length - 1]}: ${order.join(" → ")}.`,
            4,
            baseStates(),
            internal,
        );
        step += 1;
    }

    complete = inOrder.size === vertices.length;
    const finalStates = Object.fromEntries(order.map((v) => [v, "sorted" as EntityState]));
    yield snap(
        complete
            ? `st-numbering complete: ${order.map((v, i) => `${v}=${i + 1}`).join(", ")}.`
            : `Stopped early: the graph may not be 2-connected. Numbered ${order.join(" → ")}.`,
        5,
        finalStates,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A 2-connected graph can be peeled into ears: start with one s-t path and keep adding paths that touch the current set only at their two ends. Inserting each ear between its endpoints preserves the property that every vertex sits between a neighbor and another neighbor.",
        invariants: [
            "s is first and t is last in the order.",
            "Every numbered vertex except s and t has a neighbor before and a neighbor after it.",
            "Each ear has both endpoints already numbered and all interior vertices new.",
        ],
        correctness:
            "The initial s-t path satisfies the st-property along the path. When an ear from p to q is inserted after the earlier endpoint, each new vertex gains an earlier neighbor along the ear and a later one, while old vertices keep their relative order and their earlier/later witnesses. 2-connectivity guarantees that as long as vertices remain, some unnumbered component has at least two attachments, so the process only stops when everything is numbered.",
        complexityRationale:
            "Each ear insertion runs one breadth-first search over the unnumbered region, and at most V inserts happen, so the total is O(V(V+E)). The order array and adjacency use O(V+E) space.",
        uses: [
            "Building bipolar orientations and visibility representations",
            "Planar graph drawing and st-graph layouts",
            "Testing 2-connectivity constructively",
        ],
        references: [
            "Even and Tarjan, Computing an st-numbering, Theoretical Computer Science, 1976",
            "Cormen, Leiserson, Rivest and Stein, Introduction to Algorithms, DFS chapter",
        ],
        workedExample:
            "On the 5-cycle A-B-C-D-E-A with s = A and t = C, the initial path is A-B-C. The remaining component {D, E} attaches at C and A, giving the ear C-D-E-A. Inserting it after A yields A, E, D, B, C, where every middle vertex has a smaller and a larger neighbor.",
    },

    id: "st-numbering",
    name: "st-Numbering",
    category: "graph",
    complexity: { time: "O(V * (V + E))", space: "O(V + E)" },
    defaultInput: { adjacency: DEFAULT_ADJACENCY, s: "A", t: "C" },
    visualType: "graph",
    run,
    pseudocode: [
        "find an s-t path and order its vertices from s to t",
        "while some vertex is unnumbered",
        "find a component of unnumbered vertices attached to the current order at two or more vertices",
        "route an ear through that component between two attachment vertices",
        "insert the ear's interior between its endpoints in the order",
        "return the final st-numbering",
    ],
};

export default module;
