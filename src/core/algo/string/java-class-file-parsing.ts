/**
 * java-class-file-parsing.ts - Reading the JVM class file format.
 *
 * A compiled Java class is a big-endian binary file: a magic number, version,
 * a constant pool of tagged entries, access flags, references to the this and
 * super classes, then tables of interfaces, fields, methods, and attributes.
 * This module walks the header and the constant pool, resolves the class
 * names, and skips the member tables while reporting their counts.
 *
 *   Time:  O(n) for n bytes
 *   Space: O(n) for the byte array and the constant pool
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

interface CpEntry {
    tag: number;
    a?: number;
    b?: number;
    text?: string;
}

interface Event {
    offset: number;
    length: number;
    codeLine: number;
    description: string;
}

interface Outcome {
    events: Event[];
    cpCount: number;
    className: string;
    superName: string;
    access: number;
    fields: number;
    methods: number;
    attributes: number;
    magicOk: boolean;
    errorAt: number;
}

const TAG_NAMES: Record<number, string> = {
    1: "Utf8",
    3: "Integer",
    4: "Float",
    5: "Long",
    6: "Double",
    7: "Class",
    8: "String",
    9: "Fieldref",
    10: "Methodref",
    11: "InterfaceMethodref",
    12: "NameAndType",
    15: "MethodHandle",
    16: "MethodType",
    17: "Dynamic",
    18: "InvokeDynamic",
    19: "Module",
    20: "Package",
};

/** Decode a byte array as UTF-8, replacing malformed sequences. */
function decodeUtf8(bytes: number[]): string {
    let out = "";
    for (let i = 0; i < bytes.length;) {
        const b = bytes[i] ?? 0;
        if (b < 0x80) {
            out += String.fromCharCode(b);
            i += 1;
        } else if ((b & 0xe0) === 0xc0 && i + 1 < bytes.length) {
            out += String.fromCharCode(((b & 0x1f) << 6) | ((bytes[i + 1] ?? 0) & 0x3f));
            i += 2;
        } else if ((b & 0xf0) === 0xe0 && i + 2 < bytes.length) {
            out += String.fromCharCode(
                ((b & 0x0f) << 12) |
                    (((bytes[i + 1] ?? 0) & 0x3f) << 6) |
                    ((bytes[i + 2] ?? 0) & 0x3f),
            );
            i += 3;
        } else {
            out += "\uFFFD";
            i += 1;
        }
    }
    return out;
}

/** Parse a class file, recording one event per interesting region. */
function parseClass(bytes: number[]): Outcome {
    const events: Event[] = [];
    const pool: Array<CpEntry | null> = [null];
    let pos = 0;
    let cpCount = 0;
    let className = "";
    let superName = "";
    let access = 0;
    let fields = 0;
    let methods = 0;
    let attributes = 0;
    let magicOk = false;
    let errorAt = -1;

    const record = (
        offset: number,
        length: number,
        codeLine: number,
        description: string,
    ): void => {
        if (events.length < 240) {
            events.push({ offset, length, codeLine, description });
        }
    };
    const fail = (message: string, codeLine: number): void => {
        if (errorAt < 0) errorAt = pos;
        record(pos, 1, codeLine, message);
    };
    const u1 = (): number | undefined => (pos < bytes.length ? bytes[pos++] : undefined);
    const u2 = (): number | undefined => {
        if (pos + 1 >= bytes.length) return undefined;
        const value = ((bytes[pos] ?? 0) << 8) | (bytes[pos + 1] ?? 0);
        pos += 2;
        return value;
    };
    const u4 = (): number | undefined => {
        if (pos + 3 >= bytes.length) return undefined;
        const value =
            ((bytes[pos] ?? 0) * 0x1000000 +
                ((bytes[pos + 1] ?? 0) << 16) +
                ((bytes[pos + 2] ?? 0) << 8) +
                (bytes[pos + 3] ?? 0)) >>>
            0;
        pos += 4;
        return value;
    };

    const start = pos;
    const magic = u4();
    magicOk = magic === 0xcafebabe;
    record(
        start,
        4,
        0,
        magicOk ? "Magic number CAFEBABE is valid." : "Magic number is not CAFEBABE.",
    );
    if (!magicOk) {
        errorAt = 0;
        return {
            events,
            cpCount,
            className,
            superName,
            access,
            fields,
            methods,
            attributes,
            magicOk,
            errorAt,
        };
    }

    const versionStart = pos;
    const minor = u2();
    const major = u2();
    if (minor === undefined || major === undefined) {
        fail("The version fields are truncated.", 1);
        return {
            events,
            cpCount,
            className,
            superName,
            access,
            fields,
            methods,
            attributes,
            magicOk,
            errorAt,
        };
    }
    record(versionStart, 4, 1, `Class file version ${major}.${minor}.`);

    const cpStart = pos;
    cpCount = u2() ?? 0;
    record(cpStart, 2, 2, `The constant pool declares ${cpCount} slots.`);

    for (let index = 1; index < cpCount; index += 1) {
        const entryStart = pos;
        const tag = u1();
        if (tag === undefined) {
            fail("The constant pool ends unexpectedly.", 3);
            break;
        }
        const entry: CpEntry = { tag };
        let ok = true;
        switch (tag) {
            case 1: {
                const length = u2();
                if (length === undefined || pos + length > bytes.length) {
                    ok = false;
                    break;
                }
                entry.text = decodeUtf8(bytes.slice(pos, pos + length));
                pos += length;
                break;
            }
            case 3:
            case 4:
                ok = u4() !== undefined;
                break;
            case 5:
            case 6: {
                const high = u4();
                const low = u4();
                ok = high !== undefined && low !== undefined;
                if (ok) index += 1;
                break;
            }
            case 7:
            case 8:
            case 16:
            case 19:
            case 20:
                entry.a = u2();
                ok = entry.a !== undefined;
                break;
            case 9:
            case 10:
            case 11:
            case 12:
            case 17:
            case 18:
                entry.a = u2();
                entry.b = u2();
                ok = entry.a !== undefined && entry.b !== undefined;
                break;
            case 15: {
                entry.a = u1();
                entry.b = u2();
                ok = entry.a !== undefined && entry.b !== undefined;
                break;
            }
            default:
                ok = false;
                break;
        }
        if (!ok) {
            pool[index] = null;
            fail(`Constant pool entry #${index} is malformed or uses an unknown tag.`, 3);
            break;
        }
        pool[index] = entry;
        record(
            entryStart,
            pos - entryStart,
            3,
            `#${index} ${TAG_NAMES[tag] ?? `tag ${tag}`}${entry.text !== undefined ? ` "${entry.text}"` : ""} (${pos - entryStart} bytes).`,
        );
    }
    if (errorAt >= 0) {
        return {
            events,
            cpCount,
            className,
            superName,
            access,
            fields,
            methods,
            attributes,
            magicOk,
            errorAt,
        };
    }

    const utf8 = (index: number): string => pool[index]?.text ?? "";
    const classAt = (index: number): string => {
        const entry = pool[index];
        return entry?.tag === 7 ? utf8(entry.a ?? 0) : "";
    };

    const refStart = pos;
    const thisClass = u2();
    const superClass = u2();
    if (thisClass === undefined || superClass === undefined) {
        fail("The class references are truncated.", 4);
        return {
            events,
            cpCount,
            className,
            superName,
            access,
            fields,
            methods,
            attributes,
            magicOk,
            errorAt,
        };
    }
    className = classAt(thisClass);
    superName = superClass === 0 ? "" : classAt(superClass);
    record(refStart, 4, 4, `This class is ${className} with super class ${superName || "(none)"}.`);

    const accessStart = pos;
    access = u2() ?? 0;
    record(accessStart, 2, 5, `Access flags 0x${access.toString(16)}.`);

    const memberStart = pos;
    const interfaceCount = u2();
    if (interfaceCount === undefined) {
        fail("The interface count is truncated.", 6);
        return {
            events,
            cpCount,
            className,
            superName,
            access,
            fields,
            methods,
            attributes,
            magicOk,
            errorAt,
        };
    }
    pos += interfaceCount * 2;

    const skipAttributes = (count: number): boolean => {
        for (let i = 0; i < count; i += 1) {
            const nameIndex = u2();
            const length = u4();
            if (nameIndex === undefined || length === undefined) return false;
            pos += length;
            if (pos > bytes.length) return false;
        }
        return true;
    };
    const skipMembers = (count: number): boolean => {
        for (let i = 0; i < count; i += 1) {
            if (u2() === undefined || u2() === undefined || u2() === undefined) return false;
            const attributeCount = u2();
            if (attributeCount === undefined) return false;
            if (!skipAttributes(attributeCount)) return false;
        }
        return true;
    };

    const fieldCount = u2();
    fields = fieldCount ?? 0;
    if (fieldCount === undefined || !skipMembers(fieldCount)) {
        fail("The field table is truncated.", 6);
    }
    if (errorAt < 0) {
        const methodCount = u2();
        methods = methodCount ?? 0;
        if (methodCount === undefined || !skipMembers(methodCount)) {
            fail("The method table is truncated.", 6);
        }
    }
    if (errorAt < 0) {
        const attributeCount = u2();
        attributes = attributeCount ?? 0;
        if (attributeCount === undefined || !skipAttributes(attributeCount)) {
            fail("The class attribute table is truncated.", 6);
        }
    }
    if (errorAt < 0) {
        record(
            memberStart,
            pos - memberStart,
            6,
            `Read ${interfaceCount} interface(s), ${fields} field(s), ${methods} method(s), and ${attributes} attribute(s).`,
        );
    }

    return {
        events,
        cpCount,
        className,
        superName,
        access,
        fields,
        methods,
        attributes,
        magicOk,
        errorAt,
    };
}

/** Render the hex text, coloring the byte span of the active event. */
function makeText(
    hex: string,
    spanStart: number,
    spanLength: number,
    errorAt: number,
): VisualEntity[] {
    return makeCharacters(hex, "class").map((entity) => {
        const index = Number(entity.metadata["index"]);
        const byte = Math.floor(index / 2);
        let state: EntityState = "idle";
        if (errorAt >= 0 && byte === errorAt) {
            state = "error";
        } else if (byte >= spanStart && byte < spanStart + spanLength) {
            state = "highlight";
        } else if (byte < spanStart) {
            state = "sorted";
        }
        return { ...entity, state };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { hex?: string } | null) ?? {};
    const raw =
        typeof task.hex === "string"
            ? task.hex
            : "cafebabe000000340005010004546573740700010100106a6176612f6c616e672f4f626a6563740700030021000200040000000000000000";
    const cleaned = raw.replace(/[^0-9a-fA-F]/g, "").slice(0, 4096);
    const hex = cleaned.slice(0, 0 === cleaned.length % 2 ? cleaned.length : cleaned.length - 1);
    const bytes: number[] = [];
    for (let i = 0; i + 1 < hex.length; i += 2) {
        bytes.push(Number.parseInt(hex.slice(i, i + 2), 16));
    }
    const outcome = parseClass(bytes);

    let step = 0;
    const frame = (
        spanStart: number,
        spanLength: number,
        codeLineNumber: number,
        description: string,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeText(hex, spanStart, spanLength, outcome.errorAt),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: {
            magicOk: outcome.magicOk,
            cpCount: outcome.cpCount,
            className: outcome.className,
            superName: outcome.superName,
            errorAt: outcome.errorAt,
            ...meta,
        },
    });

    for (const event of outcome.events) {
        yield frame(event.offset, event.length, event.codeLine, event.description);
        step += 1;
    }

    yield frame(
        hex.length / 2,
        0,
        7,
        outcome.errorAt >= 0
            ? `Stopped at byte ${outcome.errorAt}.`
            : `Done: ${outcome.className} extends ${outcome.superName || "nothing"} with ${outcome.methods} method(s).`,
        {
            access: outcome.access,
            fields: outcome.fields,
            methods: outcome.methods,
            attributes: outcome.attributes,
            result: outcome.errorAt >= 0 ? "rejected" : "accepted",
        },
    );
}

const module: AlgorithmModule = {
    id: "java-class-file-parsing",
    name: "Java Class File Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        hex: "cafebabe000000340005010004546573740700010100106a6176612f6c616e672f4f626a6563740700030021000200040000000000000000",
    },
    visualType: "text",
    run,
    pseudocode: [
        "read the magic number and check it is 0xCAFEBABE",
        "read the minor and major version numbers",
        "read the constant-pool count",
        "parse each constant-pool entry by its tag",
        "resolve the this-class and super-class names",
        "read the access flags",
        "read the interfaces, fields, methods, and attributes",
        "done: report the class name and member counts",
    ],
    education: {
        intuition:
            "A class file is a tagged binary container. The constant pool holds every string, number, and reference the rest of the file needs, and later structures point into it by index. Reading the file is therefore a linear walk: read a tag, read the payload that tag implies, and remember the entry so a later index can be resolved to a class name or a UTF-8 string.",
        invariants: [
            "Every multi-byte integer is big-endian, most significant byte first.",
            "Constant-pool indices are one-based, and long or double entries occupy two slots.",
            "The cursor only moves forward and never past the end of the byte array.",
        ],
        correctness:
            "Each tag has a fixed payload shape, so consuming exactly that shape keeps the cursor aligned with the next entry. The this_class and super_class indices are resolved through Class entries to their UTF-8 names, which is the same chain the JVM uses at load time. Member tables are skipped by reading their declared attribute lengths, so the final position equals the file length for a well-formed class.",
        complexityRationale:
            "Every byte belongs to exactly one header field, constant-pool entry, or skipped attribute, and each is visited once. The pool stores one record per entry, so time and space are both linear in the file size.",
        uses: [
            "Bytecode tools, disassemblers, and static analyzers",
            "Build systems that inspect class versions and dependencies",
            "Security scanners that look for suspicious constant-pool strings",
        ],
        references: [
            "Lindholm, Yellin, Bracha, and Buckley, The Java Virtual Machine Specification, Chapter 4: The class File Format",
            "Gosling et al., Java language and virtual machine specifications, Oracle",
        ],
        workedExample:
            'The default hex encodes a class whose pool has four entries: #1 Utf8 "Test", #2 Class pointing at #1, #3 Utf8 "java/lang/Object", and #4 Class pointing at #3. The this_class is #2 and the super_class is #4, so the parser reports Test extending java/lang/Object with zero fields, methods, and attributes.',
    },
};

export default module;
