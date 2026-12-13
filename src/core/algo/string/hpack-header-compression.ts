/**
 * hpack-header-compression.ts - HTTP/2 header compression (HPACK), simplified.
 *
 * HPACK keeps a static table of common header fields and a dynamic FIFO table
 * of fields seen earlier in the connection. A field is encoded as an index
 * when it (or at least its name) is already in a table, and as a literal
 * otherwise. Indexed fields cost one small integer, which is why repeated
 * headers shrink to almost nothing. The dynamic table has a byte budget, so
 * inserting a field may evict the oldest entries.
 *
 * This module uses a compact static table rather than the full 61-entry one,
 * but the index space, the literal forms, and the eviction rule mirror the
 * RFC.
 *
 *   Time:  O(h * (S + T))  for h headers over static size S and table size T
 *   Space: O(T)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** A compact static table; entry i is addressed as index i + 1. */
const STATIC: Array<[string, string]> = [
    [":authority", ""],
    [":method", "GET"],
    [":method", "POST"],
    [":path", "/"],
    [":path", "/index.html"],
    [":scheme", "http"],
    [":scheme", "https"],
    [":status", "200"],
    ["content-type", ""],
    ["cookie", ""],
    ["date", ""],
    ["cache-control", ""],
];

const TABLE_LIMIT = 128;

interface Entry {
    name: string;
    value: string;
    size: number;
}

function entrySize(name: string, value: string): number {
    return name.length + value.length + 32;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { headers?: Array<[string, string]> } | null) ?? {};
    const raw = Array.isArray(task.headers) ? task.headers : [];
    const headers: Array<[string, string]> = raw
        .filter((pair) => Array.isArray(pair) && typeof pair[0] === "string" && typeof pair[1] === "string")
        .map((pair) => [String(pair[0]), String(pair[1])] as [string, string]);
    if (headers.length === 0) {
        headers.push(["x-custom", "hello"], ["content-type", "text/html"], ["x-custom", "hello"], ["cache-control", "max-age=3600"]);
    }

    const dynamic: Entry[] = [];
    let tableSize = 0;
    const encoded: string[] = [];
    let step = 0;

    const findExact = (name: string, value: string): number => {
        for (let i = 0; i < STATIC.length; i += 1) {
            const entry = STATIC[i];
            if (entry && entry[0] === name && entry[1] === value) return i + 1;
        }
        for (let i = 0; i < dynamic.length; i += 1) {
            const entry = dynamic[i];
            if (entry && entry.name === name && entry.value === value) return STATIC.length + i + 1;
        }
        return -1;
    };

    const findName = (name: string): number => {
        for (let i = 0; i < STATIC.length; i += 1) if (STATIC[i]?.[0] === name) return i + 1;
        for (let i = 0; i < dynamic.length; i += 1) if (dynamic[i]?.name === name) return STATIC.length + i + 1;
        return -1;
    };

    const frame = (
        description: string,
        codeLineNumber: number,
        headerIndex: number,
        extra: Record<string, string | number | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        headers.forEach(([name, value], index) => {
            const state: EntityState = index === headerIndex ? "active" : index < headerIndex ? "sorted" : "idle";
            entities.push({
                id: `header-${index}-name`,
                type: "cell",
                label: name,
                value: name,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: index, col: 0 },
            });
            entities.push({
                id: `header-${index}-value`,
                type: "cell",
                label: value,
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: index, col: 1 },
            });
        });
        const base = headers.length;
        dynamic.forEach((entry, index) => {
            entities.push({
                id: `dynamic-${index}`,
                type: "cell",
                label: `${entry.name}: ${entry.value}`,
                value: entry.name,
                state: "highlight" as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: base + index, col: 0 },
            });
        });
        encoded.forEach((token, index) => {
            entities.push({
                id: `token-${index}`,
                type: "character",
                label: token.length > 18 ? `${token.slice(0, 15)}...` : token,
                value: token,
                state: "sorted" as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: base + dynamic.length + 1, col: index },
            });
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                headerIndex,
                tableSize,
                dynamicTable: dynamic.map((entry) => `${entry.name}: ${entry.value}`),
                encoded: [...encoded],
                staticCount: STATIC.length,
                ...extra,
            },
        };
    };

    yield frame(`Static table has ${STATIC.length} entries; the dynamic table starts empty.`, 0, -1);
    step += 1;

    for (let index = 0; index < headers.length; index += 1) {
        const [name, value] = headers[index] ?? ["", ""];
        yield frame(`Encode header ${index + 1}: ${name}: ${value}.`, 1, index);
        step += 1;

        const exact = findExact(name, value);
        if (exact !== -1) {
            encoded.push(`#${exact}`);
            yield frame(`Exact match at index ${exact}, so emit the single index.`, 2, index, { token: `#${exact}` });
            step += 1;
        } else {
            yield frame("No exact match in either table.", 2, index);
            step += 1;

            const nameIndex = findName(name);
            if (nameIndex !== -1) {
                encoded.push(`@${nameIndex}:${value}`);
                yield frame(`The name is at index ${nameIndex}, so emit a literal with that name index.`, 3, index, {
                    token: `@${nameIndex}:${value}`,
                });
                step += 1;
            } else {
                encoded.push(`@${name}:${value}`);
                yield frame("The name is unknown too, so emit a literal name and value.", 4, index, {
                    token: `@${name}:${value}`,
                });
                step += 1;
            }

            dynamic.unshift({ name, value, size: entrySize(name, value) });
            tableSize += entrySize(name, value);
            yield frame(`Insert the field at the front of the dynamic table (${tableSize} bytes).`, 5, index);
            step += 1;

            const evicted: string[] = [];
            while (tableSize > TABLE_LIMIT && dynamic.length > 0) {
                const oldest = dynamic.pop();
                if (!oldest) break;
                tableSize -= oldest.size;
                evicted.push(`${oldest.name}: ${oldest.value}`);
            }
            yield frame(
                evicted.length > 0
                    ? `Over the ${TABLE_LIMIT}-byte limit, so evict ${evicted.join(", ")}.`
                    : `Still within the ${TABLE_LIMIT}-byte limit, so nothing is evicted.`,
                6,
                index,
            );
            step += 1;
        }

        yield frame(index === headers.length - 1 ? "All headers are encoded." : "Continue with the next header.", 7, index);
        step += 1;
    }

    yield frame(`Encoded block: ${encoded.join(" ")}.`, 8, -1);
}

const module: AlgorithmModule = {
    id: "hpack-header-compression",
    name: "HPACK Header Compression",
    category: "string",
    complexity: { time: "O(h * (S + T))", space: "O(T)" },
    defaultInput: {
        headers: [
            ["x-custom", "hello"],
            ["content-type", "text/html"],
            ["x-custom", "hello"],
            ["cache-control", "max-age=3600"],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "build the static table and an empty dynamic table",
        "take the next header field (name, value)",
        "if the full field is already in a table, emit its index",
        "else if the name is in a table, emit the name index and the literal value",
        "else emit the literal name and the literal value",
        "insert the field at the front of the dynamic table",
        "evict the oldest entries while the table exceeds its size limit",
        "repeat until every header is encoded",
        "done: the output is the encoded header block",
    ],
    education: {
        intuition:
            "HTTP requests repeat the same header names and values constantly, so HPACK gives each known field a number. Both peers build the same tables: a fixed static table of common fields and a dynamic table that grows as fields are sent. If a field is already listed, the encoder sends just its index; otherwise it sends the name (by index or literally) and the value, then adds the field to the dynamic table so the next occurrence is cheap.",
        invariants: [
            "Both sides agree on the table contents because every insertion and eviction follows the same rule.",
            "Static indices are always valid; dynamic indices refer to the most recently inserted entry first.",
            "The dynamic table never exceeds its byte limit after eviction.",
        ],
        correctness:
            "The encoder emits exactly the information a decoder needs: an index when the entry exists, or a literal carrying the missing name and/or value. The decoder mirrors each insertion and eviction, so its table stays identical to the encoder's and every index resolves to the same field. Therefore concatenating the decoded fields reproduces the original header list.",
        complexityRationale:
            "Each header is matched against the static table of size S and the dynamic table of size T, costing O(S + T) per header and O(h * (S + T)) overall. Storage is bounded by the dynamic table limit, so space is O(T).",
        uses: [
            "HTTP/2 and HTTP/3 header compression",
            "Teaching table-driven compression",
            "Protocol implementation and conformance testing",
        ],
        references: [
            "RFC 7541, HPACK: Header Compression for HTTP/2",
            "Peon and Ruellan, HPACK: Header Compression for HTTP/2, implementation notes",
        ],
        workedExample:
            "Sending x-custom: hello stores it in the dynamic table. Sending content-type: text/html matches the static name index and stores another entry. Sending x-custom: hello again becomes a single index token, and a fourth header evicts the oldest entry once the table passes 128 bytes.",
    },
};

export default module;
