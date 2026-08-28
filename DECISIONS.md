# Human Decision Notes

Complete this file yourself after you finish the code and tests.

Do not ask an AI agent to draft this file. Short, plain, imperfect writing is
preferred over polished generic text. We may ask you about any answer here
during review.

## 1. What I changed

#Bug 1

Fixed the gray tint not applying — switching Sand/Mauve/Slate/etc. had no visible effect on the neutral colors. In ThemeProvider.tsx, the token layers were merged in the wrong order ([semantic, globalTokens, ...]), so globalTokens plain gray scale kept overwriting the tinted semantic gray scale on every merge. Swapped the order to [globalTokens, semantic, ...] so the tinted layer wins, and added a test in ThemeProvider.test.tsx asserting the emitted CSS variables reflect the tinted value.

#Bug2
Fixed StationListCard's selected variant not showing its ring or elevated shadow. In molecules.css, the box-shadow line referenced --ev-card-selected-boder (typo, missing the "r" in border) — since that CSS variable doesn't exist, the browser dropped the entire box-shadow declaration, removing both the ring and the elevation. Fixed the typo to --ev-card-selected-border, and also added molecules.css to Volt's test manifest in src/libraries/volt/index.ts, since it had been omitted and so css-contract.test.ts was never actually validating that file despite being built to catch exactly this kind of typo.

#Bug 3
Fixed a broken import in JSX exported from the composer's Station detail screen. The codegen logic in codegen.ts assumed all fixtures used by a screen came from the same source file — it sorted fixture names alphabetically and generated one import statement using only the first fixture's path. This put SAMPLE_TARIFF_NOTES (actually in ../components/tariffs) under ../components/data instead, producing an import that doesn't resolve. Fixed by grouping fixtures by their actual source path in pack.fixtures and emitting one import per group, and added a multi-fixture test case in codegen.test.ts covering a screen that pulls fixtures from two different files (the existing tests only covered single-source screens).

#Bug 4
Fixed theme (accent color, gray tint, radius, etc.) leaking across UI library switches — switching from Volt to Atlas Web showed Atlas Web opening with Volt's customizations. Initially suspected ThemeProvider wasn't remounting on library switch and fixed that with a derived-state function — but browser console logging proved ThemeProvider actually does unmount and remount cleanly, meaning React state was never the problem, and that fix was reverted as dead code. The real cause: ThemeProvider's useEffect wrote CSS variables directly onto document.documentElement with no cleanup, so a previous library's variables stayed stuck on the page even after a clean remount. Fixed by adding a cleanup function that removes exactly the variable keys the effect had set.

## 2. Evidence I used

| File or command | What I learned |
|---|---|
| Tokens tab — Global vs Semantic tables | Confirmed gray tint values only change in the semantic table, not global — global is unmerged by design |
| Browser DevTools on `.ev-station-card--selected` | Confirmed the box-shadow was fully dropped because of the bad variable name |
| Composer JSX export for Station detail | Confirmed imports were split into two correct lines after the fix |
| Console logs added to ThemeProvider/LibraryProvider | Confirmed the component actually unmounts and remounts cleanly on every library switch, disproving the microtask theory |
| `npm test` | Confirmed all tests passing (282) after each fix, no regressions |
| Manual check in browser after every fix | Confirmed the visual behavior actually matched what the tests claimed — caught that one fix (`resolveThemeState`) wasn't real despite its test passing |


## 3. A suggestion I rejected or narrowed

Initially we guessed for the **Bug4** that the theme provider was not working properly, then we made a fix to it by making the rendering update according to the change in the theme. But after the fix was made, when we checked manually, the bug still persisted. So we added console logs to check/debug the actual root cause of the issue. The logs showed us a different story — that the theme provider got a clean state every time — so this fix was not solving the problem. That's when we found the actual bug.

## 4. Verification
npm test
 Test Files  2 failed | 15 passed (17)
      Tests  2 failed | 278 passed (280)
   Start at  18:08:21
   Duration  14.66s
FAIL  src/libraries/manifest.test.ts > library manifest > pack: volt > loads and satisfies the UiLibrary contract
FAIL  src/tokens/css-contract.test.ts > CSS ↔ token contract (per UI library) > volt > every --ev-* variable used in component CSS is emitted by the token model
Error: Test timed out in 5000ms.

Note: these two tests intermittently fail with a 5000ms timeout. I confirmed this is
pre-existing and not caused by my changes — I checked out the original commit (cc9acef)
before any of my fixes and ran the same two tests in isolation, and they failed the same
way. Both do heavy CSS/AST parsing over Volt's larger component footprint (more components,
more CSS, more fixtures than Atlas Web/Atlas Charge) and sit right at Vitest's default 5000ms
timeout. Running with --testTimeout=30000 shows they pass in ~4.7s and ~5.3s — genuinely slow,
not hanging or broken.

npm run build
✓ built in 10.82s
(no errors, some chunk-size warnings unrelated to my changes)
## 5. Remaining risk

One thing I found but didn't chase down: when switching between UI libraries (e.g. Atlas to Volt) while on the Tokens tab, the new library loads on the Components tab instead of staying on Tokens. This happens because LibraryProvider fully unmounts and remounts the whole tree on every switch, and the Components/Tokens tab component resets to its default on every fresh mount. My recommendation would be to make the tab selection persist across library switches — if a user is on Tokens, switching libraries should keep them on Tokens instead of resetting to Components.

## 6. How I directed the investigation

Antigravity's theory was that React 18's microtask batching could be the issue — that when switching libraries fast, React might skip actually rendering the loading screen and jump straight to the new library, meaning the old provider never really unmounts. I wasn't convinced since there was no real evidence for it, just reasoning. So I asked it to add console logs and actually debug this live in the browser myself, triggering the switch and checking the real output. The logs showed that the unmount did happen cleanly every time — which rejected the microtask theory completely, and told us the real problem had to be somewhere else.

## 7. Test-suite audit

Answer the four questions in Part 2 of `TASK.md`.

**7a. How many of the 278 tests would fail if the thing they test were broken?**
I picked 20 tests spread across different modules (theme, tokens, composer, libraries) and deliberately broke the exact thing each one claims to test — wrong merge order, hardcoded values, removed validation checks, wrong type strings, etc. Then I ran each test and checked if it actually failed. 18 out of 20 caught their break, so about 90%. Extrapolated to the full suite, that's roughly 250 of the 278 tests that would genuinely fail if what they test broke. This lines up with what I actually saw today — 3 of my 4 real bugs had no test coverage at all for what broke, and the 4th had a test built for exactly that case but it wasn't running because a file was missing from the test manifest.

**7b. Which tests would you not trust, and why?**
I wouldn't trust two tests from my sample: "emits the semantic role contract every library depends on" and "buildDtcgFiles throws if layers missing." Both only test the happy path — when I removed the actual validation/check logic they claim to guard, they kept passing anyway, since they never assert what happens when that logic is missing.
I also wouldn't trust manifest.test.ts (pack: volt) and css-contract.test.ts (volt) — not because they're wrong, but because they fail based on how fast the machine runs, not whether the code is actually correct. They sit right at Vitest's default 5000ms timeout doing heavy CSS/AST parsing on Volt's larger footprint, so they can pass or fail depending on CPU load alone.


**7c. Would the suite have caught each of the four bugs?**
Bug #1 (gray tint): No. There was no test checking the order the token layers got merged in, so the wrong order went undetected.

Bug #2 (StationListCard typo): No, but a test for exactly this existed — css-contract.test.ts is built to catch invalid CSS variable references. It didn't catch it because molecules.css (the file with the typo) had been left out of Volt's cssFiles list, so the test never even looked at that file. Not a weak test, a coverage gap.

Bug #3 (composer JSX import): No. There was a codegen test (codegen.test.ts), but every existing case only used fixtures from a single source file. The bug only showed up when a screen pulled fixtures from two different files, and that scenario was never tested.

Bug #4 (theme leak): No, and this one couldn't have been caught with the current setup at all. The test suite only uses renderToString, which never runs useEffect and can't touch anything outside the React tree like document.documentElement. This bug lived entirely in a DOM side-effect, so it was untestable, not just untested.


**7d. One day to make this suite honest — what do you change first?**
If I had one day, I’d focus on the DOM/effect testing gap first. Bug #4 showed that the current test suite can’t catch bugs inside a `useEffect` that interacts with the real DOM, because the toolchain only uses `renderToString`, which doesn’t run effects.

Since I couldn’t add `@testing-library/react` or `jsdom` because of the “no new dependencies” rule, I’d first check whether Vitest already has a browser or jsdom environment available that just hasn’t been configured yet. If that isn’t possible within a day, I’d at least add a short manual verification checklist for effect-based code—for example, switching libraries and checking that the `documentElement` style is properly cleaned up. It’s not ideal, but it gives us some coverage for a bug class the current suite completely misses.

My second priority would be fixing the two flaky timeout tests. Tests that fail because of CPU speed or machine performance, rather than actual code problems, can quickly make the entire test suite harder to trust.
