import { ARENA_HALF_HEIGHT, ARENA_RADIUS, ARENA_SURFACE_Y } from '../constants.js';
import type { RapierModule } from './rapierLoader.js';
import type { Collider, RigidBody, World } from '@dimforge/rapier3d-compat';

export interface ArenaState {
  radius: number;
  surfaceY: number;
  body: RigidBody;
  collider: Collider;
  /** Reserved for Phase 3 arena gimmicks (ice friction, shrinking gas, etc.). */
  friction: number;
}

export function createArena(rapier: RapierModule, world: World): ArenaState {
  const bodyDesc = rapier.RigidBodyDesc.fixed().setTranslation(
    0,
    ARENA_SURFACE_Y - ARENA_HALF_HEIGHT,
    0,
  );
  const body = world.createRigidBody(bodyDesc);
  const colliderDesc = rapier.ColliderDesc.cylinder(ARENA_HALF_HEIGHT, ARENA_RADIUS)
    .setFriction(0.85)
    .setRestitution(0.0);
  const collider = world.createCollider(colliderDesc, body);

  return {
    radius: ARENA_RADIUS,
    surfaceY: ARENA_SURFACE_Y,
    body,
    collider,
    friction: 0.85,
  };
}
