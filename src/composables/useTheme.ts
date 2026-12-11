/**
 * useTheme.ts – Theme preference shared across the application.
 *
 * The chosen theme is persisted in localStorage. On a first visit the system
 * preferences for contrast and color scheme decide, and later changes are
 * followed whenever the preference is System or unset. Applying a
 * theme sets `data-theme` on <html>, updates the CSS `color-scheme` property so
 * native controls match, and refreshes the theme-color meta tag.
 */

import { computed, ref, watch } from "vue";

export type ThemeName = "light" | "dark" | "contrast";
export type ThemePreference = ThemeName | "system";

const STORAGE_KEY = "algoviz-theme";
const NEXT: Record<ThemePreference, ThemePreference> = {
    light: "dark",
    dark: "contrast",
    contrast: "system",
    system: "light",
};

/** Browser chrome color per theme, mirrored by the pre-paint script in index.html. */
const THEME_COLORS: Record<ThemeName, string> = {
    light: "#ffffff",
    dark: "#0f172a",
    contrast: "#000000",
};

/** Read a stored value without letting a blocked storage API break the app. */
function storedValue(): ThemePreference | null {
    try {
        const saved = typeof localStorage === "undefined" ? null : localStorage.getItem(STORAGE_KEY);
        return saved === "light" || saved === "dark" || saved === "contrast" || saved === "system"
            ? saved
            : null;
    } catch {
        return null;
    }
}

/** Persist a value; storage failure only means the choice is session-local. */
function persist(value: ThemePreference): void {
    try {
        if (typeof localStorage !== "undefined") {
            localStorage.setItem(STORAGE_KEY, value);
        }
    } catch {
        // Storage can be disabled in private browsing; the theme still applies.
    }
}

const darkPreference = typeof window === "undefined"
    ? undefined
    : window.matchMedia?.("(prefers-color-scheme: dark)");
const contrastPreference = typeof window === "undefined"
    ? undefined
    : window.matchMedia?.("(prefers-contrast: more)");

function readSystemTheme(): ThemeName {
    if (contrastPreference?.matches) return "contrast";
    return darkPreference?.matches ? "dark" : "light";
}

const systemTheme = ref<ThemeName>(readSystemTheme());
const preference = ref(storedValue());
const theme = computed(() =>
    preference.value === null || preference.value === "system" ? systemTheme.value : preference.value,
);
const nextTheme = computed(() => NEXT[preference.value ?? theme.value]);

/** Push the current theme into the document. */
function apply(value: ThemeName): void {
    if (typeof document === "undefined") {
        return;
    }
    const root = document.documentElement;
    root.dataset.theme = value;
    root.style.colorScheme = value === "light" ? "light" : "dark";
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (meta) {
        meta.content = THEME_COLORS[value];
    }
}

watch(theme, apply, { immediate: true });

function updateSystemTheme(): void {
    systemTheme.value = readSystemTheme();
}

darkPreference?.addEventListener("change", updateSystemTheme);
contrastPreference?.addEventListener("change", updateSystemTheme);

export function useTheme() {
    function setTheme(value: ThemePreference): void {
        preference.value = value;
        persist(value);
    }

    function toggleTheme(): void {
        setTheme(nextTheme.value);
    }

    return { theme, nextTheme, setTheme, toggleTheme };
}
