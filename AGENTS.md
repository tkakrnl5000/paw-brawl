# AGENTS.md — PARTY (3D Physics Brawler)

## Project Overview
- **Goal:** Party Animals-style 2–8 player 3D casual physics brawler webgame with PC/mobile cross-play.
- **Workspaces (`npm`):**
  - `shared/` (`@party/shared`): Pure physics, combat rules, AI input generation, binary protocol, and transport-agnostic `RoomEngine`.
  - `client/` (`@party/client`): Vite + TypeScript + Three.js (WebGL 2) + lightweight HTML/CSS DOM HUD (no heavy UI framework).
  - `server/` (`@party/server`): Phase 2 `Node.js + ws` thin transport adapter (kept swappable for Cloudflare Durable Objects).
- **Target Deployment (Phase 2+):** Cloudflare Pages (`client/`) + Render Free (`server/`, Singapore).

## Locked Design Decisions
- **Dropkick:** Triggered by dedicated key (`E`/`L`) / mobile Dropkick button **and** Punch input while airborne.
- **Characters:** 6 procedural faceted low-poly streetwear animals (`dog`, `cat`, `duck`, `bear`, `frog`, `rabbit`) based on character turnaround sheets. No external `.glb` loader in MVP.
- **Phase 3 Items/Weapons:** Excluded from MVP (bare-handed combat + 1–2 arena gimmicks only).
- **Baseline Constants:** Circular arena radius `10 m`, ring-out `y < -6 m`, fixed physics tick `60 Hz`, snapshot `20 Hz`, input send up to `30 Hz`, client interpolation delay `80 ms`.

## Invariant Engineering Constraints
1. **Strict Layer Separation:** `shared/` must NEVER import `three`, browser DOM/window globals, `ws`, or `cloudflare:workers`. `shared/room/roomEngine.ts` must only interact via methods and callbacks (`pushInput`, `step`, broadcast/event callbacks).
2. **Rapier Loader Boundary:** Initialize `@dimforge/rapier3d-compat` exclusively via `shared/physics/rapierLoader.ts` so future Cloudflare Durable Objects migration can swap in `@dimforge/rapier3d` + static `.wasm` import cleanly.
3. **No Networked Full-Body Ragdoll:** Sync only authoritative core capsule state (quantized binary). Limbs/body wobble and KO limpness are client-side procedural spring animations only.
4. **No Hot-Loop Allocations:** Avoid `new THREE.Vector3`, `new THREE.Quaternion`, `new THREE.Matrix4`, temporary arrays, or per-tick closures inside `requestAnimationFrame` render loops and fixed-tick `simulation.ts` updates. Reuse pre-allocated scratch buffers/objects.
5. **Mobile First-Class Constraints:** `100dvh`, `touch-action: none`, `user-select: none`, `env(safe-area-inset-*)`, portrait rotate overlay, `pointerId`-isolated multitouch (floating joystick + thumb cluster). Mobile profile: DPR cap `1.25–1.5`, dynamic resolution scaling (floor `0.75x`), no real-time shadow map (use `InstancedMesh` contact blob shadows).
6. **API Grounding:** Verify Three.js, Rapier3D, and Vite APIs against installed `package.json` versions, `node_modules` type definitions, or `context7-mcp` rather than guessing.
7. **Scope Discipline:** Do not add out-of-phase features (accounts/auth, DB, `.glb` loader, multiplayer before Phase 2, Web Audio/gimmicks/BO5 rounds before Phase 3).
8. **Windows PowerShell Note:** If `npm.ps1` is blocked by execution policy, invoke `npm.cmd` and `npx.cmd`.

## Verification Commands
- **Typecheck (all):** `npm.cmd run typecheck`
- **Unit tests (shared):** `npm.cmd run test -w @party/shared`
- **Unit tests (all):** `npm.cmd run test`
- **Build (client):** `npm.cmd run build -w @party/client`
- **Build (all):** `npm.cmd run build`
- **Dev server (client):** `npm.cmd run dev -w @party/client`
