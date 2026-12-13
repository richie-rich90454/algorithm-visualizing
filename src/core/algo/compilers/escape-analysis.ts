/**
 * escape-analysis.ts - Escape Analysis
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An object allocated inside a method can be kept on the stack, scalarized,
 * or freed early only if no reference to it can survive the method. Escape
 * analysis answers that question on a small heap graph: nodes are allocation
 * sites, a directed edge x -> y means x holds a reference to y, and a node is
 * a direct root when it is returned, stored in a global, or handed to code the
 * compiler cannot inspect. An object escapes when it is reachable from a root,
 * and a field edge forwards escape from the container to its contents.
 *
 * The module seeds a worklist with the direct roots and propagates along the
 * field edges until no new object escapes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) for V objects and E field references
 *   Space: O(V) for the escaped set and the worklist
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One node per allocation site, placed on a circle.
 *   - Field references are directed edges from container to contents.
 *   - The object being processed is YELLOW (comparing); direct roots are
 *     PURPLE (pivot); escaped objects are RED (error).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface HeapObject {
    id: string;
    fields: string[];
    escapes: boolean;
}

const DEFAULT_OBJECTS: HeapObject[] = [
    { id: "a", fields: ["b"], escapes: false },
    { id: "b", fields: ["c"], escapes: false },
    { id: "c", fields: [], escapes: false },
    { id: "r", fields: ["a"], escapes: true },
    { id: "d", fields: ["a"], escapes: false },
    { id: "e", fields: ["r"], escapes: false },
];

function cloneDefaults(): HeapObject[] {
    return DEFAULT_OBJECTS.map((object) => ({ id: object.id, fields: [...object.fields], escapes: object.escapes }));
}

function normalize(input: unknown): HeapObject[] {
    const task = (input as { objects?: unknown } | null) ?? {};
    if (!Array.isArray(task.objects) || task.objects.length === 0) return cloneDefaults();

    const raw = task.objects as Array<{ id?: unknown; fields?: unknown; escapes?: unknown }>;
    const known = new Set<string>();
    for (const entry of raw) {
        if (typeof entry.id === "string" && entry.id.length > 0) known.add(entry.id);
    }

    const seen = new Set<string>();
    const objects: HeapObject[] = [];
    for (const entry of raw) {
        const id = typeof entry.id === "string" ? entry.id : "";
        if (id.length === 0 || seen.has(id)) continue;
        seen.add(id);
        const fields = Array.isArray(entry.fields)
            ? [...new Set(entry.fields.filter((field): field is string => typeof field === "string" && known.has(field)))]
            : [];
        objects.push({ id, fields, escapes: entry.escapes === true });
    }
    return objects.length > 0 ? objects : cloneDefaults();
}

function position(index: number, total: number): { x: number; y: number } {
    const angle = (2 * Math.PI * index) / Math.max(1, total) - Math.PI / 2;
    return { x: 220 + 130 * Math.cos(angle), y: 180 + 130 * Math.sin(angle) };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const objects = normalize(input);
    const byId = new Map(objects.map((object) => [object.id, object]));
    const escaped = new Set<string>();
    const queued = new Set<string>();
    const queue: string[] = [];
    let current: string | null = null;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = objects.map((object, index) => {
            const spot = position(index, objects.length);
            let state: EntityState = "idle";
            if (object.id === current) state = "comparing";
            else if (escaped.has(object.id)) state = "error";
            else if (object.escapes) state = "pivot";
            return {
                id: object.id,
                type: "node",
                label: object.id,
                value: object.id,
                state,
                x: spot.x,
                y: spot.y,
                width: 0,
                height: 0,
                metadata: {
                    index,
                    direct: object.escapes,
                    escaped: escaped.has(object.id),
                    fields: object.fields.join(","),
                },
            };
        });
        const edges: VisualEdge[] = objects.flatMap((object) =>
            object.fields.map((target) => ({
                id: `${object.id}->${target}`,
                sourceId: object.id,
                targetId: target,
                label: "",
                state: (escaped.has(object.id) ? "path" : "idle") as EntityState,
                directed: true,
            })),
        );
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                escaped: [...escaped].sort(),
                directRoots: objects.filter((object) => object.escapes).map((object) => object.id),
                current: current ?? "none",
                worklist: [...queue],
                ...extra,
            },
        };
    };

    const directRoots = objects.filter((object) => object.escapes).map((object) => object.id);
    yield frame(
        `Read ${objects.length} allocation site(s) and ${objects.reduce((sum, object) => sum + object.fields.length, 0)} field reference(s); ${directRoots.length} direct root(s).`,
        0,
    );

    for (const id of directRoots) {
        if (!queued.has(id)) {
            queue.push(id);
            queued.add(id);
        }
    }
    yield frame(`Seed the worklist with the direct roots: {${directRoots.join(", ") || "none"}}.`, 1);

    while (queue.length > 0) {
        current = queue.shift() as string;
        queued.delete(current);
        yield frame(`Pop ${current} from the worklist.`, 2);

        if (escaped.has(current)) {
            yield frame(`${current} was already marked; skip it.`, 3);
            continue;
        }
        escaped.add(current);
        yield frame(`Mark ${current} as escaping.`, 3);

        const object = byId.get(current);
        for (const target of object?.fields ?? []) {
            if (escaped.has(target) || queued.has(target)) {
                yield frame(`${current} references ${target}, which is already handled; do not push it.`, 4);
            } else {
                queue.push(target);
                queued.add(target);
                yield frame(`${current} references ${target}; push ${target} onto the worklist.`, 4);
            }
        }
        yield frame(`Worklist now holds ${queue.length} object(s); repeat while it is nonempty.`, 5);
    }

    current = null;
    yield frame("The worklist is empty, so no further object can become reachable from a root.", 5);
    yield frame(
        `Done: ${escaped.size} of ${objects.length} object(s) escape: {${[...escaped].sort().join(", ") || "none"}}.`,
        6,
        { escapeCount: escaped.size },
    );
}

const module: AlgorithmModule = {
    id: "escape-analysis",
    name: "Escape Analysis",
    category: "compilers",
    complexity: { time: "O(V + E)", space: "O(V)" },
    defaultInput: { objects: cloneDefaults() },
    visualType: "graph",
    run,
    pseudocode: [
        "input: heap objects with field references and direct escape flags",
        "initialize the worklist with every object that directly escapes",
        "while the worklist is not empty: pop an object o",
        "mark o as escaping (skip it if it already is)",
        "for each object t in o's fields: if t is not handled, push t",
        "repeat until the worklist is empty",
        "done: the escaping set is every object reachable from a direct root",
    ],
    education: {
        intuition:
            "An object only needs heap memory if something outside the method can still reach it. Starting from the objects that are obviously visible to the outside world, escape spreads to everything they point at, because a pointer stored inside an escaping object is itself reachable. Objects that never become reachable this way can be stack allocated or broken into scalars.",
        invariants: [
            "Every object in the escaped set is reachable from a direct root through field edges.",
            "Escape only flows from a container to the objects it references, never in reverse.",
            "An object is queued at most once at a time, so the worklist is finite.",
        ],
        correctness:
            "Let R be the set of direct roots. The algorithm computes the least set closed under the rule that if x is in the set and x has a field edge to y then y is in the set, starting from R. This is exactly the reachable set from R. By induction, every marked object has a path from a root (the seed has the empty path and each push extends a path by one edge), and every reachable object is eventually marked because its predecessor on a path is processed and pushes it. Hence the final set is the reachable set, which is the definition of escaping.",
        complexityRationale:
            "Each object leaves the worklist at most once per marking, and each of its field edges is inspected once when it is popped, so the total work is proportional to the vertices plus the edges. The escaped set and the worklist hold at most one entry per object, giving O(V) space.",
        uses: [
            "Deciding whether an allocation can live on the stack",
            "Scalar replacement of small objects in just-in-time compilers",
            "Eliminating locks on objects that never escape a thread",
            "Closure conversion and boxing elimination",
        ],
        references: [
            "J.-D. Choi, M. Gupta, M. Serrano, V. Sreedhar, S. Midkiff, Escape Analysis for Java, OOPSLA 1999",
            "B. Blanchet, Escape Analysis for Object-Oriented Languages, OOPSLA 1999",
            "S. Muchnick, Advanced Compiler Design and Implementation, Chapter 12",
        ],
        workedExample:
            "In the default heap, r is a direct root and points to a, a points to b, and b points to c, so all four escape. d and e also point into that group, but a pointer to an escaping object does not make the holder escape: d and e stay on the stack unless something else exposes them. The final count is four of six objects.",
    },
};

export default module;
