// Vitest runs in Node outside React. Only tests replace Next's server-only marker.
// Application bundling still uses the real package to reject client imports.
export {};
