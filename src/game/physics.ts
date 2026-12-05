import {contact,bodyContact,type Body} from './vehicleContact';
import { findClosestRoutePoint, sampleRouteAtS, type BuildingFootprint, type MerkatoWorldData } from '../data/merkatoRoutes';
import { DISTRICT_BOUNDS, type RoadblockCollider } from './models/landmarks';
import type { TrafficVehicle, PedestrianActor } from './models/livingMarket';

export interface MinibusPhysicsState {
  x: number;
  z: number;
  heading: number; // 0 = -Z (North), +PI/2 = +X (East)
  speed: number; // m/s (+ forward, - reverse)
  steerAngle: number; // radians (+ left, - right)
  pitch: number;
  roll: number;
  routeS: number;
  offRouteDist: number;
  wheelSpinAccum: number;
  isBraking: boolean;
  isReversing: boolean;
}

export interface DrivingInput {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
}

export interface CollisionEvent {
  nx?:number; nz?:number;
  severity: number; // 0..1
  kind: 'building' | 'traffic' | 'parked' | 'roadblock';
}

export interface PedestrianImpact {
  ped: PedestrianActor;
  vx: number;
  vz: number;
  impactSpeed: number;
}

export interface PhysicsStepResult {
  collision: CollisionEvent | null;
  pedImpacts: PedestrianImpact[];
}

// Toyota HiAce loaded minibus specs:
const WHEELBASE = 2.58;
const MAX_STEER_RAD = (36 * Math.PI) / 180;
const MAX_FORWARD_MS = 12.8; // ~46 km/h top speed in dense market
const MAX_REVERSE_MS = -4.2; // ~15 km/h reverse
const ACCEL_RATE = 6.2;
const BRAKE_DECEL = 11.5;
const COAST_DRAG = 2.4;
const VEHICLE_HALF_W = 0.88;
const VEHICLE_HALF_L = 2.25;

export function createInitialPhysics(world: MerkatoWorldData): MinibusPhysicsState {
  const startStop = world.stops[0];
  return {
    x: startStop.curbX,
    z: startStop.curbZ,
    heading: startStop.heading,
    speed: 0,
    steerAngle: 0,
    pitch: 0,
    roll: 0,
    routeS: startStop.s,
    offRouteDist: 2.3,
    wheelSpinAccum: 0,
    isBraking: false,
    isReversing: false,
  };
}

export function resolveCircleVsFootprint(
  px: number,
  pz: number,
  pr: number,
  b: BuildingFootprint
): { hit: boolean; nx: number; nz: number; pen: number } {
  const dx = px - b.cx;
  const dz = pz - b.cz;
  if (dx * dx + dz * dz > (b.radius + pr + 2) ** 2) {
    return { hit: false, nx: 0, nz: 0, pen: 0 };
  }

  let best = Infinity, nearestX = 0, nearestZ = 0, inside = false;
  for (let i=0; i<b.poly.length; i++) {
    const [ax,az] = b.poly[i], [bx,bz] = b.poly[(i+1)%b.poly.length];
    const vx=bx-ax,vz=bz-az;
    const t=Math.max(0,Math.min(1,((px-ax)*vx+(pz-az)*vz)/(vx*vx+vz*vz || 1)));
    const x=ax+t*vx,z=az+t*vz,d=Math.hypot(px-x,pz-z);
    if (d<best) { best=d; nearestX=x; nearestZ=z; }
    if ((az>pz)!==(bz>pz) && px<(bx-ax)*(pz-az)/(bz-az)+ax) inside=!inside;
  }
  if (!inside && best>=pr) return {hit:false,nx:0,nz:0,pen:0};
  const sign=inside?-1:1;
  return {hit:true,nx:sign*(px-nearestX)/(best||1),nz:sign*(pz-nearestZ)/(best||1),pen:inside?pr+best:pr-best};
}

export function stepMinibusPhysics(
  state: MinibusPhysicsState,
  input: DrivingInput,
  dt: number,
  world: MerkatoWorldData,
  trafficVehicles: TrafficVehicle[],
  parkedColliders: { x: number; z: number; radius: number }[],
  doorLockedOpen: boolean,
  roadblockColliders: RoadblockCollider[] = [],
  pedestrians: PedestrianActor[] = [],
  passengers=0,parkedBodies:Body[]=[]
): PhysicsStepResult {
  const effectiveThrottle = doorLockedOpen ? false : input.throttle;
  const effectiveBrake = doorLockedOpen ? true : input.brake;

  const steerTarget = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  const speedRatio = Math.min(1, Math.abs(state.speed) / MAX_FORWARD_MS);
  const dynamicMaxSteer = MAX_STEER_RAD * (1 - 0.32 * speedRatio);
  const steerRate = steerTarget === 0 ? 7.5 : 4.6;
  state.steerAngle += (steerTarget * dynamicMaxSteer - state.steerAngle) * Math.min(1, steerRate * dt);

  const loadFactor=1/(1+Math.min(12,Math.max(0,passengers))*.032);
  const prevSpeed = state.speed;
  state.isBraking = false;
  state.isReversing = false;

  if (effectiveThrottle) {
    if (state.speed < -0.2) {
      state.speed = Math.min(0, state.speed + BRAKE_DECEL * dt);
      state.isBraking = true;
    } else {
      state.speed = Math.min(MAX_FORWARD_MS, state.speed + ACCEL_RATE * .74 * loadFactor * (1-.47*speedRatio) * dt);
    }
  } else if (effectiveBrake) {
    if (state.speed > 0.25) {
      state.speed = Math.max(0, state.speed - BRAKE_DECEL * (.68+.20*loadFactor) * dt);
      state.isBraking = true;
    } else if (!doorLockedOpen) {
      state.speed = Math.max(MAX_REVERSE_MS, state.speed - ACCEL_RATE * 0.68 * dt);
      state.isReversing = true;
    } else {
      state.speed = 0;
    }
  } else {
    if (Math.abs(state.speed) < 0.08) {
      state.speed = 0;
    } else {
      const sign = Math.sign(state.speed);
      state.speed -= sign * COAST_DRAG * (.32+.48*speedRatio*speedRatio) * dt;
      if (Math.sign(state.speed) !== sign) state.speed = 0;
    }
  }

  const accelMs2 = (state.speed - prevSpeed) / Math.max(0.005, dt);
  const targetPitch = Math.max(-0.04, Math.min(0.04, accelMs2 * 0.005));
  const targetRoll = Math.max(-0.045, Math.min(0.045, -state.steerAngle * state.speed * state.speed * .004));
  state.pitch += (targetPitch - state.pitch) * Math.min(1, 8 * dt);
  state.roll += (targetRoll - state.roll) * Math.min(1, 8 * dt);

  if (Math.abs(state.speed) > 0.01) {
    const angularVel = (state.speed / WHEELBASE) * Math.tan(state.steerAngle);
    state.heading -= angularVel * dt;
    const fwdX = Math.sin(state.heading);
    const fwdZ = -Math.cos(state.heading);
    state.x += fwdX * state.speed * dt;
    state.z += fwdZ * state.speed * dt;
    state.wheelSpinAccum = (state.speed * dt) / 0.34;
  } else {
    state.wheelSpinAccum = 0;
  }

  // Clamp within GTA-style Merkato district boundary box
  let collision: CollisionEvent | null = null;
  if (
    state.x < DISTRICT_BOUNDS.minX - 4 ||
    state.x > DISTRICT_BOUNDS.maxX + 4 ||
    state.z < DISTRICT_BOUNDS.minZ - 4 ||
    state.z > DISTRICT_BOUNDS.maxZ + 4
  ) {
    state.x = Math.max(DISTRICT_BOUNDS.minX - 4, Math.min(DISTRICT_BOUNDS.maxX + 4, state.x));
    state.z = Math.max(DISTRICT_BOUNDS.minZ - 4, Math.min(DISTRICT_BOUNDS.maxZ + 4, state.z));
    if (Math.abs(state.speed) > 1.2) {
      collision = { severity: Math.min(1, Math.abs(state.speed) / 8), kind: 'roadblock' };
      state.speed *= 0.25;
    }
  }

  const fwdX = Math.sin(state.heading);
  const fwdZ = -Math.cos(state.heading);
  const probes: [number, number][] = [
    [state.x + fwdX * (VEHICLE_HALF_L - 0.95), state.z + fwdZ * (VEHICLE_HALF_L - 0.95)],
    [state.x - fwdX * (VEHICLE_HALF_L - 0.95), state.z - fwdZ * (VEHICLE_HALF_L - 0.95)],
  ];
  const probeR = VEHICLE_HALF_W + 0.05;

  // Check building footprints
  for (const b of world.buildings) {
    if (b.kind === 'mosque' || b.kind === 'church') {
      const heroR = b.kind === 'mosque' ? 32 : 20;
      const dx = state.x - b.cx;
      const dz = state.z - b.cz;
      const dist = Math.hypot(dx, dz);
      if (dist < heroR + probeR && dist > 0.01) {
        const pen = heroR + probeR - dist;
        state.x += (dx / dist) * pen;
        state.z += (dz / dist) * pen;
        const sev = Math.min(1, Math.abs(state.speed) / 8);
        if (sev > 0.14) collision = { severity: sev, kind: 'building' };
        state.speed *= 0.35;
      }
      continue;
    }

    for (const [px, pz] of probes) {
      const res = resolveCircleVsFootprint(px, pz, probeR, b);
      if (res.hit) {
        state.x += res.nx * res.pen;
        state.z += res.nz * res.pen;
        const sev = Math.min(1, Math.abs(state.speed) / 8);
        if (sev > 0.14 && (!collision || sev > collision.severity)) {
          collision = { severity: sev, kind: 'building',nx:res.nx,nz:res.nz };
        }
        state.speed *= 0.35;
      }
    }
  }

  // Check GTA-style perimeter roadblock Jersey barriers
  for (const rb of roadblockColliders) {
    for (const [px, pz] of probes) {
      const dx = px - rb.x;
      const dz = pz - rb.z;
      const d = Math.hypot(dx, dz);
      const minD = probeR + rb.radius;
      if (d < minD && d > 0.001) {
        const pen = minD - d;
        state.x += (dx / d) * pen;
        state.z += (dz / d) * pen;
        const sev = Math.min(1, Math.abs(state.speed) / 7);
        if (sev > 0.12 && (!collision || sev > collision.severity)) {
          collision = { severity: sev, kind: 'roadblock' };
        }
        state.speed *= 0.2;
      }
    }
  }

  for(const other of [...trafficVehicles.filter(v=>v.active),...parkedBodies]){
    const hit=bodyContact(state,other);
    if(!hit)continue;
    state.x+=hit.nx*(hit.depth+.003);state.z+=hit.nz*(hit.depth+.003);
    const vehicle=other as Partial<TrafficVehicle>;
    const relativeX=fwdX*state.speed-Math.sin(other.heading)*(vehicle.currentSpeed??0);
    const relativeZ=fwdZ*state.speed+Math.cos(other.heading)*(vehicle.currentSpeed??0);
    const severity=Math.min(1,Math.max(0,-relativeX*hit.nx-relativeZ*hit.nz)/7);
    if(severity>.12&&(!collision||severity>collision.severity))collision={severity,nx:hit.nx,nz:hit.nz,kind:vehicle.active?'traffic':'parked'};
    state.speed*=.32;if(vehicle.active)vehicle.currentSpeed=0;
  }
  // Check parked vehicles & handcarts
  for (const pc of parkedColliders) {
    if(parkedBodies.some(b=>b.x===pc.x&&b.z===pc.z))continue;
    for (const [px, pz] of probes) {
      const dx = px - pc.x;
      const dz = pz - pc.z;
      const d = Math.hypot(dx, dz);
      const minD = probeR + pc.radius;
      if (d < minD && d > 0.001) {
        const pen = minD - d;
        state.x += (dx / d) * pen;
        state.z += (dz / d) * pen;
        const sev = Math.min(1, Math.abs(state.speed) / 7);
        if (sev > 0.15 && (!collision || sev > collision.severity)) {
          collision = { severity: sev, kind: 'parked' };
        }
        state.speed *= 0.35;
      }
    }
  }

  // Check Pedestrian Collisions (crush / knock aside with momentum!)
  const pedImpacts: PedestrianImpact[] = [];
  const absSpd = Math.abs(state.speed);
  if (absSpd > 0.9 && pedestrians.length > 0) {
    for (const ped of pedestrians) {
      if (!ped.group.visible || ped.hitCooldown > 0 || ped.knockedTimer > 0.5) continue;
      const hit=contact(ped.x,ped.z,.34,state);
      if(!hit)continue;
      const driveDir=Math.sign(state.speed);
      const impulse=Math.min(6,Math.max(1.4,absSpd*.62));
      ped.x+=hit.nx*(hit.depth+.005);ped.z+=hit.nz*(hit.depth+.005);
      pedImpacts.push({ped,vx:(fwdX*driveDir*.48+hit.nx*.72)*impulse,
        vz:(fwdZ*driveDir*.48+hit.nz*.72)*impulse,impactSpeed:absSpd});
      state.speed*=.78;
    }
  }

  const closest = findClosestRoutePoint(world.route, state.x, state.z, state.routeS);
  state.routeS = closest.s;
  state.offRouteDist = closest.dist;

  return { collision, pedImpacts };
}

export function recoverToNearestRoute(state: MinibusPhysicsState, world: MerkatoWorldData): void {
  const closest = findClosestRoutePoint(world.route, state.x, state.z, state.routeS);
  const pt = sampleRouteAtS(world.route, closest.s);
  const rightX = Math.cos(pt.heading);
  const rightZ = Math.sin(pt.heading);
  state.x = pt.x + rightX * 1.4;
  state.z = pt.z + rightZ * 1.4;
  state.heading = pt.heading;
  state.speed = 0;
  state.steerAngle = 0;
  state.pitch = 0;
  state.roll = 0;
  state.routeS = pt.s;
  state.offRouteDist = 1.4;
}
