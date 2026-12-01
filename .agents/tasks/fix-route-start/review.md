# Review: fix-route-start

**Commit:** 5dacb06  
**File changed:** `src/screens/ARScreen.js` only (1 file, 18 ins / 23 del)

## Evidence examined

- Full diff via `git diff HEAD~1 HEAD -- src/screens/ARScreen.js`
- Post-change `loadRoute` function (lines ~166–230)
- Diffs for `ViroARNavScene.js`, `useLocation.js`, `pathfinding.js`, `hardcodedRoutes.js` — all empty (unchanged)
- Commit message: build verified with `npx expo export --platform android`, exit 0, 1237 modules

## Requirement check

| Requirement | Status |
|---|---|
| `bestSegIdx > 0` guard removed — slice always applied | ✅ Removed at diff line `−if (bestSegIdx > 0)` |
| `waypoints = waypoints.slice(bestSegIdx)` unconditional | ✅ Present |
| `waypoints = [{ lat: loc.lat, lng: loc.lng }, ...waypoints]` prepend | ✅ Present immediately after slice |
| Segment-proximity loop unchanged | ✅ Loop body identical to HEAD~1 |
| A* fallback branch unmodified | ✅ Code identical, only relocated into `else` block |
| Empty-waypoints fallback preserved | ✅ `if (!waypoints || waypoints.length === 0)` block intact after if/else |
| `ARRIVAL_DIST = 30`, `ARRIVAL_CONFIRMATIONS = 2` | ✅ Unchanged |
| Constrained files untouched | ✅ Zero diff on all four named files |
| No new npm packages | ✅ Import list identical between HEAD~1 and HEAD |
| ViroReact constraints (ViroBox/ViroSphere only, no specularColor/shininess, no arithmetic in StyleSheet.create) | ✅ Not touched by this change; no violations introduced |

## Correctness analysis

**Slice safety:** `hardcoded.length >= 2` is enforced before entering the block. The loop runs `i < waypoints.length - 1`, so `bestSegIdx` is at most `length - 2`. `slice(length - 2)` on an array of length N yields 2 elements (indices N-2 and N-1), so the destination waypoint is always retained. After prepending `loc`, the array has at least 3 elements — no degenerate single-point route.

**bestSegIdx = 0 path (user at/before gate):** `slice(0)` returns the full hardcoded array. Prepending `loc` adds the user's actual position as a new first point, which is correct — the route begins from the user and immediately proceeds along the first hardcoded segment.

**bestSegIdx > 0 path (user inside campus):** Earlier segments are discarded, the user's position is prepended, and navigation starts from the nearest segment forward. Eliminates the gate U-turn as required.

**A* path:** Code is word-for-word identical to HEAD~1, only moved inside the `else` branch. Behaviour is unchanged.

## Verdict

No blockers found.
