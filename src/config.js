// Shared configuration for Bharat Drive 3D

export const WORLD_CONFIG = {
  size: 1840,
  halfSize: 920,
  terrainSegments: 210,
  // NH-48 rounded-rectangle highway loop parameters
  highway: {
    hx: 65,          // half straight X segment
    hz: 95,          // half straight Z segment
    radius: 115,     // corner radius -> X span ±180, Z span ±210
    width: 18,       // asphalt width (9m half-width)
    halfWidth: 9,
    curbWidth: 0.65,
    shoulderWidth: 4.5,
  },
  // Key landmarks along the highway (world x, z)
  landmarks: {
    spawn: { x: 176.2, z: 42, yaw: Math.PI }, // East straight, left lane, facing Toll Plaza
    tollPlaza: { x: 180, z: -28 },
    dhabaEast: { x: 204, z: 76, rotY: -Math.PI / 2 },
    dhabaWest: { x: -206, z: -38, rotY: Math.PI / 2 },
    petrolPump: { x: 40, z: -235, rotY: 0 },
    banyanPond: { x: 12, z: -15 },        // Scenic Talav (Village Lake)
    bridge: { x: 12, z: 210 },           // NH-48 Highway Pull (Bridge over Nadi River)
    village: { x: -88, z: -8 },          // Kanpura Village (Vyara)
    market: { x: 102, z: -92 },          // Surti & DNC Market (Main Bazar Vyara)
    city: { x: -6, z: 118 },             // Tower Road & Sai Mall (Vyara City)
    busStand: { x: 38, z: 118 },         // Vyara Old Bus Stand (GSRTC)
    station: { x: 106, z: 26 },          // Vyara Railway Station (WR)
    statueCircle: { x: -108, z: 68 },    // Statue Circle (Tadkuva / Station Rd)
    vyaraFort: { x: -118, z: -68 },      // Vyara Fort (Kanza Road, Kanpura)
    repairCity: { x: 2, z: 109.5 },      // City Auto Garage Repair Bay
    repairHighway: { x: 64, z: -226 },   // NH-53 Highway Auto Service Bay
    riverGhat: { x: -34, z: 248 },       // Vyara River Front (Swami Vivekanand Park)
    ghatStart: { x: -180, z: 46 },       // NH-53 West junction for Saputara Ghat Road
    ghatViewpoint: { x: -298, z: -158, y: 40.5 }, // Saputara Valley Viewpoint & Parking Plateau
    gam: { x: 242, z: 202, y: 0.6 },     // Peaceful countryside Indian Village ("Gam")
    safeHouse: { x: 242, z: 220, doorX: 242, doorZ: 213.6, yardX: 234, yardZ: 207 }, // Player's cozy Kacha Ghar Safe House
    coastalJunction: { x: -12, z: -210 }, // NH-53 North branch to Sea Beach coastal highway
    seaBeach: { x: 0, z: -294, shoreZ: -318, seaLevel: -0.12 }, // Expanded Golden Sea Beach & Arabian Sea
    flowerGarden: {
      x: 358,
      z: 74,
      archX: 315,
      archZ: 74,
      parkX: 306,
      parkZ: 74,
      radius: 46,
    },
    airport: {
      x: 12,
      z: 448,
      runwayY: 0.65,
      runwayLength: 340,
      runwayWidth: 24,
      terminalX: 12,
      terminalZ: 396,
      towerX: 76,
      towerZ: 399,
      hangarX: -58,
      hangarZ: 398,
      dropOffX: 12,
      dropOffZ: 382,
    },
    outerRingSouth: { x: 185, z: 342 },
    outerRingWest: { x: -366, z: 30 },
    customGarage: {
      x: 150,
      z: -90,
      markerX: 152,
      markerZ: -90,
      parkX: 151.5,
      parkZ: -90,
      parkYaw: Math.PI * 0.5, // Facing East (+X) straight out open front toward NH-53
      exitX: 175.8,
      exitZ: -90,
      exitYaw: Math.PI, // Clean exit into northbound left lane of NH-53
    },
    gidc: {
      x: 294,
      z: -48,
      y: 0.62,
      gateX: 238,
      gateZ: -48,
      busStopX: 229,
      busStopZ: -40,
      metroX: 244,
      metroZ: -68,
    },
  },
};

export const MAP_DESTINATIONS = [
  { id: 'airport', name: 'Vyara Regional Airport (Live Planes)', tag: 'Airport', x: 12, z: 382, color: '#38bdf8', icon: 'A' },
  { id: 'flowerGarden', name: 'Vyara Flower Garden (Ful Baug)', tag: 'Garden', x: 312, z: 74, color: '#ec4899', icon: 'F' },
  { id: 'cricket', name: 'Vyara Cricket Ground (Live Match)', tag: 'Cricket', x: 256, z: 280, color: '#22c55e', icon: 'C' },
  { id: 'tennis', name: 'Garden Tennis Court (Live Rally)', tag: 'Tennis', x: 412, z: 74, color: '#0284c7', icon: 'T' },
  { id: 'gidc', name: 'Vyara GIDC Industrial Area', tag: 'GIDC', x: 238, z: -48, color: '#f59e0b', icon: 'I' },
  { id: 'metroBridge', name: 'River Cable-Stayed Metro Pul', tag: 'Metro Pul', x: 24, z: 176, color: '#06b6d4', icon: 'M' },
  { id: 'customGarage', name: 'Vyara Custom Garage', tag: 'Garage', x: 150, z: -90, color: '#06b6d4', icon: 'G' },
  { id: 'beach', name: 'Sea Beach & Big Ships', tag: 'Beach', x: 0, z: -294, color: '#0ea5e9' },
  { id: 'gamHome', name: 'Village Home (Gam)', tag: 'Home', x: 242, z: 214, color: '#22c55e' },
  { id: 'outerRing', name: 'Grand Outer Ring (South)', tag: 'Ring Rd', x: 185, z: 342, color: '#8b5cf6', icon: 'O' },
  { id: 'station', name: 'Vyara Railway Station', tag: 'Station', x: 106, z: 26, color: '#facc15' },
  { id: 'city', name: 'Sai Mall & Tower Rd', tag: 'Vyara', x: -6, z: 118, color: '#a855f7' },
  { id: 'market', name: 'Surti & DNC Market', tag: 'Bazar', x: 102, z: -92, color: '#f97316' },
  { id: 'busStand', name: 'Vyara Old Bus Stand', tag: 'Bus', x: 38, z: 118, color: '#ef4444' },
  { id: 'statue', name: 'Statue Circle (Tadkuva)', tag: 'Circle', x: -108, z: 68, color: '#fbbf24' },
  { id: 'fort', name: 'Vyara Fort (Kanpura)', tag: 'Fort', x: -118, z: -68, color: '#d97706' },
  { id: 'riverGhat', name: 'Vyara River Front', tag: 'River', x: -34, z: 248, color: '#0284c7' },
  { id: 'talav', name: 'Vyara Lake (Talav)', tag: 'Talav', x: 12, z: -15, color: '#06b6d4' },
  { id: 'bridge', name: 'Nadi Pull (Bridge)', tag: 'Pull', x: 12, z: 210, color: '#0ea5e9' },
  { id: 'repair', name: 'Auto Garage Repair', tag: 'Repair', x: 2, z: 109.5, color: '#10b981' },
  { id: 'repairHw', name: 'NH-53 Service Bay', tag: 'Service', x: 64, z: -226, color: '#10b981' },
  { id: 'village', name: 'Kanpura Gaam', tag: 'Gaam', x: -88, z: -8, color: '#22c55e' },
  { id: 'toll', name: 'NH-53 Toll Plaza', tag: 'Toll', x: 180, z: -28, color: '#3b82f6' },
  { id: 'dhabaE', name: 'Khodiyar Kathiyavadi', tag: 'Dhaba', x: 204, z: 76, color: '#eab308' },
  { id: 'dhabaW', name: 'Jalaram Dhaba', tag: 'Dhaba', x: -206, z: -38, color: '#eab308' },
  { id: 'petrol', name: 'Vyara Fuel Station', tag: 'Fuel', x: 40, z: -235, color: '#ef4444' },
  { id: 'ghat', name: 'Saputara Viewpoint (Ghat)', tag: 'Hill', x: -298, z: -158, color: '#f59e0b' },
];

export const VEHICLES = [
  {
    id: 'sterrato',
    name: 'Ferrari 458 Rally',
    subtitle: 'Lifted Off-Road Supercar',
    badge: 'V8 AWD',
    tag: 'Signature',
    color: 0xdc1414, // Glossy Rosso Corsa Ferrari Red
    accentColor: 0x1e2228,
    wheelColor: 0xb88b4a, // Bronze rally rims
    stats: { speed: 92, clearance: 88, torque: 84, handling: 90 },
    // Physical & visual dimensions (meters)
    dimensions: {
      length: 4.48,
      width: 2.04,
      wheelBase: 2.66,
      trackWidth: 1.72,
      wheelRadius: 0.42,
      wheelWidth: 0.34,
      rideHeight: 0.42,      // Lifted clearance under chassis!
      chassisHeight: 0.56,
      cabinHeight: 0.42,
    },
    // Custom suspension & drivetrain physics tuning
    physics: {
      mass: 1470,
      maxSpeed: 64,          // ~230 km/h
      reverseSpeed: 18,
      engineForce: 15500,
      brakeForce: 22000,
      handbrakeGrip: 0.34,
      dragCoeff: 0.42,
      rollingResist: 210,
      maxSteerAngle: 0.54,
      steerSpeed: 4.2,
      steerReturn: 5.5,
      // Plush lifted rally suspension
      suspensionRest: 0.52,
      suspensionMaxTravel: 0.36,
      springK: 42000,
      dampingC: 4800,
      antiRoll: 12000,
      tireGripAsphalt: 2.35,
      tireGripDirt: 1.95,
      tireGripGrass: 1.45,
      offroadPowerFactor: 0.96,
      bumpImpactScale: 0.72,
      enginePitchBase: 72,
      enginePitchMax: 270,
      engineType: 'v10',
      maxGears: 6,
      driveBias: 0.55,       // AWD slightly rear-biased for fun slides
    },
  },
  {
    id: 'thar',
    name: 'Thar 4x4 Beast',
    subtitle: 'Rugged Indian 4x4 SUV',
    badge: '4WD LOW',
    tag: 'Off-Road',
    color: 0x3b5239, // Deep army olive green
    accentColor: 0x1a1d20,
    wheelColor: 0x26292e,
    stats: { speed: 68, clearance: 98, torque: 96, handling: 76 },
    dimensions: {
      length: 4.18,
      width: 1.94,
      wheelBase: 2.52,
      trackWidth: 1.66,
      wheelRadius: 0.47,
      wheelWidth: 0.36,
      rideHeight: 0.54,      // Monster clearance!
      chassisHeight: 0.74,
      cabinHeight: 0.68,
    },
    physics: {
      mass: 1850,
      maxSpeed: 48,          // ~173 km/h
      reverseSpeed: 15,
      engineForce: 19500,    // Huge low-end torque
      brakeForce: 23000,
      handbrakeGrip: 0.38,
      dragCoeff: 0.68,
      rollingResist: 240,
      maxSteerAngle: 0.58,
      steerSpeed: 3.8,
      steerReturn: 4.8,
      suspensionRest: 0.64,
      suspensionMaxTravel: 0.42,
      springK: 48000,
      dampingC: 5400,
      antiRoll: 10500,
      tireGripAsphalt: 2.05,
      tireGripDirt: 2.15,    // Unstoppable in red mud/dirt!
      tireGripGrass: 1.75,
      offroadPowerFactor: 1.0,
      bumpImpactScale: 0.55,
      enginePitchBase: 46,
      enginePitchMax: 158,
      engineType: 'diesel',
      maxGears: 5,
      driveBias: 0.5,
    },
  },
  {
    id: 'gtcoupe',
    name: 'GT Coupe',
    subtitle: 'Street Sports Coupe',
    badge: 'TWIN-TURBO',
    tag: 'Highway',
    color: 0x1d4e89, // Metallic royal blue
    accentColor: 0x11151a,
    wheelColor: 0xcfd6de, // Machined silver alloys
    stats: { speed: 100, clearance: 52, torque: 82, handling: 96 },
    dimensions: {
      length: 4.58,
      width: 2.0,
      wheelBase: 2.74,
      trackWidth: 1.70,
      wheelRadius: 0.36,
      wheelWidth: 0.31,
      rideHeight: 0.22,      // Low-slung tarmac weapon
      chassisHeight: 0.50,
      cabinHeight: 0.39,
    },
    physics: {
      mass: 1520,
      maxSpeed: 76,          // ~274 km/h
      reverseSpeed: 19,
      engineForce: 17200,
      brakeForce: 25500,
      handbrakeGrip: 0.28,
      dragCoeff: 0.34,
      rollingResist: 195,
      maxSteerAngle: 0.50,
      steerSpeed: 4.8,
      steerReturn: 6.2,
      suspensionRest: 0.32,
      suspensionMaxTravel: 0.24,
      springK: 58000,        // Stiffer sport setup
      dampingC: 5600,
      antiRoll: 19000,
      tireGripAsphalt: 2.75, // Razor tarmac grip
      tireGripDirt: 1.38,    // Loose & lively on dirt!
      tireGripGrass: 1.15,
      offroadPowerFactor: 0.80,
      bumpImpactScale: 1.15, // Really feel speed breakers!
      enginePitchBase: 82,
      enginePitchMax: 315,
      engineType: 'turbo',
      maxGears: 6,
      driveBias: 0.72,       // Rear-biased drift feel
    },
  },
  {
    id: 'bike',
    name: 'Pulsar 200 Rally',
    subtitle: 'Sporty Commuter Motorcycle',
    badge: '200CC EFI',
    tag: 'Two-Wheeler',
    isTwoWheeler: true,
    color: 0xdc2626, // Crimson Sport Red
    accentColor: 0x111827,
    wheelColor: 0x94a3b8,
    stats: { speed: 78, clearance: 90, torque: 74, handling: 98 },
    camera: { dist: 5.5, height: 2.25, lookY: 1.05, hoodY: 1.28, hoodZ: 0.45 },
    dimensions: {
      length: 2.12,
      width: 0.86,
      wheelBase: 1.38,
      trackWidth: 0.42, // Narrow physics footprint keeps 4-point slope sampling stable
      wheelRadius: 0.33,
      wheelWidth: 0.14,
      rideHeight: 0.28,
      chassisHeight: 0.46,
      cabinHeight: 0.38,
    },
    physics: {
      mass: 245,
      maxSpeed: 48,          // ~173 km/h crisp city/highway bike!
      reverseSpeed: 6,
      engineForce: 3250,
      brakeForce: 4800,
      handbrakeGrip: 0.32,
      dragCoeff: 0.30,
      rollingResist: 42,
      maxSteerAngle: 0.56,
      steerSpeed: 5.4,
      steerReturn: 6.8,
      suspensionRest: 0.36,
      suspensionMaxTravel: 0.22,
      springK: 9200,
      dampingC: 1120,
      antiRoll: 4200,
      tireGripAsphalt: 2.55,
      tireGripDirt: 1.95,
      tireGripGrass: 1.55,
      offroadPowerFactor: 0.94,
      bumpImpactScale: 0.85,
      enginePitchBase: 108,
      enginePitchMax: 420,
      engineType: 'bike',
      hornType: 'bike_horn',
      maxGears: 5,
      driveBias: 0.85,
    },
  },
];

// Driveable specs for every GTA-style hijackable AI vehicle on Vyara roads
export const TRAFFIC_VEHICLE_SPECS = {
  truck: {
    id: 'ai_truck',
    name: 'Indian Truck',
    subtitle: 'Heavy Goods Carrier',
    isTraffic: true,
    camera: { dist: 14.4, height: 5.4, lookY: 2.35, hoodY: 2.55, hoodZ: 2.65 },
    dimensions: {
      length: 7.2,
      width: 2.48,
      wheelBase: 4.55,
      trackWidth: 2.16,
      wheelRadius: 0.48,
      wheelWidth: 0.36,
      rideHeight: 0.02, // Traffic mesh origin sits flush at ground level (y=0)
      chassisHeight: 2.4,
      cabinHeight: 1.0,
    },
    physics: {
      mass: 6800,
      maxSpeed: 28,          // ~101 km/h realistic highway truck cap
      reverseSpeed: 10,
      engineForce: 34000,    // Huge low-end diesel torque for 15% ghat grades!
      brakeForce: 48000,
      handbrakeGrip: 0.44,
      dragCoeff: 1.4,
      rollingResist: 680,
      maxSteerAngle: 0.46,   // Wider realistic turning radius
      steerSpeed: 2.35,      // Heavier steering feel
      steerReturn: 3.1,
      suspensionRest: 0.32,
      suspensionMaxTravel: 0.28,
      springK: 165000,
      dampingC: 21000,
      antiRoll: 46000,
      tireGripAsphalt: 2.05,
      tireGripDirt: 1.72,
      tireGripGrass: 1.38,
      offroadPowerFactor: 0.92,
      bumpImpactScale: 0.42,
      enginePitchBase: 32,
      enginePitchMax: 88,
      engineType: 'heavy_diesel',
      hornType: 'air_horn',
      maxGears: 6,
      driveBias: 0.4,
      slopeFactor: 0.55,
      meshGroundAnchored: true,
    },
  },
  bus: {
    id: 'ai_bus',
    name: 'ST Bus',
    subtitle: 'GSRTC Express Coach',
    isTraffic: true,
    camera: { dist: 15.8, height: 5.6, lookY: 2.45, hoodY: 2.45, hoodZ: 3.85 },
    dimensions: {
      length: 8.4,
      width: 2.44,
      wheelBase: 5.0,
      trackWidth: 2.24,
      wheelRadius: 0.46,
      wheelWidth: 0.32,
      rideHeight: 0.02,
      chassisHeight: 2.5,
      cabinHeight: 0.8,
    },
    physics: {
      mass: 8200,
      maxSpeed: 31,          // ~112 km/h GSRTC Express cruise
      reverseSpeed: 10,
      engineForce: 42000,    // Strong hill-climb torque for Saputara Ghat!
      brakeForce: 58000,
      handbrakeGrip: 0.45,
      dragCoeff: 1.65,
      rollingResist: 760,
      maxSteerAngle: 0.44,   // Wide sweeping bus turning radius
      steerSpeed: 2.15,      // Heavy coach steering
      steerReturn: 2.9,
      suspensionRest: 0.32,
      suspensionMaxTravel: 0.26,
      springK: 195000,
      dampingC: 24500,
      antiRoll: 58000,
      tireGripAsphalt: 2.15,
      tireGripDirt: 1.65,
      tireGripGrass: 1.28,
      offroadPowerFactor: 0.88,
      bumpImpactScale: 0.38,
      enginePitchBase: 36,
      enginePitchMax: 96,
      engineType: 'heavy_diesel',
      hornType: 'air_horn',
      maxGears: 6,
      driveBias: 0.4,
      slopeFactor: 0.52,
      meshGroundAnchored: true,
    },
  },
  auto: {
    id: 'ai_auto',
    name: 'Auto-Rickshaw',
    subtitle: 'Classic GJ-26 3-Wheeler',
    isTraffic: true,
    camera: { dist: 7.4, height: 2.75, lookY: 1.15, hoodY: 1.4, hoodZ: 0.65 },
    dimensions: {
      length: 2.65,
      width: 1.38,
      wheelBase: 1.84,
      trackWidth: 1.24,
      wheelRadius: 0.24,
      wheelWidth: 0.16,
      rideHeight: 0.02,
      chassisHeight: 1.2,
      cabinHeight: 0.5,
    },
    physics: {
      mass: 480,
      maxSpeed: 22,          // ~79 km/h spirited auto-rickshaw
      reverseSpeed: 9,
      engineForce: 3900,
      brakeForce: 6200,
      handbrakeGrip: 0.36,
      dragCoeff: 0.52,
      rollingResist: 95,
      maxSteerAngle: 0.62,   // Super nimble city U-turns!
      steerSpeed: 4.8,
      steerReturn: 5.8,
      suspensionRest: 0.24,
      suspensionMaxTravel: 0.2,
      springK: 16500,
      dampingC: 2100,
      antiRoll: 4200,
      tireGripAsphalt: 2.0,
      tireGripDirt: 1.65,
      tireGripGrass: 1.35,
      offroadPowerFactor: 0.9,
      bumpImpactScale: 0.85,
      enginePitchBase: 62,
      enginePitchMax: 198,
      engineType: 'auto',
      hornType: 'auto_horn',
      maxGears: 4,
      driveBias: 0.6,
      slopeFactor: 0.55,
      meshGroundAnchored: true,
    },
  },
  taxi: {
    id: 'ai_taxi',
    name: 'Highway Taxi',
    subtitle: 'Tourist Sedan',
    isTraffic: true,
    camera: { dist: 8.6, height: 3.15, lookY: 1.15, hoodY: 1.18, hoodZ: 0.7 },
    dimensions: {
      length: 4.2,
      width: 1.8,
      wheelBase: 2.64,
      trackWidth: 1.72,
      wheelRadius: 0.32,
      wheelWidth: 0.22,
      rideHeight: 0.02,
      chassisHeight: 0.9,
      cabinHeight: 0.5,
    },
    physics: {
      mass: 1320,
      maxSpeed: 44,
      reverseSpeed: 14,
      engineForce: 10800,
      brakeForce: 17500,
      handbrakeGrip: 0.34,
      dragCoeff: 0.44,
      rollingResist: 190,
      maxSteerAngle: 0.52,
      steerSpeed: 4.0,
      steerReturn: 5.2,
      suspensionRest: 0.28,
      suspensionMaxTravel: 0.22,
      springK: 38000,
      dampingC: 4400,
      antiRoll: 12000,
      tireGripAsphalt: 2.25,
      tireGripDirt: 1.55,
      tireGripGrass: 1.25,
      offroadPowerFactor: 0.86,
      bumpImpactScale: 0.78,
      enginePitchBase: 58,
      enginePitchMax: 195,
      engineType: 'car',
      hornType: 'car',
      maxGears: 5,
      driveBias: 0.35,
      slopeFactor: 0.65,
      meshGroundAnchored: true,
    },
  },
  car: {
    id: 'ai_car',
    name: 'City Car',
    subtitle: 'Vyara Commuter Sedan',
    isTraffic: true,
    camera: { dist: 8.6, height: 3.15, lookY: 1.15, hoodY: 1.18, hoodZ: 0.7 },
    dimensions: {
      length: 4.2,
      width: 1.8,
      wheelBase: 2.64,
      trackWidth: 1.72,
      wheelRadius: 0.32,
      wheelWidth: 0.22,
      rideHeight: 0.02,
      chassisHeight: 0.9,
      cabinHeight: 0.5,
    },
    physics: {
      mass: 1260,
      maxSpeed: 46,
      reverseSpeed: 14,
      engineForce: 11200,
      brakeForce: 18000,
      handbrakeGrip: 0.34,
      dragCoeff: 0.42,
      rollingResist: 180,
      maxSteerAngle: 0.52,
      steerSpeed: 4.2,
      steerReturn: 5.4,
      suspensionRest: 0.28,
      suspensionMaxTravel: 0.22,
      springK: 38000,
      dampingC: 4400,
      antiRoll: 12000,
      tireGripAsphalt: 2.3,
      tireGripDirt: 1.6,
      tireGripGrass: 1.28,
      offroadPowerFactor: 0.88,
      bumpImpactScale: 0.75,
      enginePitchBase: 60,
      enginePitchMax: 210,
      engineType: 'car',
      hornType: 'car',
      maxGears: 5,
      driveBias: 0.35,
      slopeFactor: 0.65,
      meshGroundAnchored: true,
    },
  },
  bike: {
    id: 'ai_bike', name: 'Commuter Bike', subtitle: '150cc Motorcycle', isTraffic: true, isTwoWheeler: true,
    camera: { dist: 5.5, height: 2.25, lookY: 1.05, hoodY: 1.25, hoodZ: 0.45 },
    dimensions: { length: 2.1, width: 0.88, wheelBase: 1.38, trackWidth: 0.42, wheelRadius: 0.325, wheelWidth: 0.14, rideHeight: 0.02, chassisHeight: 0.5, cabinHeight: 0.3 },
    physics: { mass: 220, maxSpeed: 38, reverseSpeed: 5, engineForce: 2600, brakeForce: 3800, handbrakeGrip: 0.35, dragCoeff: 0.32, rollingResist: 38, maxSteerAngle: 0.56, steerSpeed: 5.2, steerReturn: 6.4, suspensionRest: 0.34, suspensionMaxTravel: 0.2, springK: 8800, dampingC: 1050, antiRoll: 4000, tireGripAsphalt: 2.45, tireGripDirt: 1.85, tireGripGrass: 1.45, offroadPowerFactor: 0.92, bumpImpactScale: 0.8, enginePitchBase: 112, enginePitchMax: 390, engineType: 'bike', hornType: 'bike_horn', maxGears: 5, driveBias: 0.85, slopeFactor: 0.8, meshGroundAnchored: true },
  },
  scooty: {
    id: 'ai_scooty', name: 'City Scooty', subtitle: '110cc Gearless Scooter', isTraffic: true, isTwoWheeler: true,
    camera: { dist: 5.2, height: 2.15, lookY: 1.0, hoodY: 1.2, hoodZ: 0.4 },
    dimensions: { length: 1.96, width: 0.84, wheelBase: 1.2, trackWidth: 0.4, wheelRadius: 0.23, wheelWidth: 0.12, rideHeight: 0.02, chassisHeight: 0.45, cabinHeight: 0.3 },
    physics: { mass: 190, maxSpeed: 28, reverseSpeed: 4, engineForce: 2050, brakeForce: 3200, handbrakeGrip: 0.38, dragCoeff: 0.36, rollingResist: 36, maxSteerAngle: 0.58, steerSpeed: 5.4, steerReturn: 6.6, suspensionRest: 0.32, suspensionMaxTravel: 0.18, springK: 8000, dampingC: 960, antiRoll: 3600, tireGripAsphalt: 2.35, tireGripDirt: 1.65, tireGripGrass: 1.35, offroadPowerFactor: 0.86, bumpImpactScale: 0.85, enginePitchBase: 98, enginePitchMax: 320, engineType: 'bike', hornType: 'bike_horn', maxGears: 1, driveBias: 0.9, slopeFactor: 0.72, meshGroundAnchored: true },
  },
  sportbike: {
    id: 'ai_sportbike', name: 'Sport Bike', subtitle: 'Fairing Superbike', isTraffic: true, isTwoWheeler: true,
    camera: { dist: 5.6, height: 2.2, lookY: 1.05, hoodY: 1.26, hoodZ: 0.45 },
    dimensions: { length: 2.12, width: 0.9, wheelBase: 1.4, trackWidth: 0.44, wheelRadius: 0.33, wheelWidth: 0.15, rideHeight: 0.02, chassisHeight: 0.48, cabinHeight: 0.3 },
    physics: { mass: 250, maxSpeed: 52, reverseSpeed: 5, engineForce: 3450, brakeForce: 4900, handbrakeGrip: 0.32, dragCoeff: 0.28, rollingResist: 40, maxSteerAngle: 0.54, steerSpeed: 5.4, steerReturn: 6.6, suspensionRest: 0.34, suspensionMaxTravel: 0.2, springK: 9400, dampingC: 1120, antiRoll: 4400, tireGripAsphalt: 2.6, tireGripDirt: 1.7, tireGripGrass: 1.3, offroadPowerFactor: 0.88, bumpImpactScale: 0.9, enginePitchBase: 124, enginePitchMax: 460, engineType: 'bike', hornType: 'bike_horn', maxGears: 6, driveBias: 0.85, slopeFactor: 0.82, meshGroundAnchored: true },
  },
  suv: {
    id: 'ai_suv', name: 'Indian SUV', subtitle: 'Rugged Family Utility', isTraffic: true,
    camera: { dist: 9.6, height: 3.6, lookY: 1.45, hoodY: 1.55, hoodZ: 0.9 },
    dimensions: { length: 4.4, width: 1.96, wheelBase: 2.64, trackWidth: 1.78, wheelRadius: 0.4, wheelWidth: 0.26, rideHeight: 0.02, chassisHeight: 1.1, cabinHeight: 0.65 },
    physics: { mass: 1850, maxSpeed: 46, reverseSpeed: 14, engineForce: 17800, brakeForce: 22000, handbrakeGrip: 0.36, dragCoeff: 0.58, rollingResist: 230, maxSteerAngle: 0.54, steerSpeed: 3.8, steerReturn: 4.8, suspensionRest: 0.42, suspensionMaxTravel: 0.28, springK: 46000, dampingC: 5200, antiRoll: 12000, tireGripAsphalt: 2.15, tireGripDirt: 2.05, tireGripGrass: 1.65, offroadPowerFactor: 0.98, bumpImpactScale: 0.6, enginePitchBase: 48, enginePitchMax: 168, engineType: 'diesel', hornType: 'car', maxGears: 5, driveBias: 0.5, slopeFactor: 0.78, meshGroundAnchored: true },
  },
  tempo: {
    id: 'ai_tempo', name: 'Delivery Tempo', subtitle: 'Chhota Hathi Cargo Van', isTraffic: true,
    camera: { dist: 9.4, height: 3.55, lookY: 1.4, hoodY: 1.55, hoodZ: 1.1 },
    dimensions: { length: 4.3, width: 1.8, wheelBase: 2.5, trackWidth: 1.54, wheelRadius: 0.3, wheelWidth: 0.2, rideHeight: 0.02, chassisHeight: 1.0, cabinHeight: 0.6 },
    physics: { mass: 1650, maxSpeed: 30, reverseSpeed: 10, engineForce: 11200, brakeForce: 16000, handbrakeGrip: 0.4, dragCoeff: 0.72, rollingResist: 220, maxSteerAngle: 0.56, steerSpeed: 3.6, steerReturn: 4.6, suspensionRest: 0.34, suspensionMaxTravel: 0.22, springK: 42000, dampingC: 4800, antiRoll: 10000, tireGripAsphalt: 1.95, tireGripDirt: 1.65, tireGripGrass: 1.3, offroadPowerFactor: 0.85, bumpImpactScale: 0.7, enginePitchBase: 52, enginePitchMax: 145, engineType: 'diesel', hornType: 'auto_horn', maxGears: 4, driveBias: 0.7, slopeFactor: 0.62, meshGroundAnchored: true },
  },
  tractor: {
    id: 'ai_tractor', name: 'Farm Tractor', subtitle: 'Tractor & Crop Trolley', isTraffic: true,
    camera: { dist: 12.6, height: 4.6, lookY: 1.7, hoodY: 1.9, hoodZ: 1.4 },
    dimensions: { length: 6.7, width: 2.16, wheelBase: 3.9, trackWidth: 1.64, wheelRadius: 0.48, wheelWidth: 0.28, rideHeight: 0.02, chassisHeight: 1.2, cabinHeight: 0.7 },
    physics: { mass: 3400, maxSpeed: 18, reverseSpeed: 7, engineForce: 22000, brakeForce: 19000, handbrakeGrip: 0.48, dragCoeff: 0.9, rollingResist: 340, maxSteerAngle: 0.52, steerSpeed: 2.8, steerReturn: 3.8, suspensionRest: 0.36, suspensionMaxTravel: 0.22, springK: 62000, dampingC: 6800, antiRoll: 16000, tireGripAsphalt: 1.9, tireGripDirt: 2.1, tireGripGrass: 1.95, offroadPowerFactor: 1.0, bumpImpactScale: 0.45, enginePitchBase: 36, enginePitchMax: 98, engineType: 'heavy_diesel', hornType: 'air_horn', maxGears: 4, driveBias: 0.8, slopeFactor: 0.85, meshGroundAnchored: true },
  },
  bicycle: {
    id: 'ai_bicycle', name: 'Roadster Bicycle', subtitle: 'Village Cycle', isTraffic: true, isTwoWheeler: true,
    camera: { dist: 4.8, height: 2.0, lookY: 1.0, hoodY: 1.2, hoodZ: 0.3 },
    dimensions: { length: 1.84, width: 0.76, wheelBase: 1.14, trackWidth: 0.36, wheelRadius: 0.34, wheelWidth: 0.08, rideHeight: 0.02, chassisHeight: 0.4, cabinHeight: 0.2 },
    physics: { mass: 95, maxSpeed: 12, reverseSpeed: 2, engineForce: 620, brakeForce: 1200, handbrakeGrip: 0.45, dragCoeff: 0.42, rollingResist: 18, maxSteerAngle: 0.58, steerSpeed: 5.0, steerReturn: 6.2, suspensionRest: 0.28, suspensionMaxTravel: 0.14, springK: 5200, dampingC: 720, antiRoll: 2800, tireGripAsphalt: 2.0, tireGripDirt: 1.6, tireGripGrass: 1.35, offroadPowerFactor: 0.85, bumpImpactScale: 0.9, enginePitchBase: 40, enginePitchMax: 75, engineType: 'bike', hornType: 'bike_horn', maxGears: 1, driveBias: 1.0, slopeFactor: 0.5, meshGroundAnchored: true },
  },
};

// Speed breaker definitions along NH-48 (x, z, headingAngle, width, length, height)
export const SPEED_BREAKERS = [
  // Before & after East Toll Plaza
  { x: 180, z: 16, angle: 0, width: 17.6, length: 4.6, height: 0.28 },
  { x: 180, z: 6, angle: 0, width: 17.6, length: 2.4, height: 0.14 },
  { x: 180, z: -68, angle: 0, width: 17.6, length: 4.6, height: 0.28 },
  // North straight (near Petrol Pump)
  { x: 12, z: -210, angle: Math.PI / 2, width: 17.6, length: 4.4, height: 0.26 },
  { x: -38, z: -210, angle: Math.PI / 2, width: 17.6, length: 4.2, height: 0.24 },
  // West straight (near Dhaba)
  { x: -180, z: -64, angle: 0, width: 17.6, length: 4.6, height: 0.28 },
  { x: -180, z: 68, angle: 0, width: 17.6, length: 4.4, height: 0.26 },
  // South straightaway
  { x: -18, z: 210, angle: Math.PI / 2, width: 17.6, length: 4.8, height: 0.30 },
  { x: 42, z: 210, angle: Math.PI / 2, width: 17.6, length: 3.0, height: 0.16 },
];

// Authentic weathered potholes on NH shoulders & secondary sections
export const POTHOLES = [
  { x: 175.5, z: 86, radius: 1.5, depth: 0.14 },
  { x: 183.2, z: -90, radius: 1.7, depth: 0.16 },
  { x: 25, z: -205.5, radius: 1.8, depth: 0.15 },
  { x: -176.2, z: -12, radius: 1.6, depth: 0.16 },
  { x: -184.5, z: 48, radius: 1.9, depth: 0.18 },
  { x: -45, z: 206.5, radius: 1.8, depth: 0.17 },
  { x: 18, z: 214.0, radius: 1.6, depth: 0.15 },
  { x: 78, z: 102, radius: 2.2, depth: 0.19 }, // On dirt trail
  { x: -64, z: -88, radius: 2.4, depth: 0.21 }, // On dirt trail
];

// Hazard-striped Stunt Jump Ramps (placed on highway center divider gaps so AI lanes ±4.9m stay clear, plus off-road dirt trail!)
// angle matches vehicle local +Z forward: (sin(angle), cos(angle)) is entry -> high launch lip direction
export const STUNT_RAMPS = [
  { id: 'east', name: 'NH-53 East Launch', x: 180, z: -92, angle: Math.PI, width: 5.0, length: 11.0, height: 2.35 },
  { id: 'north', name: 'NH-53 North Launch', x: -12, z: -210, angle: -Math.PI * 0.5, width: 5.0, length: 11.0, height: 2.4 },
  { id: 'west', name: 'NH-53 West Launch', x: -180, z: 22, angle: 0, width: 5.0, length: 11.0, height: 2.4 },
  { id: 'dirt', name: 'Dirt Trail Jump', x: 11, z: -70, angle: -Math.PI * 0.5 + 0.25, width: 5.4, length: 10.5, height: 2.25 },
];
