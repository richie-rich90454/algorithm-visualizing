/**
 * json-schema-validation.ts - Validate a JSON instance against a JSON Schema
 * subset (type, enum, numeric and string bounds, arrays, objects, anyOf).
 *
 * The validator walks the schema next to the instance. Each keyword is checked
 * against the value at the current path, and failing checks are collected so
 * the final report lists every problem instead of stopping at the first one.
 *
 *   Time:  O(size of instance and schema)
 *   Space: O(depth) for the recursion
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

interface Schema {
    [keyword: string]: unknown;
}

function cell(
    row: number,
    col: number,
    label: string,
    value: string | number,
    state: EntityState = "idle",
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function summary(value: unknown): string {
    try {
        const text = JSON.stringify(value);
        return text === undefined ? String(value) : text.slice(0, 24);
    } catch {
        return String(value);
    }
}

function isPlainObject(value: unknown): value is { [key: string]: unknown } {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sameValue(a: unknown, b: unknown): boolean {
    if (a === b) return true;
    if (Array.isArray(a) && Array.isArray(b)) {
        return a.length === b.length && a.every((value, index) => sameValue(value, b[index]));
    }
    if (isPlainObject(a) && isPlainObject(b)) {
        const keysA = Object.keys(a);
        const keysB = Object.keys(b);
        return (
            keysA.length === keysB.length &&
            keysA.every((key) => key in b && sameValue(a[key], b[key]))
        );
    }
    return false;
}

function matchesType(value: unknown, type: string): boolean {
    switch (type) {
        case "null":
            return value === null;
        case "boolean":
            return typeof value === "boolean";
        case "string":
            return typeof value === "string";
        case "number":
            return typeof value === "number" && Number.isFinite(value);
        case "integer":
            return typeof value === "number" && Number.isInteger(value);
        case "array":
            return Array.isArray(value);
        case "object":
            return isPlainObject(value);
        default:
            return true;
    }
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { schema?: unknown; instance?: unknown } | null) ?? {};
    const defaultSchema: Schema = {
        type: "object",
        required: ["name", "scores"],
        properties: {
            name: { type: "string", minLength: 2, pattern: "^[A-Z]" },
            age: { type: "integer", minimum: 0, maximum: 150 },
            scores: { type: "array", items: { type: "number", minimum: 0 }, minItems: 1 },
            role: { enum: ["admin", "user"] },
            id: { anyOf: [{ type: "string" }, { type: "number" }] },
            nickname: { type: "string", minLength: 5 },
        },
        additionalProperties: false,
    };
    const defaultInstance: Json = {
        name: "Ada",
        age: 36,
        scores: [95, 72],
        role: "user",
        id: 7,
        nickname: "Al",
    };
    const schema = isPlainObject(task.schema) ? (task.schema as Schema) : defaultSchema;
    const instance = task.instance === undefined ? defaultInstance : (task.instance as Json);

    let step = 0;
    let checks = 0;
    const errors: string[] = [];

    const frame = (
        description: string,
        codeLineNumber: number,
        path: string,
        value: unknown,
        keyword: string,
        passed: boolean,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: [
            cell(0, 0, path, path, "highlight"),
            cell(0, 1, summary(value), summary(value), "idle"),
            cell(1, 0, keyword || "-", keyword, passed ? "sorted" : "error"),
            cell(1, 1, passed ? "ok" : "fail", passed ? 1 : 0, passed ? "sorted" : "error"),
            cell(2, 0, `errors=${errors.length}`, errors.length, "comparing"),
        ],
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { path, keyword, passed, checks, errors: errors.slice(), ...meta },
    });

    function* check(
        value: unknown,
        rule: unknown,
        path: string,
        depth: number,
    ): Generator<VisualFrame, boolean, unknown> {
        if (!isPlainObject(rule) || depth > 40) return true;
        const own = rule as Schema;
        let ok = true;

        if (own.type !== undefined) {
            const allowed = (Array.isArray(own.type) ? own.type : [own.type]).map(String);
            const passed = allowed.some((type) => matchesType(value, type));
            checks += 1;
            yield frame(
                `Type at ${path}: ${summary(value)} must be ${allowed.join(" or ")}.`,
                2,
                path,
                value,
                "type",
                passed,
            );
            step += 1;
            if (!passed) {
                ok = false;
                errors.push(`${path}: expected ${allowed.join(" or ")}`);
                yield frame(`Record the type failure at ${path}.`, 3, path, value, "type", false);
                step += 1;
            }
        }

        if (Array.isArray(own.enum)) {
            const passed = own.enum.some((candidate) => sameValue(candidate, value));
            checks += 1;
            yield frame(
                `Enum at ${path}: ${summary(value)} must be one of ${summary(own.enum)}.`,
                5,
                path,
                value,
                "enum",
                passed,
            );
            step += 1;
            if (!passed) {
                ok = false;
                errors.push(`${path}: not in enum`);
                yield frame(`Record the enum failure at ${path}.`, 3, path, value, "enum", false);
                step += 1;
            }
        }

        if (
            typeof value === "number" &&
            (typeof own.minimum === "number" || typeof own.maximum === "number")
        ) {
            const aboveMin = typeof own.minimum !== "number" || value >= own.minimum;
            const belowMax = typeof own.maximum !== "number" || value <= own.maximum;
            const passed = aboveMin && belowMax;
            checks += 1;
            yield frame(
                `Range at ${path}: ${value} must lie in [${own.minimum ?? "-inf"}, ${own.maximum ?? "inf"}].`,
                4,
                path,
                value,
                "range",
                passed,
            );
            step += 1;
            if (!passed) {
                ok = false;
                errors.push(`${path}: out of range`);
                yield frame(`Record the range failure at ${path}.`, 3, path, value, "range", false);
                step += 1;
            }
        }

        if (
            typeof value === "string" &&
            (own.minLength !== undefined ||
                own.maxLength !== undefined ||
                own.pattern !== undefined)
        ) {
            let passed = true;
            if (typeof own.minLength === "number" && value.length < own.minLength) passed = false;
            if (typeof own.maxLength === "number" && value.length > own.maxLength) passed = false;
            if (typeof own.pattern === "string") {
                try {
                    if (!new RegExp(own.pattern).test(value)) passed = false;
                } catch {
                    passed = false;
                }
            }
            checks += 1;
            yield frame(
                `String at ${path}: check length and pattern of ${summary(value)}.`,
                4,
                path,
                value,
                "string",
                passed,
            );
            step += 1;
            if (!passed) {
                ok = false;
                errors.push(`${path}: string constraint failed`);
                yield frame(
                    `Record the string failure at ${path}.`,
                    3,
                    path,
                    value,
                    "string",
                    false,
                );
                step += 1;
            }
        }

        if (Array.isArray(value)) {
            if (typeof own.minItems === "number" || typeof own.maxItems === "number") {
                const passed =
                    (typeof own.minItems !== "number" || value.length >= own.minItems) &&
                    (typeof own.maxItems !== "number" || value.length <= own.maxItems);
                checks += 1;
                yield frame(
                    `Count at ${path}: ${value.length} item(s).`,
                    4,
                    path,
                    value,
                    "items",
                    passed,
                );
                step += 1;
                if (!passed) {
                    ok = false;
                    errors.push(`${path}: item count out of bounds`);
                    yield frame(
                        `Record the item-count failure at ${path}.`,
                        3,
                        path,
                        value,
                        "items",
                        false,
                    );
                    step += 1;
                }
            }
            if (own.items !== undefined) {
                yield frame(
                    `Visit every item of ${path} against its item schema.`,
                    4,
                    path,
                    value,
                    "items",
                    true,
                );
                step += 1;
                for (let index = 0; index < value.length; index += 1) {
                    if (!(yield* check(value[index], own.items, `${path}[${index}]`, depth + 1)))
                        ok = false;
                }
            }
        }

        if (isPlainObject(value)) {
            if (Array.isArray(own.required)) {
                const missing = own.required.map(String).filter((key) => !(key in value));
                const passed = missing.length === 0;
                checks += 1;
                yield frame(
                    `Required at ${path}: ${passed ? "all present" : `missing ${missing.join(", ")}`}.`,
                    1,
                    path,
                    value,
                    "required",
                    passed,
                );
                step += 1;
                if (!passed) {
                    ok = false;
                    errors.push(`${path}: missing ${missing.join(", ")}`);
                    yield frame(
                        `Record the missing-property failure at ${path}.`,
                        3,
                        path,
                        value,
                        "required",
                        false,
                    );
                    step += 1;
                }
            }
            if (isPlainObject(own.properties)) {
                for (const [key, child] of Object.entries(own.properties)) {
                    if (key in value) {
                        yield frame(
                            `Check property "${key}" of ${path}.`,
                            1,
                            `${path}.${key}`,
                            value[key],
                            "properties",
                            true,
                        );
                        step += 1;
                        if (!(yield* check(value[key], child, `${path}.${key}`, depth + 1)))
                            ok = false;
                    }
                }
            }
            if (typeof own.additionalProperties === "boolean") {
                const known = isPlainObject(own.properties) ? Object.keys(own.properties) : [];
                const extra = Object.keys(value).filter((key) => !known.includes(key));
                const passed = own.additionalProperties || extra.length === 0;
                checks += 1;
                yield frame(
                    `Additional properties at ${path}: ${passed ? "none unexpected" : `unexpected ${extra.join(", ")}`}.`,
                    1,
                    path,
                    value,
                    "additionalProperties",
                    passed,
                );
                step += 1;
                if (!passed) {
                    ok = false;
                    errors.push(`${path}: unexpected ${extra.join(", ")}`);
                    yield frame(
                        `Record the additional-property failure at ${path}.`,
                        3,
                        path,
                        value,
                        "additionalProperties",
                        false,
                    );
                    step += 1;
                }
            }
        }

        if (Array.isArray(own.anyOf)) {
            let passed = false;
            for (const branch of own.anyOf) {
                const saved = errors.length;
                const branchOk = yield* check(value, branch, path, depth + 1);
                errors.length = saved;
                if (branchOk) passed = true;
            }
            checks += 1;
            yield frame(
                `AnyOf at ${path}: at least one branch must accept ${summary(value)}.`,
                5,
                path,
                value,
                "anyOf",
                passed,
            );
            step += 1;
            if (!passed) {
                ok = false;
                errors.push(`${path}: no anyOf branch accepted`);
                yield frame(`Record the anyOf failure at ${path}.`, 3, path, value, "anyOf", false);
                step += 1;
            }
        }

        return ok;
    }

    yield frame(`Validate the instance against the schema.`, 0, "$", instance, "start", true);
    step += 1;
    yield* check(instance, schema, "$", 0);

    const valid = errors.length === 0;
    yield {
        stepNumber: step,
        entities: [
            cell(0, 0, valid ? "valid" : "invalid", valid ? 1 : 0, valid ? "sorted" : "error"),
            cell(0, 1, `${errors.length} error(s)`, errors.length, "highlight"),
        ],
        edges: [],
        description: valid
            ? "Done: the instance satisfies every keyword."
            : `Done: ${errors.length} problem(s) found.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { valid, errors: errors.slice(), checks },
    };
}

const module: AlgorithmModule = {
    id: "json-schema-validation",
    name: "JSON Schema Validation",
    category: "string",
    complexity: { time: "O(instance + schema)", space: "O(depth)" },
    defaultInput: {
        schema: {
            type: "object",
            required: ["name", "scores"],
            properties: {
                name: { type: "string", minLength: 2, pattern: "^[A-Z]" },
                age: { type: "integer", minimum: 0, maximum: 150 },
                scores: { type: "array", items: { type: "number", minimum: 0 }, minItems: 1 },
                role: { enum: ["admin", "user"] },
                id: { anyOf: [{ type: "string" }, { type: "number" }] },
                nickname: { type: "string", minLength: 5 },
            },
            additionalProperties: false,
        },
        instance: { name: "Ada", age: 36, scores: [95, 72], role: "user", id: 7, nickname: "Al" },
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the schema and the instance",
        "for objects, check required, each property, and additionalProperties",
        "if the schema has a type, check that the instance matches it",
        "if a check failed, record the error and keep validating",
        "for the instance kind, apply its checks: number range, string length/pattern, array items and count",
        "if the schema has an enum check membership; if anyOf, accept when a branch accepts",
        "done: report the verdict",
    ],
    education: {
        intuition:
            "A JSON Schema is itself a JSON document that describes which shapes of data are acceptable. Validation is a structural walk: at each node of the instance you look up the matching node of the schema and test the keywords written there, then recurse into properties and array items. Collecting errors instead of stopping early makes the report more useful.",
        invariants: [
            "A keyword is only tested when the instance has the kind of value it applies to, such as minimum only on numbers.",
            "Nested checks pass the extended path, so every error names the exact location of the problem.",
            "The error list never shrinks during a check except when an anyOf branch is rolled back.",
        ],
        correctness:
            "Each keyword test implements the meaning of that keyword directly, and the recursive calls cover exactly the subschemas that apply to the children of the instance. By induction on the depth of the instance, the returned boolean is true exactly when no keyword failed, and the accumulated errors are exactly the failed keywords with their paths. The anyOf handler saves and restores the error list so only the final disjunction is reported.",
        complexityRationale:
            "Every schema keyword is visited at most once per matching instance node, and each visit does constant work apart from the recursive descent, so the total work is proportional to the combined size of the instance and schema. The recursion depth, and therefore the auxiliary space, is bounded by the nesting depth.",
        uses: [
            "Validating API request bodies and configuration files",
            "Checking data pipelines before loading records",
            "Generating documentation and form validation from one schema",
        ],
        references: [
            "Wright, Andrews, and Hutton, JSON Schema: A Media Type for Describing JSON Documents, IETF draft",
            "Pezoa, Reutter, Suarez, Ugarte, and Vrgoč, Foundations of JSON Schema, WWW 2016",
        ],
        workedExample:
            'With the default schema and instance, name "Ada" passes the string checks, age 36 passes the range, scores 95 and 72 pass the item schema, role "user" is in the enum, and id 7 satisfies the number branch of anyOf. The nickname "Al" fails minLength 5, so the final verdict is invalid with one error.',
    },
};

export default module;
