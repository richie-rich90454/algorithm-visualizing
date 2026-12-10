/**
 * unified-diff-patch.ts - Apply a Unified Diff.
 *
 * A unified diff is a compact description of how to turn a base text into a
 * target text. It starts with file headers, then one or more hunks. Each hunk
 * header names the first old and new line it touches plus their counts; the
 * body holds context lines (unchanged), deletions, and insertions. Applying
 * the patch means walking the base text in step with the hunks, copying
 * context, dropping deleted lines, and emitting inserted ones.
 *
 *   Time:  O(n + m) for n base lines and m patch lines
 *   Space: O(n + m) for the output and the parsed lines
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

const MAX_FRAMES = 120;

function linesOf(text: string): string[] {
    return text === "" ? [] : text.split("\n");
}

interface FrameSpec {
    codeLine: number;
    description: string;
    patchLine: number;
    extra: Record<string, number | string | boolean>;
    showResult?: boolean;
}

interface ApplyOutcome {
    specs: FrameSpec[];
    result: string;
    applied: number;
    rejected: number;
    errorAt: number;
}

const HUNK = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

function applyPatch(baseText: string, patchText: string): ApplyOutcome {
    const base = linesOf(baseText);
    const patch = linesOf(patchText);
    const out: string[] = [];
    const specs: FrameSpec[] = [];
    let cursor = 0;
    let applied = 0;
    let rejected = 0;
    let errorAt = -1;
    let i = 0;

    const record = (
        codeLine: number,
        description: string,
        patchLine: number,
        extra: Record<string, number | string | boolean> = {},
    ): void => {
        if (specs.length < MAX_FRAMES) {
            specs.push({ codeLine, description, patchLine, extra });
        }
    };

    record(0, `Apply a ${patch.length}-line patch to a ${base.length}-line base.`, 0, {
        baseLines: base.length,
        patchLines: patch.length,
    });

    while (i < patch.length) {
        const line = patch[i] as string;
        if (line.startsWith("--- ") || line.startsWith("+++ ")) {
            record(1, `File header: ${line}.`, i);
            i += 1;
            continue;
        }
        const header = HUNK.exec(line);
        if (header === null) {
            if (line === "\\ No newline at end of file") {
                i += 1;
                continue;
            }
            if (line === "") {
                i += 1;
                continue;
            }
            record(1, `Ignoring unrecognized line ${i + 1}: ${line}.`, i);
            i += 1;
            continue;
        }

        const oldStart = Number(header[1]);
        const oldCount = header[2] === undefined ? 1 : Number(header[2]);
        const newCount = header[4] === undefined ? 1 : Number(header[4]);
        record(
            2,
            `Hunk header at patch line ${i + 1}: old ${oldStart},${oldCount}; new ${newCount} lines.`,
            i,
            { oldStart, oldCount, newCount },
        );
        i += 1;

        const target = oldCount === 0 ? oldStart : oldStart - 1;
        if (target < cursor) {
            rejected += 1;
            errorAt = i;
            record(3, `Hunk starts at base line ${target + 1} but line ${cursor + 1} is next.`, i - 1);
            break;
        }
        while (cursor < target && cursor < base.length) {
            out.push(base[cursor] as string);
            cursor += 1;
        }
        if (cursor !== target) {
            rejected += 1;
            errorAt = i;
            record(3, `Base text ends before the hunk's start line ${target + 1}.`, i - 1);
            break;
        }
        record(3, `Base cursor aligned to line ${target + 1}; hunk body follows.`, i - 1);

        let oldLeft = oldCount;
        let newLeft = newCount;
        record(4, `Process ${oldCount} old and ${newCount} new lines in this hunk.`, i);
        while (i < patch.length && (oldLeft > 0 || newLeft > 0)) {
            const body = patch[i] as string;
            const text = body.slice(1);
            const tag = body.charAt(0);
            if (tag === " ") {
                if (base[cursor] !== text) {
                    rejected += 1;
                    errorAt = i;
                    record(5, `Context mismatch at patch line ${i + 1}: expected "${text}".`, i);
                    break;
                }
                out.push(text);
                cursor += 1;
                oldLeft -= 1;
                newLeft -= 1;
                record(5, `Context "${text}" matches and is copied.`, i);
            } else if (tag === "-") {
                if (base[cursor] !== text) {
                    rejected += 1;
                    errorAt = i;
                    record(6, `Delete mismatch at patch line ${i + 1}: expected "${text}".`, i);
                    break;
                }
                cursor += 1;
                oldLeft -= 1;
                record(6, `Delete "${text}".`, i);
            } else if (tag === "+") {
                out.push(text);
                newLeft -= 1;
                record(7, `Insert "${text}".`, i);
            } else if (body === "\\ No newline at end of file") {
                record(4, "Marker: the preceding line has no final newline.", i);
            } else {
                rejected += 1;
                errorAt = i;
                record(4, `Unexpected hunk line ${i + 1}.`, i);
                break;
            }
            i += 1;
        }
        if (errorAt >= 0) break;
        applied += 1;
        if (oldLeft > 0 || newLeft > 0) {
            rejected += 1;
            errorAt = i;
            record(4, "Hunk ended before its declared line counts were consumed.", i);
            break;
        }
    }

    if (errorAt < 0) {
        const remaining = base.length - cursor;
        while (cursor < base.length) {
            out.push(base[cursor] as string);
            cursor += 1;
        }
        record(8, `Append ${remaining} remaining base lines.`, patch.length, { remaining });
    }

    const result = out.join("\n");
    specs.push({
        codeLine: 9,
        description:
            errorAt < 0
                ? `Done: ${applied} hunk${applied === 1 ? "" : "s"} applied; the patched text has ${linesOf(result).length} lines.`
                : `Done with a rejection at patch line ${errorAt + 1}; ${applied} hunk applied.`,
        patchLine: -1,
        extra: { applied, rejected, errorAt },
        showResult: true,
    });
    return { specs, result, applied, rejected, errorAt };
}

function makeText(
    text: string,
    states: Map<number, EntityState> = new Map(),
    kind = "patch",
): VisualEntity[] {
    return makeCharacters(text, kind).map((entity) => {
        const index = Number(entity.metadata["index"]);
        return {
            ...entity,
            label: entity.label === "\n" ? "↵" : entity.label,
            state: states.get(index) ?? "idle",
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { base?: string; patch?: string } | null) ?? {};
    const baseText = typeof task.base === "string" ? task.base : "alpha\nbeta\ngamma\ndelta";
    const patchText =
        typeof task.patch === "string"
            ? task.patch
            : "--- a/notes\n+++ b/notes\n@@ -2,3 +2,4 @@\n beta\n-gamma\n+gamma!\n+epsilon\n delta";
    const outcome = applyPatch(baseText, patchText);
    const patchLines = linesOf(patchText);
    const starts: number[] = [];
    let offset = 0;
    for (const line of patchLines) {
        starts.push(offset);
        offset += line.length + 1;
    }

    let step = 0;
    for (const spec of outcome.specs) {
        let entities: VisualEntity[];
        if (spec.showResult === true) {
            const all = new Map<number, EntityState>();
            for (let k = 0; k < outcome.result.length; k += 1) all.set(k, "sorted");
            entities = makeText(outcome.result, all, "result");
        } else {
            const states = new Map<number, EntityState>();
            const start = starts[spec.patchLine] ?? 0;
            const length = patchLines[spec.patchLine]?.length ?? 0;
            for (let k = 0; k < start; k += 1) states.set(k, "sorted");
            for (let k = start; k < start + length; k += 1) states.set(k, "comparing");
            entities = makeText(patchText, states);
        }
        yield {
            stepNumber: step,
            entities,
            edges: [],
            description: spec.description,
            codeLineNumber: spec.codeLine,
            layout: "text",
            meta: {
                applied: outcome.applied,
                rejected: outcome.rejected,
                errorAt: outcome.errorAt,
                result: spec.showResult === true ? outcome.result : "",
                ...spec.extra,
            },
        };
        step += 1;
    }
}

const module: AlgorithmModule = {
    id: "unified-diff-patch",
    name: "Unified Diff Patch",
    category: "string",
    complexity: { time: "O(n + m)", space: "O(n + m)" },
    defaultInput: {
        base: "alpha\nbeta\ngamma\ndelta",
        patch: "--- a/notes\n+++ b/notes\n@@ -2,3 +2,4 @@\n beta\n-gamma\n+gamma!\n+epsilon\n delta",
    },
    visualType: "text",
    run,
    pseudocode: [
        "split the base and the patch into lines; set the base cursor to 0",
        "read the file header lines and skip them",
        "read a hunk header @@ -oldStart,oldCount +newStart,newCount @@",
        "copy base lines up to the hunk start; reject an overlapping or short base",
        "for each hunk body line, track the remaining old and new counts",
        "context ' ': require the base line to match, copy it, advance both sides",
        "deletion '-': require the base line to match, drop it, advance the old side",
        "insertion '+': emit the new line and advance the new side",
        "after the last hunk, append the remaining base lines",
        "done: report the patched text and the applied and rejected hunk counts",
    ],
    education: {
        intuition:
            "A patch is a recipe, not a whole file. Each hunk says where it lands in the old text and lists the lines there, marked as kept, removed, or added. Applying it is a merge walk: keep a cursor in the base, jump it to each hunk's start, verify every context and deletion against what is actually there, and write the new lines into the output as you go.",
        invariants: [
            "The base cursor always equals the old-side position promised by the current hunk.",
            "Every context and deletion line is compared before it is consumed.",
            "Lines outside the hunks are copied unchanged and in order.",
        ],
        correctness:
            "The hunk header gives the exact old-side interval the body describes, and the body's context and deletion lines must equal the base lines at the cursor. Copying the skipped prefix, consuming exactly the declared old lines, and emitting exactly the declared new lines therefore reconstructs the intended target. If any promised line differs, the patch does not apply to this base, and the algorithm stops instead of producing a silently corrupted file.",
        complexityRationale:
            "Each base line is copied at most once and each patch line is inspected at most once, so the work is linear in the total text size. The output, the base lines, and the patch lines each occupy linear space, giving O(n + m).",
        uses: [
            "Applying code review suggestions and pull request patches",
            "Distributing small updates instead of whole files",
            "Three-way merges and conflict resolution",
        ],
        references: [
            "GNU diffutils manual, Unified Format",
            "POSIX, patch utility specification",
            "MacKenzie, The diff command, 2002",
        ],
        workedExample:
            'Base alpha,beta,gamma,delta with hunk @@ -2,3 +2,4 @@ copies "alpha", then matches context beta, deletes gamma, inserts gamma! and epsilon, matches context delta. The result is alpha,beta,gamma!,epsilon,delta.',
    },
};

export default module;
