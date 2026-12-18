/**
 * json-patch-application.ts - Apply an RFC 6902 JSON Patch.
 *
 * A JSON Patch is an ordered list of operations. Each operation names a
 * target with a JSON Pointer (RFC 6901) and, depending on the operation, a
 * value or a source pointer:
 *
 *   add      insert a value (arrays accept "-" to append)
 *   remove   delete the value at the path
 *   replace  overwrite an existing value
 *   move     remove from "from" and add at "path"
 *   copy     add a duplicate of the value at "from"
 *   test     fail unless the value at "path" equals "value"
 *
 * Operations see the document as left by the previous ones, so the patch is
 * applied sequentially to a working copy.
 *
 *   Time:  O(p * (n + m)) for p operations over a document of size n
 *   Space: O(n) for the working copy
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

interface PatchOperation {
    op: string;
    path?: string;
    from?: string;
    value?: Json;
}

class PatchError extends Error {
    line: number;

    constructor(message: string, line: number) {
        super(message);
        this.line = line;
    }
}

function clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
}

function isObject(value: Json): value is { [key: string]: Json } {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Decode a JSON Pointer into its reference tokens. */
function pointerTokens(pointer: string): string[] {
    if (pointer === "") return [];
    if (!pointer.startsWith("/"))
        throw new PatchError(`pointer "${pointer}" must start with a slash`, 2);
    return pointer
        .slice(1)
        .split("/")
        .map((token) => token.replace(/~1/g, "/").replace(/~0/g, "~"));
}

function getAt(document: Json, tokens: string[]): Json {
    let current: Json = document;
    for (const token of tokens) {
        if (Array.isArray(current)) {
            if (!/^\d+$/.test(token)) throw new PatchError(`"${token}" is not an array index`, 3);
            const index = Number(token);
            if (index >= current.length)
                throw new PatchError(`array index ${index} is out of range`, 3);
            current = current[index] as Json;
        } else if (isObject(current)) {
            if (!Object.prototype.hasOwnProperty.call(current, token)) {
                throw new PatchError(`object has no member "${token}"`, 3);
            }
            current = current[token] as Json;
        } else {
            throw new PatchError(`cannot descend into a scalar with "${token}"`, 3);
        }
    }
    return current;
}

/** Return the container that holds the last token, plus that token. */
function parentOf(document: Json, tokens: string[]): { parent: Json; key: string } {
    if (tokens.length === 0) throw new PatchError("the document root has no parent", 3);
    const parent = getAt(document, tokens.slice(0, -1));
    return { parent, key: tokens[tokens.length - 1] as string };
}

function addAt(document: Json, tokens: string[], value: Json): Json {
    if (tokens.length === 0) return clone(value);
    const { parent, key } = parentOf(document, tokens);
    if (Array.isArray(parent)) {
        if (key === "-") {
            parent.push(clone(value));
        } else {
            if (!/^\d+$/.test(key)) throw new PatchError(`"${key}" is not an array index`, 4);
            const index = Number(key);
            if (index > parent.length)
                throw new PatchError(`array index ${index} is out of range`, 4);
            parent.splice(index, 0, clone(value));
        }
    } else if (isObject(parent)) {
        parent[key] = clone(value);
    } else {
        throw new PatchError("the target parent is a scalar", 4);
    }
    return document;
}

function removeAt(document: Json, tokens: string[]): Json {
    const { parent, key } = parentOf(document, tokens);
    if (Array.isArray(parent)) {
        if (!/^\d+$/.test(key)) throw new PatchError(`"${key}" is not an array index`, 4);
        const index = Number(key);
        if (index >= parent.length) throw new PatchError(`array index ${index} is out of range`, 4);
        parent.splice(index, 1);
    } else if (isObject(parent)) {
        if (!Object.prototype.hasOwnProperty.call(parent, key)) {
            throw new PatchError(`object has no member "${key}"`, 4);
        }
        delete parent[key];
    } else {
        throw new PatchError("the target parent is a scalar", 4);
    }
    return document;
}

function replaceAt(document: Json, tokens: string[], value: Json): Json {
    if (tokens.length === 0) return clone(value);
    const { parent, key } = parentOf(document, tokens);
    if (Array.isArray(parent)) {
        if (!/^\d+$/.test(key)) throw new PatchError(`"${key}" is not an array index`, 5);
        const index = Number(key);
        if (index >= parent.length) throw new PatchError(`array index ${index} is out of range`, 5);
        parent[index] = clone(value);
    } else if (isObject(parent)) {
        if (!Object.prototype.hasOwnProperty.call(parent, key)) {
            throw new PatchError(`object has no member "${key}"`, 5);
        }
        parent[key] = clone(value);
    } else {
        throw new PatchError("the target parent is a scalar", 5);
    }
    return document;
}

function deepEqual(a: Json, b: Json): boolean {
    if (a === b) return true;
    if (Array.isArray(a) && Array.isArray(b)) {
        return a.length === b.length && a.every((item, index) => deepEqual(item, b[index] as Json));
    }
    if (isObject(a) && isObject(b)) {
        const keysA = Object.keys(a);
        const keysB = Object.keys(b);
        return (
            keysA.length === keysB.length &&
            keysA.every(
                (key) =>
                    Object.prototype.hasOwnProperty.call(b, key) &&
                    deepEqual(a[key] as Json, b[key] as Json),
            )
        );
    }
    return false;
}

function prefixOf(prefix: string[], path: string[]): boolean {
    return prefix.length < path.length && prefix.every((token, index) => token === path[index]);
}

function flatten(value: Json, path: string, out: Array<{ path: string; value: Json }>): void {
    if (Array.isArray(value)) {
        if (value.length === 0) out.push({ path, value });
        value.forEach((item, index) => flatten(item, `${path}/${index}`, out));
    } else if (isObject(value)) {
        const keys = Object.keys(value);
        if (keys.length === 0) out.push({ path, value });
        keys.forEach((key) => {
            const escaped = key.replace(/~/g, "~0").replace(/\//g, "~1");
            flatten(value[key] as Json, `${path}/${escaped}`, out);
        });
    } else {
        out.push({ path, value });
    }
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { document?: Json; patch?: PatchOperation[] } | null) ?? {};
    const original: Json =
        task.document === undefined
            ? {
                  user: { name: "Ada", roles: ["admin", "editor"], active: true },
                  version: 1,
              }
            : task.document;
    const patch: PatchOperation[] = Array.isArray(task.patch)
        ? task.patch
        : [
              { op: "replace", path: "/user/name", value: "Grace" },
              { op: "add", path: "/user/roles/-", value: "owner" },
              { op: "remove", path: "/user/roles/0" },
              { op: "copy", from: "/user/name", path: "/user/displayName" },
              { op: "move", from: "/version", path: "/user/version" },
              { op: "test", path: "/user/active", value: true },
          ];

    let document: Json = clone(original);
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        touched: Set<string>,
        changed: Set<string> = new Set(),
        failed = false,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const leaves: Array<{ path: string; value: Json }> = [];
        flatten(document, "", leaves);
        const entities: VisualEntity[] = leaves.map((leaf, index) => {
            let state: EntityState = "idle";
            if (failed && touched.has(leaf.path)) state = "error";
            else if (changed.has(leaf.path)) state = "swapped";
            else if (touched.has(leaf.path)) state = "comparing";
            return {
                id: `cell-${leaf.path || "root"}`,
                type: "cell" as const,
                label: `${leaf.path || "/"} = ${JSON.stringify(leaf.value)}`,
                value: JSON.stringify(leaf.value),
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: index, col: 0, path: leaf.path },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { document: JSON.stringify(document), ...meta },
        };
    };

    yield frame(
        `Start from a copy of the document; ${patch.length} operation(s) to apply.`,
        0,
        new Set(),
    );

    try {
        for (let operationIndex = 0; operationIndex < patch.length; operationIndex += 1) {
            const operation = patch[operationIndex] as PatchOperation;
            const op = operation.op;
            const path = operation.path ?? "";
            yield frame(
                `Operation ${operationIndex + 1}: ${op} at "${path}".`,
                1,
                new Set(),
                new Set(),
                false,
                {
                    operation: op,
                    operationIndex,
                },
            );

            const tokens = pointerTokens(path);
            yield frame(
                `Path "${path}" decodes to [${tokens.map((token) => `"${token}"`).join(", ")}].`,
                2,
                new Set([path]),
                new Set(),
                false,
                {
                    tokens: tokens.join(","),
                },
            );

            let prefix = "";
            for (const token of tokens) {
                prefix = `${prefix}/${token}`;
                yield frame(`Walk to "${prefix}".`, 3, new Set([prefix]), new Set(), false, {
                    token,
                });
            }

            const before = JSON.stringify(document);
            if (op === "add") {
                document = addAt(document, tokens, operation.value ?? null);
                yield frame(`Added the value at "${path}".`, 4, new Set([path]), new Set([path]));
            } else if (op === "remove") {
                document = removeAt(document, tokens);
                yield frame(`Removed the value at "${path}".`, 4, new Set([path]), new Set([path]));
            } else if (op === "replace") {
                document = replaceAt(document, tokens, operation.value ?? null);
                yield frame(
                    `Replaced the value at "${path}".`,
                    5,
                    new Set([path]),
                    new Set([path]),
                );
            } else if (op === "move") {
                const fromTokens = pointerTokens(operation.from ?? "");
                if (prefixOf(fromTokens, tokens)) {
                    throw new PatchError("cannot move a value into one of its own children", 5);
                }
                const moved = clone(getAt(document, fromTokens));
                document = removeAt(document, fromTokens);
                document = addAt(document, tokens, moved);
                yield frame(
                    `Moved "${operation.from}" to "${path}".`,
                    5,
                    new Set([path]),
                    new Set([path]),
                );
            } else if (op === "copy") {
                const fromTokens = pointerTokens(operation.from ?? "");
                const copied = clone(getAt(document, fromTokens));
                document = addAt(document, tokens, copied);
                yield frame(
                    `Copied "${operation.from}" to "${path}".`,
                    6,
                    new Set([path]),
                    new Set([path]),
                );
            } else if (op === "test") {
                const actual = getAt(document, tokens);
                if (!deepEqual(actual, operation.value ?? null)) {
                    const message = `Test failed at "${path}": expected ${JSON.stringify(operation.value ?? null)}, found ${JSON.stringify(actual)}.`;
                    yield frame(message, 6, new Set([path]), new Set(), true, {
                        ok: false,
                        failedOperation: operationIndex,
                    });
                    return;
                }
                yield frame(`Test passed at "${path}".`, 6, new Set([path]), new Set(), false, {
                    ok: true,
                });
            } else {
                throw new PatchError(`unknown operation "${op}"`, 1);
            }
            if (before === JSON.stringify(document)) {
                yield frame(`The document is unchanged by this operation.`, 3, new Set([path]));
            }
        }
        yield frame(`Done: the patch applied cleanly.`, 7, new Set(), new Set(), false, {
            ok: true,
        });
    } catch (error) {
        const patchError = error instanceof PatchError ? error : new PatchError(String(error), 7);
        yield frame(
            `Stopped: ${patchError.message}.`,
            patchError.line,
            new Set(),
            new Set(),
            true,
            {
                ok: false,
            },
        );
    }
}

const module: AlgorithmModule = {
    id: "json-patch-application",
    name: "JSON Patch Application",
    category: "string",
    complexity: { time: "O(p * (n + m))", space: "O(n)" },
    defaultInput: {
        document: {
            user: { name: "Ada", roles: ["admin", "editor"], active: true },
            version: 1,
        },
        patch: [
            { op: "replace", path: "/user/name", value: "Grace" },
            { op: "add", path: "/user/roles/-", value: "owner" },
            { op: "remove", path: "/user/roles/0" },
            { op: "copy", from: "/user/name", path: "/user/displayName" },
            { op: "move", from: "/version", path: "/user/version" },
            { op: "test", path: "/user/active", value: true },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start from a deep copy of the document",
        "for each operation in the patch, in order",
        "split its path into unescaped reference tokens",
        "walk the tokens to the parent container and the target",
        "add inserts a value and remove deletes one",
        "replace swaps a value and move relocates one",
        "copy duplicates a value and test checks one",
        "done: return the patched document, or the first failing operation",
    ],
    education: {
        intuition:
            "A JSON Patch is a script of small edits rather than a diff of the whole file. Each edit addresses a location with a JSON Pointer, a slash-separated path whose only escaping rule is that ~1 stands for a slash and ~0 for a tilde. Applying the operations in order, each to the result of the last, turns the original document into the patched one. Because every operation is explicit, a patch can also be replayed, audited, or reversed.",
        invariants: [
            "After operation i the working document equals the original with the first i operations applied.",
            "A pointer token never changes meaning once decoded, because ~1 is decoded before ~0.",
            "add on an array inserts without overwriting; replace requires an existing target.",
            "test never modifies the document and stops the patch when it fails.",
        ],
        correctness:
            "Each operation is a local edit whose precondition is checked before it runs: the parent container exists, array indexes are in range, and object members are present for remove, replace, and test. Induction on the operation index gives the main invariant. The move operation is remove followed by add on a clone of the moved value, which is exactly the specified semantics, and the guard against moving a value into its own child prevents the ill-defined case where the source would be deleted after being read.",
        complexityRationale:
            "Resolving a pointer costs at most the depth of the document, and each edit touches one container, so one operation is O(n + m) in the worst case when the document must be cloned or compared. With p operations the total is O(p * (n + m)), and the working copy plus the emitted frames use O(n) space.",
        uses: [
            "HTTP PATCH endpoints that update JSON resources",
            "Configuration and state synchronization between services",
            "Auditable edit logs that can be replayed or reversed",
            "Optimistic concurrency with test operations as guards",
        ],
        references: [
            "Bryan and Nottingham, JSON Patch, RFC 6902, IETF (2013)",
            "Bryan, Klyne, and Nottingham, JSON Pointer, RFC 6901, IETF (2013)",
        ],
        workedExample:
            'On {user:{name:"Ada",roles:["admin","editor"]},version:1}, replace /user/name with Grace, append owner, remove roles[0], copy the name to displayName, and move version under user. The result is {user:{name:"Grace",roles:["editor","owner"],displayName:"Grace",version:1}}.',
    },
};

export default module;
