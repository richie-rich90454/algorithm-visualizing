/**
 * semver-version-parsing.ts - Parse and order semantic versions.
 *
 * A semantic version is MAJOR.MINOR.PATCH with an optional -PRERELEASE and an
 * optional +BUILD suffix. Precedence compares the three numbers first, then
 * the prerelease: a version without one outranks any prerelease, numeric
 * identifiers compare as numbers, text identifiers compare as text, and a
 * shorter identifier list wins when it is a prefix of the other. Build
 * metadata never affects precedence.
 *
 *   Time:  O(|a| + |b| + k) for k prerelease identifiers
 *   Space: O(k) for the parsed identifiers
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Version {
    major: number;
    minor: number;
    patch: number;
    prerelease: string[];
    build: string;
    valid: boolean;
}

const SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/;

function parse(text: string): Version {
    const match = SEMVER.exec(text);
    if (!match) return { major: 0, minor: 0, patch: 0, prerelease: [], build: "", valid: false };
    return {
        major: Number(match[1]),
        minor: Number(match[2]),
        patch: Number(match[3]),
        prerelease: match[4] ? match[4].split(".") : [],
        build: match[5] ?? "",
        valid: true,
    };
}

function compareIdentifier(x: string, y: string): number {
    const xNumeric = /^\d+$/.test(x);
    const yNumeric = /^\d+$/.test(y);
    if (xNumeric && yNumeric) {
        // Compare as decimal strings: Number() loses precision past 2^53.
        const nx = x.replace(/^0+(?=\d)/, "");
        const ny = y.replace(/^0+(?=\d)/, "");
        if (nx.length !== ny.length) return Math.sign(nx.length - ny.length);
        return nx === ny ? 0 : nx < ny ? -1 : 1;
    }
    if (xNumeric) return -1;
    if (yNumeric) return 1;
    return x === y ? 0 : x < y ? -1 : 1;
}

function cell(row: number, col: number, label: string, state: EntityState): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: string; b?: string } | null) ?? {};
    let textA = typeof task.a === "string" ? task.a : "1.2.3-alpha";
    let textB = typeof task.b === "string" ? task.b : "1.2.3-alpha.1";
    if (!parse(textA).valid) textA = "1.2.3-alpha";
    if (!parse(textB).valid) textB = "1.2.3-alpha.1";
    const a = parse(textA);
    const b = parse(textB);

    let step = 0;
    const frame = (
        description: string,
        codeLineNumber: number,
        highlight: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const rows = [
            [String(a.major), String(a.minor), String(a.patch), a.prerelease.join(".") || "-"],
            [String(b.major), String(b.minor), String(b.patch), b.prerelease.join(".") || "-"],
        ];
        rows.forEach((row, r) => {
            row.forEach((label, c) => {
                entities.push(cell(r, c, label, c === highlight ? "comparing" : "idle"));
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
                a: textA,
                b: textB,
                prereleaseA: [...a.prerelease],
                prereleaseB: [...b.prerelease],
                ...meta,
            },
        };
    };

    yield frame(
        `Parse "${textA}" and "${textB}" into core numbers and prerelease identifiers.`,
        0,
        -1,
        {
            majorA: a.major,
            minorA: a.minor,
            patchA: a.patch,
            buildA: a.build,
            buildB: b.build,
        },
    );
    step += 1;

    let result = 0;
    const cores: Array<["major" | "minor" | "patch", number, number, number]> = [
        ["major", a.major, b.major, 1],
        ["minor", a.minor, b.minor, 2],
        ["patch", a.patch, b.patch, 3],
    ];
    for (const [name, x, y, line] of cores) {
        result = Math.sign(x - y);
        yield frame(`Compare ${name}: ${x} versus ${y} → ${result}.`, line, line - 1, {
            component: name,
            result,
        });
        step += 1;
        if (result !== 0) break;
    }

    if (result === 0) {
        if (a.prerelease.length === 0 || b.prerelease.length === 0) {
            result =
                a.prerelease.length === 0 && b.prerelease.length === 0
                    ? 0
                    : a.prerelease.length === 0
                      ? 1
                      : -1;
            yield frame(
                `Prerelease check: "${textA}" ${a.prerelease.length === 0 ? "has none" : "has one"}, "${textB}" ${b.prerelease.length === 0 ? "has none" : "has one"} → ${result}.`,
                4,
                3,
                { result },
            );
            step += 1;
        } else {
            yield frame(
                "Both versions have a prerelease, so compare identifiers one by one.",
                4,
                3,
            );
            step += 1;

            const shared = Math.min(a.prerelease.length, b.prerelease.length);
            for (let i = 0; i < shared; i += 1) {
                const x = a.prerelease[i] ?? "";
                const y = b.prerelease[i] ?? "";
                result = compareIdentifier(x, y);
                yield frame(`Identifier ${i}: "${x}" versus "${y}" → ${result}.`, 5, 3, {
                    identifier: i,
                    left: x,
                    right: y,
                    result,
                });
                step += 1;
                if (result !== 0) break;
            }

            if (result === 0) {
                result = Math.sign(a.prerelease.length - b.prerelease.length);
                yield frame(
                    `All shared identifiers match; lengths ${a.prerelease.length} and ${b.prerelease.length} → ${result}.`,
                    6,
                    3,
                    { result },
                );
                step += 1;
            }
        }
    }

    yield frame(
        result === 0
            ? `Done: "${textA}" and "${textB}" have equal precedence.`
            : `Done: "${textA}" ${result < 0 ? "<" : ">"} "${textB}".`,
        7,
        -1,
        { result },
    );
}

const module: AlgorithmModule = {
    id: "semver-version-parsing",
    name: "Semantic Version Parsing",
    category: "string",
    complexity: { time: "O(|a| + |b| + k)", space: "O(k)" },
    defaultInput: { a: "1.2.3-alpha", b: "1.2.3-alpha.1" },
    visualType: "grid",
    run,
    pseudocode: [
        "parse each version into major, minor, patch, prerelease, and build",
        "compare major numbers; stop if they differ",
        "compare minor numbers; stop if they differ",
        "compare patch numbers; stop if they differ",
        "a version without a prerelease outranks one with a prerelease",
        "compare prerelease identifiers: numeric by value, text by characters",
        "if shared identifiers match, the shorter prerelease list wins",
        "done: return the precedence order",
    ],
    education: {
        intuition:
            "Semantic versions pack three numbers and an optional prerelease tag into one string. Comparing them as plain text is wrong, because 1.10.0 should beat 1.9.0. The parser splits the string at the dots, dashes, and plus sign, compares the three numbers numerically, and only then looks at the prerelease identifiers.",
        invariants: [
            "Build metadata is parsed but never changes the precedence result.",
            "A version with no prerelease is greater than the same core with any prerelease.",
            "Numeric prerelease identifiers are always smaller than text identifiers.",
        ],
        correctness:
            "The three core numbers are compared in order, which matches the specification's first rule. When they tie, the prerelease rule is applied: absence ranks higher, dot-separated identifiers are compared left to right with numeric identifiers by value and text identifiers lexicographically, and a proper prefix ranks lower. Each rule is exactly the one in the SemVer 2.0.0 specification, so the final sign is the specified precedence.",
        complexityRationale:
            "Each version is scanned once to parse it, and the prerelease comparison touches each shared identifier once, so time is linear in the string lengths plus the identifier count. Storing the identifier arrays takes O(k) space.",
        uses: [
            "Dependency resolvers and package managers",
            "Release tooling that decides whether a version is newer",
            "Feature gates keyed on a minimum library version",
        ],
        references: ["Preston-Werner, Semantic Versioning 2.0.0, semver.org, 2013"],
        workedExample:
            "1.2.3-alpha is below 1.2.3-alpha.1: the cores tie, the first identifier alpha ties, and the shorter list loses. 1.2.3-alpha.1 is below 1.2.3-alpha.beta because 1 is numeric and beta is text, and numeric identifiers always rank lower.",
    },
};

export default module;
