// Single source of truth for RE:WORLD v0.4.5-proto Observatory world coordinates.
// Height table strictly follows SPEC Section 6:
//   +12m Optics Lab roof & skylight
//    +8m Optics Lab north maintenance loft & Echo Gallery elevated walkway
//    +4m Optics Lab main operation floor
//    +2m South Entrance Terrace
//     0m Central Observatory Courtyard & Bronze Armillary
//    -3m West Sunken Pool circular observation platform & water surface
//    -7m Submerged giant bronze waterwheel
//   -12m Pool floor mirror array & underground light channel

export const OBS = {
  // Central Courtyard (0m)
  CX: -28.0,
  CZ: -46.0,
  DAIS_R: 3.1,
  PIT_R: 7.4,
  PROM_OUTER_R: 9.8,
  PIT_FLOOR_Y: -3.6,

  // South Entrance Terrace (+2m)
  TERRACE_Y: 2.0,
  TERRACE_Z_SOUTH: -28.2,
  TERRACE_Z_NORTH: -33.2,
  TERRACE_HALF_W: 3.8,

  // East Optics Lab (+4m floor, +8m loft, +12m roof; 10m wide × 12m deep × 8m clear)
  OPT_MIN_X: -14.8,
  OPT_MAX_X: -4.8,
  OPT_MIN_Z: -52.0,
  OPT_MAX_Z: -40.0,
  OPT_FLOOR_Y: 4.0,
  OPT_LOFT_Y: 8.0,
  OPT_ROOF_Y: 12.0,

  // Optics Lab doors
  WEST_DOOR_X: -14.8,
  WEST_DOOR_Z: -46.0,
  NORTH_DOOR_X: -10.8,
  NORTH_DOOR_Z: -52.0,

  // Optics Lab windows (East wall x = -4.8)
  WIN1_Z: -43.2, // First window (main daylight -> blinds -> Main Mirror)
  WIN2_Z: -48.6, // Second window (hidden guide mirror behind stone wall)
  WIN_Y_MIN: 5.4,
  WIN_Y_MAX: 8.4,

  // Optics Lab key mechanisms (all derived inside x:-14.8..-4.8, z:-52..-40, y:4..12)
  MAIN_MIRROR: { x: -7.6, y: 5.45, z: -44.6 },
  SMALL_MIRROR: { x: -5.35, y: 6.75, z: -48.6 },
  CHAIR_RAIL_X: -10.8,
  CHAIR_RAIL_Z0: -42.6, // chairPos = 0
  CHAIR_RAIL_Z1: -48.8, // chairPos = 1
  PROJECTOR: { x: -10.8, y: 5.15, z: -46.4 },
  SEALED_WALL_X: -14.1, // Projection surface face when stone wall deployed? Wait: wall slides over Win2 on East side!
  // Let's keep the dark carved projection surface on the WEST interior face (x = -14.3, facing East toward Main Mirror!)
  // Wait: Stone Wall slides horizontally along North-East side to seal Window 2 (x = -5.6) while unfolding/exposing
  // the dark matte projection panel right across Window 2's west face! So let's keep exact geometry crystal clear:
  PROJ_WALL_X: -13.95, // West side of optics lab interior (north of West Door, z: -49.5..-44.8) — faces East (+X)!
  SLIDING_WALL_X: -6.15, // Massive stone slab sliding along East side between North Alcove (z:-54..-49.5) and Window 2 (z:-50.6..-46.4)
  ALCOVE_CENTER: { x: -11.4, y: 4.0, z: -51.15 },
  TABLE_POS: { x: -9.0, y: 4.0, z: -41.4 },
  MURAL_POS: { x: -14.55, y: 6.3, z: -42.2 }, // Facing East (+X) near SW wall (clear of West Door z:-46)
  HOLE_POS: { x: -8.6, y: 4.0, z: -46.0 }, // Floor Observation Hole directly above vertical light shaft

  // West Sunken Pool (-3m platform/water, -7m wheel, -12m floor & mirror array)
  POOL_CX: -44.2,
  POOL_CZ: -46.0,
  POOL_INNER_R: 7.4, // ~15-16m diameter drum
  POOL_PLATFORM_OUTER_R: 9.6,
  POOL_WATER_Y: -3.0,
  POOL_WHEEL_Y: -7.0,
  POOL_FLOOR_Y: -12.0,

  // Underground Light Channel (-12m)
  CHANNEL_Y: -12.0,
  CHANNEL_Z: -46.0,
  CHANNEL_EAST_X: -8.6, // Directly beneath Floor Observation Hole
  CHANNEL_WEST_X: -41.2, // Pool floor mirror array golden landing dot

  // North Echo Gallery (curved arcade, +8m elevated walkway to Optics North Door)
  ECHO_NORTH_Z: -58.8,
  ECHO_HIGH_Y: 8.0,

  // Distant Landmarks (visible from +2m terrace and White Tower chair sightline!)
  WHITE_TOWER: { x: -30.0, y: 0, z: -122.0 },
  CLIFF_LIBRARY: { x: -74.0, y: 12, z: -102.0 },
  BROKEN_BRIDGE: { x: -52.0, y: 0, z: -86.0 },
} as const;
