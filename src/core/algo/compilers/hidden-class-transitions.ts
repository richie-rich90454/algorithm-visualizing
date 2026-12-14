/**
 * hidden-class-transitions.ts - Hidden Class Transitions
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A dynamic object is often represented by a shape (also called a hidden
 * class or map) that lists its properties in a fixed order. Adding a property
 * does not edit the object in place: the runtime follows a transition from the
 * current shape to a new shape, creating that shape on first use. Objects that
 * add the same properties in the same order therefore share one shape, while a
 * different order produces a different chain. Shared shapes let property
 * access compile to a fixed slot index plus a shape check instead of a
 * dictionary lookup.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(P) for P property insertions, O(1) expected per transition
 *   Space: O(P) for the shape tree and the transition table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each node is a shape labeled with the property that created it.
 *   - Each directed edge is a transition, labeled with the property added.
 *   - The shape being followed is YELLOW; shapes that own objects are GREEN.
 *   - meta carries the object-to-shape map and the number of shapes.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic: transitions depend only on the shapes created so far.
 *   - Terminates: every property is visited once.
 *   - Two objects share a shape exactly when their property prefixes are equal.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface ShapeNode {
    id: string;
    path: string;
    parent: string | null;
    prop: string;
    objects: number[];
}

interface HiddenClassInput {
    objects?: unknown;
}

const DEFAULT_OBJECTS = [
    ["x", "y"],
    ["x", "z"],
    ["y", "x"],
    ["x", "y"],
];

function normalize(input: unknown): string[][] {
    const task = (input as HiddenClassInput | null) ?? {};
    const raw = Array.isArray(task.objects) ? task.objects : [];
    const objects: string[][] = [];
    for (const entry of raw.slice(0, 6)) {
        if (!Array.isArray(entry)) continue;
        const props = entry
            .filter((prop): prop is string => typeof prop === "string" && prop.length > 0)
            .slice(0, 6);
        objects.push(props);
    }
    return objects.length > 0 ? objects : DEFAULT_OBJECTS;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const objects = normalize(input);
    const shapes: ShapeNode[] = [{ id: "S0", path: "", parent: null, prop: "", objects: [] }];
    const byId = new Map<string, ShapeNode>([["S0", shapes[0] as ShapeNode]]);
    const transitions = new Map<string, Map<string, string>>();
    const objectShapes: string[] = objects.map(() => "S0");
    let current = "S0";
    let step = 0;

    const follow = (from: string, prop: string): string => {
        let table = transitions.get(from);
        const existing = table?.get(prop);
        if (existing !== undefined) return existing;
        const id = `S${shapes.length}`;
        const parent = byId.get(from) as ShapeNode;
        const node: ShapeNode = {
            id,
            path: parent.path === "" ? prop : `${parent.path}.${prop}`,
            parent: from,
            prop,
            objects: [],
        };
        shapes.push(node);
        byId.set(id, node);
        if (!table) {
            table = new Map();
            transitions.set(from, table);
        }
        table.set(prop, id);
        return id;
    };

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = shapes.map((shape, index) => {
            let state: EntityState = "idle";
            if (shape.id === current) state = "comparing";
            else if (shape.objects.length > 0) state = "sorted";
            else if (shape.parent !== null) state = "visited";
            return {
                id: shape.id,
                type: "node",
                label: shape.parent === null ? "root" : shape.prop,
                value: shape.path,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    index,
                    path: shape.path,
                    objects: shape.objects.join(","),
                    depth: shape.path === "" ? 0 : shape.path.split(".").length,
                },
            };
        });
        const edges: VisualEdge[] = [];
        for (const [from, table] of transitions) {
            for (const [prop, to] of table) {
                edges.push({
                    id: `edge-${from}-${to}`,
                    sourceId: from,
                    targetId: to,
                    label: prop,
                    state: to === current ? "path" : "idle",
                    directed: true,
                });
            }
        }
        const shapePaths: Record<string, MetaValue> = {};
        for (const shape of shapes) shapePaths[shape.id] = shape.path;
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                current,
                shapeCount: shapes.length,
                objectShapes: [...objectShapes],
                shapePaths,
                ...extra,
            },
        };
    };

    yield frame(0, "Start with the root shape S0, which has no properties.");

    for (let index = 0; index < objects.length; index += 1) {
        const props = objects[index] as string[];
        current = "S0";
        yield frame(1, `Object ${index} starts at the root shape.`, { object: index });
        for (let p = 0; p < props.length; p += 1) {
            const prop = props[p] as string;
            yield frame(2, `Object ${index} adds property '${prop}' at shape ${current}.`, {
                object: index,
                prop,
            });
            const before = current;
            const existed = transitions.get(before)?.has(prop) === true;
            const target = follow(before, prop);
            current = target;
            yield frame(
                existed ? 3 : 4,
                existed
                    ? `A transition on '${prop}' already exists, so follow it to ${target}.`
                    : `Create shape ${target} and record the transition '${prop}' from ${before}.`,
                { object: index, prop, shape: target },
            );
        }
        objectShapes[index] = current;
        (byId.get(current) as ShapeNode).objects.push(index);
        yield frame(
            5,
            `Object ${index} finishes at shape ${current} (${(byId.get(current) as ShapeNode).path || "root"}).`,
            {
                object: index,
                shape: current,
            },
        );
    }

    const groups = new Map<string, number[]>();
    objectShapes.forEach((shape, index) => {
        const list = groups.get(shape) ?? [];
        list.push(index);
        groups.set(shape, list);
    });
    const shared = [...groups.entries()]
        .filter(([, list]) => list.length > 1)
        .map(([shape, list]) => `${shape}: objects ${list.join(", ")}`)
        .join("; ");
    yield frame(
        6,
        shared.length > 0
            ? `Objects with the same property order share a shape (${shared}).`
            : "No two objects share a shape because their property orders differ.",
    );
    yield frame(7, `Done: ${shapes.length} shape(s) for ${objects.length} object(s).`);
}

const module: AlgorithmModule = {
    id: "hidden-class-transitions",
    name: "Hidden Class Transitions",
    category: "compilers",
    complexity: { time: "O(P)", space: "O(P)" },
    defaultInput: { objects: DEFAULT_OBJECTS },
    visualType: "graph",
    run,
    pseudocode: [
        "start with the root shape, which has no properties",
        "for each object, begin at the root shape",
        "for each property added to that object",
        "if the current shape already has a transition for the property, follow it",
        "otherwise create a new shape and record the transition",
        "after the last property, attach the object to its final shape",
        "objects that added the same properties in the same order share one shape",
        "done: report the shape tree and the object-to-shape map",
    ],
    education: {
        intuition:
            "Objects with the same set of properties are extremely common, and they almost always receive those properties in the same order. A hidden class captures that order as a chain of shapes: the object points at its shape, the shape lists the property names and their slot indices, and adding a property moves the object along a transition edge. Property access then becomes a shape check plus a fixed offset, which is far faster than hashing a name on every access.",
        invariants: [
            "Every object points at exactly one shape, and a shape's path is the sequence of properties that created it.",
            "A shape's parent plus its property equals its path, so the path identifies the shape uniquely.",
            "A transition table maps (shape, property) to at most one child shape.",
            "Objects share a shape exactly when their property prefixes are equal.",
        ],
        correctness:
            "The transition table is consulted before a shape is created, so the same (parent, property) pair always returns the same child, which makes shapes canonical by construction. Following a property sequence from the root therefore lands on the unique shape for that sequence, and two objects with equal sequences land on the same shape. Since a shape records the property order, a slot index derived from it is valid for every object that points at it.",
        complexityRationale:
            "Each property insertion performs one hash lookup in the transition table and, on a miss, creates one shape, so the total work is linear in the number of insertions. The shape tree stores one node per distinct property prefix and one edge per transition, which is also linear.",
        uses: [
            "JavaScript engines such as V8, SpiderMonkey, and JavaScriptCore",
            "Self and Smalltalk object models that introduced maps",
            "Inline caches, which key on the receiver shape",
            "Teaching the object layout behind dynamic dispatch",
        ],
        references: [
            "C. Chambers, D. Ungar, and E. Lee, An Efficient Implementation of SELF, a Dynamically-Typed Object-Oriented Language Based on Prototypes, OOPSLA 1989",
            "U. Hölzle, C. Chambers, and D. Ungar, Optimizing Dynamically-Typed Object-Oriented Languages With Polymorphic Inline Caches, ECOOP 1991",
            "V8 Team, Maps (Hidden Classes) in V8, V8 documentation",
        ],
        workedExample:
            "Adding x then y creates root -> S1(x) -> S2(x.y). Adding x then z reuses S1 and creates S3(x.z). Adding y then x starts a different branch, root -> S4(y) -> S5(y.x). A second object that adds x then y lands on S2, so the two objects share both a shape and a slot layout.",
    },
};

export default module;
