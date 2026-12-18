/**
 * pseudocode-check.ts - Catalog-wide pseudocode accuracy validator.
 *
 * Loads every algorithm through the manifest's lazy loaders, drains its frame
 * generator, and checks that the pseudocode listing and the per-frame
 * `codeLineNumber` highlighting agree with each other:
 *
 *   1. Pseudocode is present, non-empty, and 5-12 lines long.
 *   2. No placeholder text (TODO, TBD, a bare "...", XXX, lorem) or mojibake.
 *   3. Every frame's `codeLineNumber` is in range and non-negative.
 *   4. No pseudocode line is orphaned (never referenced by a frame) - warning.
 *   5. No duplicated consecutive pseudocode lines.
 *   6. Line numbers do not jump erratically between frames - warning.
 *   7. Swap-based array algorithms do not pin every highlight to line 0 - warning.
 *
 * Reports only; it never edits a module. Exits 1 when there are errors, or when
 * there are warnings and `--strict` is passed.
 *
 * Run with: bun scripts/quality/pseudocode-check.ts [--strict]
 */

import { MANIFEST, LOADERS } from "../../src/core/manifest";
import type { AlgorithmModule, VisualFrame } from "../../src/types";

/** Pseudocode line-count bounds enforced by the content contract. */
const MIN_LINES = 5;
const MAX_LINES = 12;

/** A frame is only drained up to this many steps, guarding runaway generators. */
const MAX_FRAMES = 10_000;

/** A consecutive-frame line delta above this is treated as an erratic jump. */
const JUMP_THRESHOLD = 3;
/** How many erratic jumps a module may make before it is flagged. */
const JUMP_TOLERANCE = 5;

/** Findings printed before the output is truncated. */
const PRINT_LIMIT = Number(process.env.PRINT_LIMIT ?? 50);

const PLACEHOLDER = /\b(?:TODO|TBD|XXX|lorem)\b/i;
const MOJIBAKE = /\uFFFD|\u00EF\u00BF\u00BD|\u00E2\u20AC[\u0080-\u009F\u2018-\u201D\u2026\u2122]/;

type Severity = "error" | "warning";

interface Finding {
    moduleId: string;
    severity: Severity;
    rule: string;
    message: string;
}

const findings: Finding[] = [];

const report = (moduleId: string, severity: Severity, rule: string, message: string): void => {
    findings.push({ moduleId, severity, rule, message });
};

const error = (moduleId: string, rule: string, message: string): void => {
    report(moduleId, "error", rule, message);
};

const warn = (moduleId: string, rule: string, message: string): void => {
    report(moduleId, "warning", rule, message);
};

/** Drain a module's generator, stopping at MAX_FRAMES to survive runaway runs. */
const collectFrames = (mod: AlgorithmModule): VisualFrame[] => {
    const frames: VisualFrame[] = [];
    for (const frame of mod.run(mod.defaultInput)) {
        frames.push(frame);
        if (frames.length >= MAX_FRAMES) {
            break;
        }
    }
    return frames;
};

/** Rules 1, 2 and 5 - validate the pseudocode listing itself. */
const checkPseudocode = (moduleId: string, pseudocode: string[] | undefined): number => {
    if (!Array.isArray(pseudocode)) {
        error(moduleId, "pseudocode-missing", "module has no pseudocode array");
        return 0;
    }
    if (pseudocode.length === 0) {
        error(moduleId, "pseudocode-empty", "pseudocode array is empty");
        return 0;
    }
    if (pseudocode.length < MIN_LINES || pseudocode.length > MAX_LINES) {
        error(
            moduleId,
            "pseudocode-length",
            `${pseudocode.length} lines (expected ${MIN_LINES}-${MAX_LINES})`,
        );
    }

    for (let i = 0; i < pseudocode.length; i += 1) {
        const line = pseudocode[i] ?? "";
        const where = `line ${i}`;

        // A bare ellipsis is a placeholder; a sequence ellipsis such as
        // "k = 1, 2, 3, ..." is legitimate mathematical shorthand.
        const bareEllipsis =
            line.includes("...") &&
            line.replace(/\.\.\./g, "").replace(/[\s,;:()[\]{}]/g, "") === "";
        if (bareEllipsis || PLACEHOLDER.test(line)) {
            error(
                moduleId,
                "pseudocode-placeholder",
                `${where}: placeholder text "${line.trim()}"`,
            );
        }
        if (MOJIBAKE.test(line)) {
            error(moduleId, "pseudocode-mojibake", `${where}: non-ASCII mojibake`);
        }
        if (i > 0 && line.trim() === (pseudocode[i - 1] ?? "").trim()) {
            error(moduleId, "pseudocode-duplicate", `${where}: repeats the previous line`);
        }
    }

    return pseudocode.length;
};

interface FrameStats {
    referenced: Set<number>;
    sawSwapPair: boolean;
    erraticJumps: number;
}

/** Rules 3, 4, 6 and 7 - validate frames against the pseudocode length. */
const checkFrames = (moduleId: string, frames: VisualFrame[], lineCount: number): FrameStats => {
    const referenced = new Set<number>();
    let sawSwapPair = false;
    let erraticJumps = 0;
    let previousLine: number | undefined;

    for (const frame of frames) {
        const swapped = frame.entities.filter((entity) => entity.state === "swapped").length;
        if (swapped >= 2) {
            sawSwapPair = true;
        }

        const line = frame.codeLineNumber;
        if (line === undefined) {
            continue;
        }
        if (!Number.isInteger(line) || line < 0) {
            error(
                moduleId,
                "code-line-negative",
                `frame ${frame.stepNumber}: codeLineNumber ${line}`,
            );
        } else if (line >= lineCount) {
            error(
                moduleId,
                "code-line-range",
                `frame ${frame.stepNumber}: codeLineNumber ${line} >= ${lineCount} lines`,
            );
        } else {
            referenced.add(line);
        }

        if (previousLine !== undefined && Math.abs(line - previousLine) > JUMP_THRESHOLD) {
            erraticJumps += 1;
        }
        previousLine = line;
    }

    for (let i = 0; i < lineCount; i += 1) {
        if (!referenced.has(i)) {
            warn(moduleId, "orphan-line", `line ${i} is never referenced by a frame`);
        }
    }

    if (erraticJumps > JUMP_TOLERANCE) {
        warn(
            moduleId,
            "erratic-jumps",
            `${erraticJumps} jumps larger than ${JUMP_THRESHOLD} lines between frames`,
        );
    }

    return { referenced, sawSwapPair, erraticJumps };
};

const checkModule = async (
    moduleId: string,
    loader: (() => Promise<{ default: AlgorithmModule }>) | undefined,
): Promise<void> => {
    if (!loader) {
        error(moduleId, "loader-missing", "no loader registered for this id");
        return;
    }

    let mod: AlgorithmModule;
    try {
        mod = (await loader()).default;
    } catch (cause) {
        error(
            moduleId,
            "import-failed",
            (cause as Error).message.split("\n")[0] ?? "unknown error",
        );
        return;
    }

    const lineCount = checkPseudocode(moduleId, mod.pseudocode);

    let frames: VisualFrame[];
    try {
        frames = collectFrames(mod);
    } catch (cause) {
        error(moduleId, "run-failed", (cause as Error).message.split("\n")[0] ?? "unknown error");
        return;
    }

    if (lineCount === 0) {
        return;
    }

    const stats = checkFrames(moduleId, frames, lineCount);

    // Rule 7: a swap animation must point at some line other than the setup line.
    const highlightsMoreThanSetup = [...stats.referenced].some((line) => line !== 0);
    if (mod.visualType === "array" && stats.sawSwapPair && !highlightsMoreThanSetup) {
        warn(moduleId, "swap-line-static", "swaps are animated but every frame highlights line 0");
    }
};

for (const meta of MANIFEST) {
    await checkModule(meta.id, LOADERS[meta.id]);
}

const errors = findings.filter((finding) => finding.severity === "error").length;
const warnings = findings.length - errors;
const strict = process.argv.includes("--strict");

console.log(`Modules checked: ${MANIFEST.length}`);
console.log(`Errors:   ${errors}`);
console.log(`Warnings: ${warnings}`);

const byRule = new Map<string, number>();
for (const finding of findings) {
    const key = `${finding.severity} ${finding.rule}`;
    byRule.set(key, (byRule.get(key) ?? 0) + 1);
}
for (const [rule, count] of [...byRule].sort((a, b) => a[0].localeCompare(b[0]))) {
    console.log(`  ${rule}: ${count}`);
}

const ordered = [...findings].sort(
    (a, b) =>
        a.moduleId.localeCompare(b.moduleId) ||
        a.severity.localeCompare(b.severity) ||
        a.rule.localeCompare(b.rule),
);
for (const finding of ordered.slice(0, PRINT_LIMIT)) {
    console.log(`[${finding.severity}] ${finding.moduleId} (${finding.rule}): ${finding.message}`);
}
if (ordered.length > PRINT_LIMIT) {
    console.log(`... ${ordered.length - PRINT_LIMIT} more findings not shown`);
}

process.exit(errors > 0 || (strict && warnings > 0) ? 1 : 0);
