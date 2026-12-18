/**
 * overlayfs-copy-up.ts - Union-File-System Lookup, Copy-Up, and Whiteouts
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An overlay file system stacks a read-only lower tree under a writable upper
 * tree and presents one merged view. Reads fall through to the lower layer,
 * but a write to a lower file must first copy it into the upper layer while
 * leaving the original untouched. Deleting a lower entry cannot remove it, so
 * the upper layer records a whiteout that hides it during lookup. Directories
 * merge their children from both layers unless a whiteout hides a child. This
 * module simulates those rules over a short operation sequence.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 *   Time:  O(P * D) for P paths and D operations
 *   Space: O(P) for the two layer maps and the merged view
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Row zero is the lower layer, row one the upper layer, row two the merged view.
 *   - A whiteout shows as "wh" and hides the lower cell beneath it.
 *   - Copied-up files are yellow; the final merged view is green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type UpperEntry = { type: "file"; content: string } | { type: "whiteout" } | { type: "dir" };

export interface OverlayStep {
    op: "lookup" | "list" | "write" | "delete" | "mkdir" | "rename";
    path?: string;
    to?: string;
    content?: string;
}

export interface OverlayEvent {
    kind:
        | "setup"
        | "lookup"
        | "merge"
        | "copy-up"
        | "write"
        | "delete"
        | "mkdir"
        | "rename"
        | "done";
    line: number;
    message: string;
    snapshot: {
        lower: Record<string, string>;
        upper: Record<string, string>;
        merged: Record<string, string>;
    };
}

export interface OverlayResult {
    lower: Record<string, string>;
    upper: Record<string, string>;
    merged: Record<string, string>;
    copyUps: number;
    whiteouts: number;
    events: OverlayEvent[];
}

const DEFAULT_LOWER: Record<string, string> = {
    "/a/f1": "alpha",
    "/a/f2": "beta",
    "/b/f3": "gamma",
};

const DEFAULT_DIRS = ["/a", "/b"];

const DEFAULT_STEPS: OverlayStep[] = [
    { op: "lookup", path: "/a/f1" },
    { op: "lookup", path: "/a" },
    { op: "write", path: "/a/f1", content: "X" },
    { op: "delete", path: "/a/f2" },
    { op: "lookup", path: "/a/f2" },
    { op: "list", path: "/a" },
    { op: "mkdir", path: "/b/sub" },
    { op: "rename", path: "/b/f3", to: "/b/f4" },
];

function parentOf(path: string): string {
    const index = path.lastIndexOf("/");
    return index <= 0 ? "/" : path.slice(0, index);
}

function ancestors(path: string): string[] {
    const result: string[] = [path];
    let current = path;
    while (current !== "/") {
        current = parentOf(current);
        result.push(current);
    }
    return result;
}

function hasLowerDir(lower: Record<string, string>, dirs: Set<string>, path: string): boolean {
    if (dirs.has(path)) return true;
    return Object.keys(lower).some((file) => file.startsWith(`${path}/`));
}

/** Resolve one path through the upper layer first, then the lower layer. */
function resolve(
    path: string,
    lower: Record<string, string>,
    upper: Map<string, UpperEntry>,
    dirs: Set<string>,
): { value: string; hidden: boolean } {
    for (const ancestor of ancestors(path)) {
        const entry = upper.get(ancestor);
        if (entry?.type === "whiteout") return { value: "", hidden: true };
        if (ancestor !== path && entry?.type === "file") return { value: "", hidden: true };
    }
    const direct = upper.get(path);
    if (direct?.type === "file") return { value: direct.content, hidden: false };
    if (direct?.type === "dir") return { value: "dir", hidden: false };
    if (lower[path] !== undefined) return { value: lower[path]!, hidden: false };
    if (hasLowerDir(lower, dirs, path)) return { value: "dir", hidden: false };
    return { value: "", hidden: false };
}

/** Build the merged view of every path known to either layer. */
function mergedView(
    lower: Record<string, string>,
    upper: Map<string, UpperEntry>,
    dirs: Set<string>,
): Record<string, string> {
    const paths = new Set<string>([...Object.keys(lower), ...dirs, ...upper.keys()]);
    for (const path of [...paths]) {
        for (const ancestor of ancestors(path)) paths.add(ancestor);
    }
    const merged: Record<string, string> = {};
    for (const path of [...paths].sort()) {
        if (path === "/") continue;
        const { value, hidden } = resolve(path, lower, upper, dirs);
        if (!hidden && value !== "") merged[path] = value;
    }
    return merged;
}

function snapshot(
    lower: Record<string, string>,
    upper: Map<string, UpperEntry>,
    dirs: Set<string>,
): OverlayEvent["snapshot"] {
    const upperRecord: Record<string, string> = {};
    for (const [path, entry] of upper) {
        upperRecord[path] =
            entry.type === "file" ? entry.content : entry.type === "dir" ? "dir" : "wh";
    }
    return { lower: { ...lower }, upper: upperRecord, merged: mergedView(lower, upper, dirs) };
}

/** Apply the operation sequence to the two layers and record every event. */
export function runOverlay(input: { steps?: OverlayStep[] } = {}): OverlayResult {
    const lower: Record<string, string> = { ...DEFAULT_LOWER };
    const dirs = new Set<string>(DEFAULT_DIRS);
    const upper = new Map<string, UpperEntry>();
    const steps =
        Array.isArray(input.steps) && input.steps.length > 0 ? input.steps : DEFAULT_STEPS;
    const events: OverlayEvent[] = [];
    let copyUps = 0;
    let whiteouts = 0;

    const emit = (kind: OverlayEvent["kind"], line: number, message: string): void => {
        events.push({ kind, line, message, snapshot: snapshot(lower, upper, dirs) });
    };

    emit(
        "setup",
        0,
        `Lower layer has ${Object.keys(lower).length} file(s); the upper layer starts empty.`,
    );

    for (const step of steps) {
        const path = typeof step.path === "string" ? step.path : "";
        if (path === "") continue;
        if (step.op === "lookup") {
            const { value, hidden } = resolve(path, lower, upper, dirs);
            emit(
                "lookup",
                hidden ? 2 : 1,
                hidden
                    ? `Lookup ${path}: a whiteout in the upper layer hides the lower entry.`
                    : `Lookup ${path}: ${value === "" ? "not found" : value === "dir" ? "merged directory" : `found ${value}`}.`,
            );
        } else if (step.op === "list") {
            const merged = mergedView(lower, upper, dirs);
            const children = Object.keys(merged).filter(
                (candidate) => parentOf(candidate) === path,
            );
            emit(
                "merge",
                3,
                `List ${path}: merged children ${children.length === 0 ? "(none)" : children.join(", ")}.`,
            );
        } else if (step.op === "write") {
            const existing = upper.get(path);
            if (existing?.type === "dir") {
                emit("write", 5, `Write ${path}: rejected because it is a directory.`);
                continue;
            }
            if (!existing && lower[path] !== undefined) {
                upper.set(path, { type: "file", content: lower[path]! });
                copyUps += 1;
                emit(
                    "copy-up",
                    4,
                    `Write ${path}: copy the lower file "${lower[path]}" into the upper layer first.`,
                );
            }
            upper.set(path, { type: "file", content: step.content ?? "X" });
            emit(
                "write",
                5,
                `Write ${path}: upper copy now holds "${step.content ?? "X"}"; the lower original is unchanged.`,
            );
        } else if (step.op === "delete") {
            const existsLower = lower[path] !== undefined || hasLowerDir(lower, dirs, path);
            const existsUpper = upper.has(path);
            if (existsUpper && !existsLower) {
                upper.delete(path);
                emit("delete", 6, `Delete ${path}: remove the upper-only entry.`);
            } else if (existsLower) {
                upper.set(path, { type: "whiteout" });
                whiteouts += 1;
                emit("delete", 6, `Delete ${path}: record a whiteout in the upper layer.`);
            } else {
                emit("delete", 6, `Delete ${path}: nothing to remove.`);
            }
        } else if (step.op === "mkdir") {
            upper.set(path, { type: "dir" });
            emit(
                "mkdir",
                8,
                `Create directory ${path} in the upper layer; lower children still merge through.`,
            );
        } else if (step.op === "rename") {
            const to = typeof step.to === "string" ? step.to : `${path}.moved`;
            const entry = upper.get(path);
            const lowerContent = lower[path];
            if (entry?.type === "dir" || (entry === undefined && hasLowerDir(lower, dirs, path))) {
                emit(
                    "rename",
                    7,
                    `Rename ${path}: directories need redirect handling, which this toy does not model.`,
                );
                continue;
            }
            if (entry?.type === "file") {
                upper.delete(path);
                upper.set(to, { type: "file", content: entry.content });
            } else if (lowerContent !== undefined) {
                upper.set(to, { type: "file", content: lowerContent });
                copyUps += 1;
            }
            if (lowerContent !== undefined || entry !== undefined) {
                upper.set(path, { type: "whiteout" });
                whiteouts += 1;
            }
            emit(
                "rename",
                7,
                `Rename ${path} to ${to}: copy up if needed, whiteout the old path, and place the new entry.`,
            );
        }
    }

    emit(
        "done",
        9,
        `Done: ${copyUps} copy-up(s), ${whiteouts} whiteout(s), ${Object.keys(mergedView(lower, upper, dirs)).length} visible path(s).`,
    );
    return {
        lower: { ...lower },
        upper: Object.fromEntries(
            [...upper].map(([path, entry]) => [
                path,
                entry.type === "file" ? entry.content : entry.type === "whiteout" ? "wh" : "dir",
            ]),
        ),
        merged: mergedView(lower, upper, dirs),
        copyUps,
        whiteouts,
        events,
    };
}

function makeEntities(event: OverlayEvent, universe: string[]): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const rows: Array<[string, Record<string, string>]> = [
        ["lower", event.snapshot.lower],
        ["upper", event.snapshot.upper],
        ["merged", event.snapshot.merged],
    ];
    rows.forEach(([layer, record], row) => {
        universe.forEach((path, col) => {
            const value = record[path] ?? "";
            const label =
                value === "" ? "-" : value === "dir" ? "dir" : value === "wh" ? "wh" : value;
            let state: EntityState = "idle";
            if (label === "wh") state = "error";
            else if (label !== "-")
                state = row === 2 ? "sorted" : row === 1 ? "comparing" : "visited";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label,
                value: label,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, layer, path },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { steps?: OverlayStep[] } | null) ?? {};
    const result = runOverlay(task);
    const universe = [
        ...new Set([
            ...Object.keys(result.lower),
            ...Object.keys(result.upper),
            ...Object.keys(result.merged),
        ]),
    ].sort();
    const base = {
        universe,
        lower: result.lower,
        upper: result.upper,
        merged: result.merged,
        copyUps: 0,
        whiteouts: 0,
        rows: 3,
        cols: universe.length,
    };
    let step = 0;
    let copyUps = 0;
    for (const event of result.events) {
        if (event.kind === "copy-up") copyUps += 1;
        const whiteouts = Object.values(event.snapshot.upper).filter(
            (value) => value === "wh",
        ).length;
        yield {
            stepNumber: step,
            entities: makeEntities(event, universe),
            edges: [],
            description: event.message,
            codeLineNumber: event.line,
            layout: "grid",
            meta: {
                ...base,
                event: event.kind,
                copyUps,
                whiteouts,
                ...(event.kind === "done"
                    ? { done: true, copyUps: result.copyUps, whiteouts: result.whiteouts }
                    : {}),
            },
        };
        step += 1;
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Overlay file systems never modify the read-only lower layer. Reads walk the path in the upper layer first and fall through to the lower layer. A write to a lower file first copies it upward, so the change lands on a private copy. A delete writes a whiteout instead of erasing anything. Directories are merged from both layers, with whiteouts removing individual lower children.",
        invariants: [
            "The lower layer is never modified by any operation.",
            "A whiteout at a path or an ancestor hides every lower entry beneath it.",
            "A merged path resolves to the upper entry when one exists and to the lower entry otherwise.",
            "A copied-up file starts with exactly the lower content before the write is applied.",
        ],
        correctness:
            "Each operation updates only the upper map, and the merged view is recomputed from both maps by the same resolution rule. Lookup checks ancestors for whiteouts before consulting the path itself, so a deleted lower file cannot reappear. Copy-up reads the lower content into the upper map before writing, which preserves the original and makes the write visible. Rename places the entry at the new path and leaves a whiteout at the old one, so exactly one visible path remains.",
        complexityRationale:
            "With P distinct paths and D operations, each snapshot resolves P paths and each resolution inspects at most the path's ancestors. The total is O(P * D) time and O(P) space for the layer maps and merged view.",
        uses: [
            "Container images and writable container layers",
            "Read-only root file systems with a writable overlay",
            "A teaching model for union mounts and whiteouts",
        ],
        references: [
            "Linux kernel documentation, Overlay Filesystem",
            "Brown, Union Mounts in 4.4BSD-Lite, 1995",
        ],
        workedExample:
            "The lower layer holds /a/f1 with content alpha. Writing X to /a/f1 first copies alpha into the upper layer, then replaces it with X, so the lower still holds alpha and the merged view shows X. Deleting /a/f2 writes a whiteout, and the next listing of /a omits f2 even though it remains in the lower layer.",
    },
    id: "overlayfs-copy-up",
    name: "OverlayFS Copy-Up and Whiteouts",
    category: "production-systems",
    complexity: { time: "O(P * D)", space: "O(P)" },
    defaultInput: { steps: DEFAULT_STEPS },
    visualType: "grid",
    run,
    pseudocode: [
        "read the operation sequence and the initial lower and upper trees",
        "resolve each path through the upper layer first, then the lower layer",
        "hide a lower entry when the upper layer holds a whiteout at its path",
        "merge directory listings, dropping lower children that are whiteouted",
        "on a write to a lower file, copy it up into the upper layer first",
        "apply the write to the upper copy and leave the lower original unchanged",
        "on a delete, create a whiteout in the upper layer",
        "on a rename, copy up the source, whiteout the old path, and place the new entry",
        "on a directory creation, mark the upper directory so lower children stay merged",
        "done: report the merged view and the count of copy-ups and whiteouts",
    ],
};

export default module;
