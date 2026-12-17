/**
 * vfs-path-resolution.ts - Virtual File System Path Resolution
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Turning a path like /home/user/latest/../docs/./report.txt into an inode is a
 * small interpreter over a component queue. Starting from the root or the
 * current working directory, it consumes one component at a time: empty
 * components and "." are dropped, ".." pops a directory, and a normal name is
 * appended. When the name is a symbolic link its target is spliced onto the
 * front of the queue, so links can point forward, backward, or at each other.
 * A link counter bounds the expansion so a cycle terminates with an error
 * instead of looping forever.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k) for k components after link expansion
 *   Space: O(k) for the component queue and the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows 0..11 show the first components of the pending queue.
 *   - A trailing row shows the current directory, the link count, and the
 *     final entry type.
 *   - The component being processed is YELLOW (comparing); queued ones IDLE;
 *     a spliced symlink target is PINK (pivot).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    cwd?: string;
    path?: string;
    entries?: Record<string, string>;
    symlinks?: Record<string, string>;
    maxLinks?: number;
}

const DEFAULT_ENTRIES: Record<string, string> = {
    "/": "dir",
    "/home": "dir",
    "/home/user": "dir",
    "/home/user/docs": "dir",
    "/home/user/projects": "dir",
    "/home/user/docs/report.txt": "file",
};

const DEFAULT_SYMLINKS: Record<string, string> = {
    "/home/user/latest": "/home/user/projects",
};

const DEFAULTS = {
    cwd: "/home/user",
    path: "/home/user//latest/../docs/./report.txt",
    maxLinks: 8,
};

const ROWS = 12;

function normalize(input: unknown): Required<Task> {
    const task = (input as Task | null) ?? {};
    const text = (value: unknown, fallback: string): string =>
        typeof value === "string" && value.length > 0 ? value : fallback;
    const table = (value: unknown, fallback: Record<string, string>): Record<string, string> => {
        if (!value || typeof value !== "object") return { ...fallback };
        const result: Record<string, string> = {};
        for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
            if (typeof entry === "string") result[key] = entry;
        }
        return Object.keys(result).length > 0 ? result : { ...fallback };
    };
    return {
        cwd: text(task.cwd, DEFAULTS.cwd),
        path: text(task.path, DEFAULTS.path),
        entries: table(task.entries, DEFAULT_ENTRIES),
        symlinks: table(task.symlinks, DEFAULT_SYMLINKS),
        maxLinks: Number.isFinite(task.maxLinks)
            ? Math.max(1, Math.min(32, Math.floor(Number(task.maxLinks))))
            : DEFAULTS.maxLinks,
    };
}

function parent(path: string): string {
    if (path === "/") return "/";
    const cut = path.lastIndexOf("/");
    return cut <= 0 ? "/" : path.slice(0, cut);
}

function join(directory: string, name: string): string {
    return directory === "/" ? `/${name}` : `${directory}/${name}`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = normalize(input);
    const { cwd, entries, symlinks, maxLinks } = task;
    const absolute = task.path.startsWith("/");
    let current = absolute ? "/" : cwd;
    let remaining = task.path.split("/").filter((part) => part.length > 0 || !absolute);
    let links = 0;
    let focus = "";
    let spliced = false;
    let error = false;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let slot = 0; slot < ROWS; slot += 1) {
            const name = remaining[slot];
            let state: EntityState = "idle";
            if (slot === 0 && name !== undefined) state = spliced ? "pivot" : "comparing";
            else if (name !== undefined) state = "unvisited";
            entities.push({
                id: `slot-${slot}`,
                type: "cell",
                label: name ?? "",
                value: name ?? "",
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: slot, col: 0 },
            });
        }
        entities.push({
            id: "status-current",
            type: "cell",
            label: `cwd ${current}`,
            value: current,
            state: "sorted",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: ROWS, col: 0 },
        });
        entities.push({
            id: "status-links",
            type: "cell",
            label: `links ${links}/${maxLinks}`,
            value: links,
            state: links > 0 ? "highlight" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: ROWS, col: 1 },
        });
        entities.push({
            id: "status-result",
            type: "cell",
            label: error
                ? "too many links"
                : entries[current]
                  ? `${current} (${entries[current]})`
                  : `${current} (missing)`,
            value: current,
            state: error ? "error" : entries[current] ? "sorted" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: ROWS, col: 2 },
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                current,
                remaining: remaining.slice(),
                links,
                maxLinks,
                focus,
                spliced,
                resolved: error ? null : current,
                entry: error ? "error" : (entries[current] ?? "missing"),
                error,
                ...extra,
            },
        };
    };

    yield frame(
        `Resolve "${task.path}" from "${cwd}" using ${Object.keys(symlinks).length} symlink(s).`,
        0,
    );
    current = absolute ? "/" : cwd;
    yield frame(`The path is ${absolute ? "absolute" : "relative"}, so current = ${current}.`, 1);
    yield frame(`Queue ${remaining.length} component(s): ${remaining.join(", ")}.`, 2);

    let guard = 0;
    while (remaining.length > 0 && guard < 256) {
        guard += 1;
        spliced = false;
        yield frame(`${remaining.length} component(s) left; enter the loop.`, 3);
        const component = remaining.shift() as string;
        focus = component;
        yield frame(`Take component "${component}".`, 3);
        if (component === "" || component === ".") {
            yield frame(`"${component}" is empty or ".", so nothing changes.`, 3);
            continue;
        }
        if (component === "..") {
            current = parent(current);
            yield frame(`".." moves up to ${current}.`, 3);
            continue;
        }
        const next = join(current, component);
        yield frame(`Candidate path is ${next}.`, 4);
        const target = symlinks[next];
        if (target !== undefined) {
            links += 1;
            if (links > maxLinks) {
                error = true;
                yield frame(
                    `Following ${next} would exceed ${maxLinks} link(s); stop with an error.`,
                    5,
                );
                break;
            }
            const parts = target.split("/").filter((part) => part.length > 0);
            if (target.startsWith("/")) current = "/";
            remaining = [...parts, ...remaining];
            spliced = true;
            yield frame(
                `Symlink ${next} -> ${target}; splice the target onto the queue (link ${links}).`,
                5,
            );
            continue;
        }
        current = next;
        yield frame(`No symlink at ${next}; current becomes ${current}.`, 6);
    }

    const entry = error ? "error" : (entries[current] ?? "missing");
    yield frame(`Done: ${current} is a ${entry}.`, 7, { entry });
}

const module: AlgorithmModule = {
    id: "vfs-path-resolution",
    name: "VFS Path Resolution",
    category: "operating-systems",
    complexity: { time: "O(k)", space: "O(k)" },
    defaultInput: { ...DEFAULTS, entries: DEFAULT_ENTRIES, symlinks: DEFAULT_SYMLINKS },
    visualType: "grid",
    run,
    pseudocode: [
        "input: cwd, path, the directory tree, the symlink table, and a link bound",
        'current <- \\"/\\" if the path is absolute, otherwise cwd',
        "remaining <- the path components in order",
        'while remaining is not empty;   c <- pop the next component;   if c is empty or \\".\\", continue;   if c is \\"..\\", current <- parent(current)',
        "  else next <- current / c",
        "    if next is a symlink within the link bound, prepend its target and continue",
        "    current <- next",
        "done: return the entry at current (directory, file, or not found)",
    ],
    education: {
        intuition:
            "A path is just a tiny program: each component is an instruction that moves a cursor through the directory tree. Dot does nothing, dot-dot climbs one level, and a name descends into it. A symbolic link is a jump that rewrites the remaining program, which is why /a/link/../b can land somewhere surprising when link points elsewhere. The link budget is the interrupt that stops a jump loop.",
        invariants: [
            "current is always an absolute, slash-normalized directory path.",
            "Every component consumed from the queue has been applied to current exactly once.",
            "The link counter never exceeds the bound; if it would, resolution stops with an error.",
            "Climbing above the root leaves current at the root.",
        ],
        correctness:
            "Process the queue in order, maintaining that current is the directory reached by applying the already-consumed components to the starting point. Skipping empty and dot components leaves the directory unchanged, dot-dot replaces current by its parent, and a normal name descends by one. A symlink is correct to expand because the kernel resolves the link in place: replacing it with its target components preserves the meaning of every later component, including dot-dot, which must apply to the target's directory. Since each expansion consumes at least one queue entry and the budget is finite, a cyclic link table terminates by hitting the bound and reporting an error. When the queue empties, current is the fully resolved path.",
        complexityRationale:
            "Each loop iteration consumes one component, and a symlink expansion prepends a bounded target while also consuming the link that triggered it. With the link budget L and k original components the total work is O(k + sum of target lengths), linear in the expanded path. The queue and the per-frame snapshot are linear in the same size.",
        uses: [
            "Implementing open and stat in an operating system kernel",
            "Sandboxing and chroot-style path containment checks",
            "Resolving includes and imports in build tools",
            "Auditing symlink escapes in file-serving applications",
        ],
        references: [
            "A. Silberschatz, P. Galvin, G. Gagne, Operating Systems Concepts, chapter on file systems",
            "IEEE Std 1003.1 (POSIX), pathname resolution",
            "The Linux Programming Interface, M. Kerrisk, chapter 18 on directories and links",
        ],
        workedExample:
            "Resolving /home/user//latest/../docs/./report.txt from /home/user: latest is a link to /home/user/projects, so the queue becomes projects, .., docs, ., report.txt with current reset to /. After descending into projects and popping back with dot-dot, current is /home/user, then docs, then the final report.txt resolves to the file /home/user/docs/report.txt.",
    },
};

export default module;
