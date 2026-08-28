fix: clean up stale theme CSS variables left on documentElement across library switches

Root cause: ThemeProvider's theme-application useEffect wrote CSS custom properties directly
onto document.documentElement (outside the React tree) but had no cleanup function. When
switching UI libraries, LibraryProvider unmounts and remounts the entire tree with a fresh
ThemeProvider instance — React's internal state is correctly isolated per library — but the
DOM-level CSS variables from the previous library were never removed. The new library's effect
only overwrote variables it explicitly defined, so any variable the old library set that the
new library didn't touch remained stuck on <html>, visually bleeding the old library's theme
into the new one despite clean React state underneath.

Two earlier theories were investigated and ruled out with real evidence before finding this:
1. Initially suspected ThemeProvider was not unmounting on library switch (same component
   instance reused, stale useState). Added a derived-state-on-render fix (resolveThemeState) and
   a passing test for it — but console instrumentation of the real running app proved
   ThemeProvider actually does unmount and remount on every switch, meaning that fix was
   never executing in practice (a passing test had validated a scenario, prop change without
   unmount, that doesn't occur in the live app). Reverted that fix and its test entirely.
2. Also considered a React 18 microtask-batching theory for why the unmount might not commit;
   also disproven by live console output showing the loading gate rendering and a full clean
   unmount/remount cycle.

Fix: added a cleanup function to the theme-application effect that removes exactly the CSS
variable keys it set (from emitted.base and the active light/dark set), not a blanket
removeAttribute, so no unrelated inline styles on documentElement are affected.

Verified manually in both playground and composer: per-library visual isolation, restoration
of prior customizations on switching back, and confirmed the (pre-existing, out-of-scope)
tab-reset behavior when switching libraries is unrelated to this fix and not part of the
reported bug's acceptance criteria.
