export const SIM_TICK_RATE = 60;
export const SIM_DT = 1 / SIM_TICK_RATE;
export const MAX_FRAME_DT = 0.1;

export const SNAPSHOT_RATE = 20;
export const SNAPSHOT_EVERY_TICKS = SIM_TICK_RATE / SNAPSHOT_RATE;
export const INTERPOLATION_DELAY_MS = 80;
export const INPUT_SEND_RATE = 30;

export const MAX_PLAYERS = 8;

export const CHARACTER_IDS = ['dog', 'cat', 'duck', 'bear', 'frog', 'rabbit'] as const;

export const CHARACTER_LABELS: Record<(typeof CHARACTER_IDS)[number], string> = {
  dog: '마루',
  cat: '네로',
  duck: '쿼키',
  bear: '브루노',
  frog: '포고',
  rabbit: '호피',
};

export const MAP_IDS = ['ichiban', 'icebreaker', 'submarine', 'airplane', 'stadium'] as const;

export const MAP_LABELS: Record<(typeof MAP_IDS)[number], string> = {
  ichiban: '이치반 링',
  icebreaker: '빙하 파쇄',
  submarine: '태풍 잠수함',
  airplane: '돌풍 비행기',
  stadium: '파티 스타디움',
};

export const MAP_DESCRIPTIONS: Record<(typeof MAP_IDS)[number], string> = {
  ichiban: '외곽에서 초록 독가스가 좁혀오는 클래식 투기장',
  icebreaker: '미끄러운 얼음판! 외곽 빙하가 차례로 부서집니다',
  submarine: '수위가 차오르고 파도가 덮치는 침수 잠수함',
  airplane: '기울어지는 비행기 날개와 강풍 속 공중 난투',
  stadium: '거대 축구공으로 겨루는 파티 사커 전용 구장',
};

export const MODE_IDS = ['last_stand', 'soccer', 'koth'] as const;

export const MODE_LABELS: Record<(typeof MODE_IDS)[number], string> = {
  last_stand: '라스트 스탠드',
  soccer: '파티 사커',
  koth: '왕관 점령전',
};

export const ARENA_RADIUS = 10.0;
export const ARENA_HALF_HEIGHT = 0.8;
export const ARENA_SURFACE_Y = 0.0;
export const RING_OUT_Y = -6.0;
export const SPAWN_RADIUS = 3.9;

export const PLAYER_RADIUS = 0.44;
export const PLAYER_HALF_HEIGHT = 0.24;
export const PLAYER_CENTER_OFFSET = PLAYER_RADIUS + PLAYER_HALF_HEIGHT;
export const GRAVITY_Y = -24.0;

export const MOVE_SPEED = 6.5;
export const RUN_SPEED = 9.6;
export const CARRY_SPEED_MULT = 0.72;
export const GROUND_ACCEL = 42.0;
export const AIR_ACCEL = 15.0;
export const GROUND_DAMPING = 8.2;
export const AIR_DAMPING = 1.05;
export const TURN_SPEED = 14.0;
export const KNOCKBACK_LOCK_TIME = 0.24;

export const JUMP_VELOCITY = 9.5;
export const COYOTE_TIME = 0.1;
export const JUMP_BUFFER_TIME = 0.12;

export const STAMINA_MAX = 100;
export const STAMINA_RUN_DRAIN = 24;
export const STAMINA_REGEN = 30;
export const STAMINA_REGEN_DELAY = 0.5;
export const STAMINA_EXHAUST_RECOVER = 22;

export const PUNCH_COOLDOWN = 0.4;
export const PUNCH_WINDUP = 0.04;
export const PUNCH_ACTIVE_TIME = 0.14;
export const PUNCH_DURATION = 0.24;
export const PUNCH_STAMINA = 10;
export const PUNCH_RANGE = 1.45;
export const PUNCH_HIT_RADIUS = 0.78;
export const PUNCH_DAMAGE = 26;
export const PUNCH_KNOCKBACK = 11.2;
export const PUNCH_UP_IMPULSE = 4.2;
export const PUNCH_STEP_IMPULSE = 3.2;

// Running heavy punch (Party Animals super punch)
export const HEAVY_PUNCH_SPEED_MIN = 7.2;
export const HEAVY_PUNCH_COOLDOWN = 0.62;
export const HEAVY_PUNCH_WINDUP = 0.05;
export const HEAVY_PUNCH_ACTIVE_TIME = 0.17;
export const HEAVY_PUNCH_DURATION = 0.34;
export const HEAVY_PUNCH_STAMINA = 16;
export const HEAVY_PUNCH_RANGE = 1.65;
export const HEAVY_PUNCH_HIT_RADIUS = 0.86;
export const HEAVY_PUNCH_DAMAGE = 38;
export const HEAVY_PUNCH_KNOCKBACK = 16.0;
export const HEAVY_PUNCH_UP_IMPULSE = 5.8;
export const HEAVY_PUNCH_LUNGE = 10.2;

// Headbutt (Party Animals signature close-range stagger)
export const HEADBUTT_COOLDOWN = 0.72;
export const HEADBUTT_WINDUP = 0.05;
export const HEADBUTT_ACTIVE_TIME = 0.16;
export const HEADBUTT_DURATION = 0.32;
export const HEADBUTT_STAMINA = 14;
export const HEADBUTT_RANGE = 1.38;
export const HEADBUTT_HIT_RADIUS = 0.82;
export const HEADBUTT_DAMAGE = 32;
export const HEADBUTT_KNOCKBACK = 12.6;
export const HEADBUTT_UP_IMPULSE = 5.0;
export const HEADBUTT_LUNGE = 9.5;

export const DROPKICK_COOLDOWN = 1.1;
export const DROPKICK_WINDUP = 0.03;
export const DROPKICK_ACTIVE_TIME = 0.26;
export const DROPKICK_DURATION = 0.36;
export const DROPKICK_STAMINA = 22;
export const DROPKICK_LUNGE_SPEED = 12.8;
export const DROPKICK_UP_VEL = 4.2;
export const DROPKICK_RANGE = 1.5;
export const DROPKICK_HIT_RADIUS = 0.88;
export const DROPKICK_DAMAGE = 44;
export const DROPKICK_KNOCKBACK = 17.5;
export const DROPKICK_UP_IMPULSE = 6.6;

// Belly slide after landing from a dropkick
export const SLIDE_DURATION = 0.38;
export const SLIDE_DAMPING = 2.6;

export const GRAB_COOLDOWN = 0.35;
export const GRAB_RANGE = 1.75;
export const GRAB_MAX_HOLD = 3.6;
export const GRAB_STAMINA_DRAIN = 12;
export const GRAB_HOLD_DIST = 0.92;
export const GRAB_HOLD_Y = 0.52;
export const GRAB_RESIST_MASHES = 4;
export const GRAB_CONE_COS = Math.cos((55 * Math.PI) / 180);

export const THROW_SPEED = 14.4;
export const THROW_UP_SPEED = 7.8;
export const THROW_STAMINA = 14;
export const THROW_DURATION = 0.22;
export const THROW_SWING_MAX_BONUS = 0.35;

// Ledge grab & climb recovery
export const LEDGE_GRAB_MARGIN = 0.72;
export const LEDGE_STAMINA_DRAIN = 20;
export const LEDGE_CLIMB_UP_VEL = 9.4;
export const LEDGE_CLIMB_IN_VEL = 5.4;
export const LEDGE_CLIMB_DURATION = 0.26;

export const KO_THRESHOLD = 100;
export const KO_DURATION = 2.8;
export const KO_MASH_REDUCTION = 0.25;
export const KO_WAKE_INVULN = 0.55;
export const DAMAGE_DECAY_DELAY = 3.8;
export const DAMAGE_DECAY_RATE = 5.0;

export const SLIP_STUN_DURATION = 1.25;
export const SLIP_SLIDE_SPEED = 9.5;

export const SOFT_AIM_RANGE = 2.2;
export const SOFT_AIM_HALF_ANGLE = (35 * Math.PI) / 180;
export const SOFT_AIM_MAX_TURN = 0.45;

// Spectator throw projectiles
export const MAX_PROJECTILES = 16;
export const SPEC_THROW_COOLDOWN = 3.2;
export const FISH_DAMAGE = 45;
export const FISH_KNOCKBACK = 13.5;
export const FISH_STUN = 1.1;
export const BANANA_LIFETIME = 12.0;
export const BANANA_TRIGGER_RADIUS = 0.76;
export const BOMB_FUSE_TIME = 1.6;
export const BOMB_BLAST_RADIUS = 3.4;
export const BOMB_DAMAGE = 62;
export const BOMB_KNOCKBACK = 19.5;
export const BOMB_UP_IMPULSE = 8.4;

// Game modes
export const BALL_RADIUS = 1.08;
export const SOCCER_WIN_SCORE = 3;
export const SOCCER_MATCH_TIME = 120;
export const SOCCER_GOAL_HALF_WIDTH = 2.75;
export const SOCCER_FIELD_HALF_X = 12.0;
export const SOCCER_FIELD_HALF_Z = 7.6;

export const KOTH_WIN_SCORE = 100;
export const KOTH_ZONE_RADIUS = 2.85;
export const KOTH_MOVE_INTERVAL = 18.0;
export const KOTH_SCORE_RATE = 12.5;
export const RESPAWN_DELAY = 2.8;
export const ROUND_BANNER_DURATION = 2.4;

export const POS_SCALE = 100;
export const VEL_SCALE = 100;
export const YAW_SCALE = 65535 / (Math.PI * 2);

export const PACKET_HEADER_BYTES = 12;
export const PACKET_PLAYER_BYTES = 22;
