import {bodyContact,contact,separatePerson,type Body} from '../vehicleContact';
import {trafficVehicle} from './trafficVehicles';
import {makeFigure as createPersonMesh} from './figures';
export {createPersonMesh};
import {makeCrossing,signalState} from './crossing';
import * as THREE from 'three';
import { sampleRouteAtS, type MerkatoWorldData } from '../../data/merkatoRoutes';
import type { TextureBundle } from '../textures';

export type TrafficDensity = 'low' | 'normal' | 'busy';

export interface TrafficVehicle extends Body {
  wheels:THREE.Group[];
  group: THREE.Group;
  x: number;
  z: number;
  heading: number;
  s: number;
  baseSpeed: number;
  currentSpeed: number;
  laneOffset: number;
  brakeLightMat: THREE.MeshStandardMaterial;
  active: boolean;
}

export interface PedestrianActor {
  group: THREE.Group;
  baseX: number;
  baseZ: number;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  span: number;
  phase: number;
  signalOffset?:number;
  speed: number;
  isCrossing: boolean;
  scaredTimer: number;
  knockedTimer: number;
  hitCooldown: number;
  vx: number;
  vz: number;
  fallRot: number;
  spinAngle: number;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
}

export interface StopPassengerCluster {
  stopId: string;
  group: THREE.Group;
  peds: THREE.Group[];
  setVisibleCount: (n: number) => void;
  setBoardingProgress: (t: number,door?:THREE.Vector3) => void;
}

export interface LivingMarketSystem {
  group: THREE.Group;
  trafficVehicles: TrafficVehicle[];
  pedestrians: PedestrianActor[];
  parkedBodies:Body[];
  parkedColliders: { x: number; z: number; radius: number }[];
  stopClusters: Map<string, StopPassengerCluster>;
  setDensity: (density: TrafficDensity) => void;
  triggerHornReaction: (px: number, pz: number) => void;
  greetNear: (px: number, pz: number) => boolean;
  knockPedestrian: (ped: PedestrianActor, impulseX: number, impulseZ: number, speedMs: number) => void;
  update: (
    dt: number,
    playerX: number,
    playerZ: number,
    playerSpeedMs: number,
    elapsed: number, taxi:Body
  ) => void;
  dispose: () => void;
}

function createHandcart(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5634, roughness: 0.88 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e2022, roughness: 0.88 });
  const sackMat = new THREE.MeshStandardMaterial({ color: 0xc7ab7c, roughness: 0.9 });

  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 1.8), woodMat);
  bed.position.y = 0.52;
  bed.castShadow = true;
  g.add(bed);

  for (const [hx, hz] of [
    [-0.45, 1.15],
    [0.45, 1.15],
  ]) {
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.8), woodMat);
    handle.position.set(hx, 0.68, hz);
    handle.rotation.x = -0.25;
    g.add(handle);
  }
  for (const wx of [-0.62, 0.62]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.1, 14), tireMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, 0.36, 0);
    g.add(wheel);
  }
  const sack1 = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.38, 1.1), sackMat);
  sack1.position.set(0, 0.78, -0.1);
  g.add(sack1);
  return g;
}

interface DustPuff {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export function createLivingMarket(world: MerkatoWorldData, textures: TextureBundle): LivingMarketSystem {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x6b422e, roughness: 0.8 });

  // 1. Moving traffic along the mapped route
  const trafficVehicles: TrafficVehicle[] = [];
  const vehicleSpecs: { s: number; kind: 'minibus' | 'lada' | 'isuzu'; speed: number; offset: number }[] = [
    { s: 33, kind: 'lada', speed: 5.4, offset: 1.0 },
    { s: 89, kind: 'minibus', speed: 6.2, offset: 1.1 },
    { s: 130, kind: 'minibus', speed: 7.4, offset: 0.5 },
    { s: 290, kind: 'lada', speed: 8.2, offset: -0.4 },
    { s: 470, kind: 'minibus', speed: 6.8, offset: 0.4 },
    { s: 680, kind: 'isuzu', speed: 6.1, offset: 0.2 },
    { s: 940, kind: 'minibus', speed: 7.5, offset: -0.3 },
    { s: 1180, kind: 'lada', speed: 8.0, offset: 0.5 },
    { s: 1450, kind: 'minibus', speed: 7.2, offset: -0.2 },
    { s: 1740, kind: 'lada', speed: 7.9, offset: 0.4 },
    { s: 2040, kind: 'minibus', speed: 6.9, offset: 0.3 },
    { s: 2340, kind: 'isuzu', speed: 6.3, offset: -0.3 },
  ];

  vehicleSpecs.forEach((spec,index) => {
    const { group: vg, brakeLightMat,wheels } = trafficVehicle(spec.kind, textures.contactShadow,index);
    const pt = sampleRouteAtS(world.route, spec.s);
    const rightX = Math.cos(pt.heading);
    const rightZ = Math.sin(pt.heading);
    const x = pt.x + rightX * spec.offset;
    const z = pt.z + rightZ * spec.offset;
    vg.position.set(x, 0, z);
    vg.rotation.y = -pt.heading;
    group.add(vg);
    trafficVehicles.push({
      group: vg,wheels,halfWidth:spec.kind==='isuzu'?.99:.89,halfLength:spec.kind==='lada'?1.98:spec.kind==='isuzu'?2.46:2.26,
      x,
      z,
      heading: pt.heading,
      s: spec.s,
      baseSpeed: spec.speed,
      currentSpeed: spec.speed,
      laneOffset: spec.offset,
      brakeLightMat,
      active: true,
    });
  });

  // 2. Parked Minibuses, Handcarts & Market Umbrellas along wide market shoulders (strictly outside main lane!)
  const parkedBodies:Body[]=[];
  const parkedColliders: { x: number; z: number; radius: number }[] = [];
  const parkedSList = [17,41,65, 390, 820, 1280, 1620, 2220];
  parkedSList.forEach((ps, idx) => {
    const pt = sampleRouteAtS(world.route, ps);
    const rightX = Math.cos(pt.heading);
    const rightZ = Math.sin(pt.heading);
    const px = pt.x + rightX * 4.4;
    const pz = pt.z + rightZ * 4.4;
    if (idx % 2 === 0) {
      const { group: parkedVan } = trafficVehicle('minibus', textures.contactShadow,idx);
      parkedVan.position.set(px, 0, pz);
      parkedVan.rotation.y = -pt.heading;
      group.add(parkedVan);
      parkedBodies.push({x:px,z:pz,heading:pt.heading});
      parkedColliders.push({ x: px, z: pz, radius: 1.55 });
    } else {
      const cart = createHandcart();
      cart.position.set(px, 0, pz);
      cart.rotation.y = -pt.heading + 0.15;
      group.add(cart);
      parkedColliders.push({ x: px, z: pz, radius: 1.0 });
    }
  });

  // Market umbrellas on outer sidewalk shoulders (safe offset 5.7m left/right of route)
  const umbrellaColors = [0xe11d48, 0x0284c7, 0xd97706, 0x16a34a];
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 });
  const umbPoleGeo = new THREE.CylinderGeometry(0.04, 0.04, 2.4, 6);
  const umbTopGeo = new THREE.ConeGeometry(1.35, 0.55, 8);
  for (let s = 95; s < world.totalRouteLength - 80; s += 190) {
    const pt = sampleRouteAtS(world.route, s);
    const rightX = Math.cos(pt.heading);
    const rightZ = Math.sin(pt.heading);
    const side = (Math.round(s) % 380 < 190 ? -1 : 1) * 5.85;
    const ux = pt.x + rightX * side;
    const uz = pt.z + rightZ * side;

    const uGroup = new THREE.Group();
    uGroup.position.set(ux, 0, uz);
    const pole = new THREE.Mesh(umbPoleGeo, poleMat);
    pole.position.y = 1.2;
    uGroup.add(pole);
    const canopyMat = new THREE.MeshStandardMaterial({
      color: umbrellaColors[Math.round(s) % umbrellaColors.length],
      roughness: 0.72,
    });
    const canopy = new THREE.Mesh(umbTopGeo, canopyMat);
    canopy.position.y = 2.45;
    canopy.castShadow = true;
    uGroup.add(canopy);
    group.add(uGroup);
  }

  // 3. Pedestrians & Shoppers (sidewalks + pedestrian-only lanes + crossing spots)
  const pedestrians: PedestrianActor[] = [];
  const palette = [0x1d4ed8, 0xb91c1c, 0x047857, 0xd97706, 0x6d28d9, 0x374151, 0xbe185d];

  const signals:{s:number;x:number;z:number;offset:number;rig:ReturnType<typeof makeCrossing>}[]=[];
  const makeOfficer=()=>{
    const officer=createPersonMesh(0xa7bc79,null,false,skinMat).group;
    const cap=new THREE.Mesh(new THREE.CylinderGeometry(.14,.14,.08,10),new THREE.MeshStandardMaterial({color:0xf4f0e2}));
    cap.position.set(0,1.51,.015);officer.add(cap);
    const belt=new THREE.Mesh(new THREE.BoxGeometry(.36,.08,.25),new THREE.MeshStandardMaterial({color:0xf0e7c8}));belt.position.y=.89;officer.add(belt);
    return officer;
  };
  for (let s = 45; s < world.totalRouteLength - 40; s += 23) {
    const pt = sampleRouteAtS(world.route, s);
    const rightX = Math.cos(pt.heading);
    const rightZ = Math.sin(pt.heading);
    const fwdX = Math.sin(pt.heading);
    const fwdZ = -Math.cos(pt.heading);

    const isCrossing = (s-45)%322===0 && signals.every(k=>Math.hypot(k.x-pt.x,k.z-pt.z)>55);
    let span=5.6;
    if(isCrossing){
      let best=Infinity;
      for(const road of world.drivableRoads)for(let j=1;j<road.pts.length;j++){
        const [x,z]=road.pts[j-1],[xx,zz]=road.pts[j],dx=xx-x,dz=zz-z;
        const f=THREE.MathUtils.clamp(((pt.x-x)*dx+(pt.z-z)*dz)/(dx*dx+dz*dz||1),0,1);
        const d=Math.hypot(pt.x-x-f*dx,pt.z-z-f*dz);
        if(d<best){best=d;span=road.width/2+.35;}
      }
      const rig=makeCrossing(pt.x,pt.z,pt.heading,2*(span-.35),makeOfficer());
      signals.push({s,x:pt.x,z:pt.z,offset:signals.length*5,rig});group.add(rig.group);
    }
    const side = isCrossing ? 0 : s % 92 < 46 ? 1 : -1;
    const baseX = pt.x + rightX * (isCrossing ? 0 : side * 4.4);
    const baseZ = pt.z + rightZ * (isCrossing ? 0 : side * 4.4);

    const { group: pg, legL, legR } = createPersonMesh(
      palette[pedestrians.length % palette.length],
      pedestrians.length % 2 === 0 ? 0xf5f2eb : null,
      pedestrians.length % 3 === 0,
      skinMat
    );
    pg.position.set(baseX, 0, baseZ);
    group.add(pg);

    pedestrians.push({
      group: pg,
      baseX,
      baseZ,
      x: baseX,
      z: baseZ,
      dirX: isCrossing ? rightX : fwdX,
      dirZ: isCrossing ? rightZ : fwdZ,
      span: isCrossing ? span : 3.5,
      signalOffset:signals.at(-1)?.offset,
      phase: (s * 0.17) % (Math.PI * 2),
      speed: isCrossing ? 1.15 : 1.0 + (pedestrians.length % 3) * 0.25,
      isCrossing,
      scaredTimer: 0,
      knockedTimer: 0,
      hitCooldown: 0,
      vx: 0,
      vz: 0,
      fallRot: 0,
      spinAngle: 0,
      legL,
      legR,
    });
  }

  for (const pedRoad of world.pedestrianRoads) {
    for (let i = 0; i < pedRoad.pts.length - 1; i++) {
      const [ax, az] = pedRoad.pts[i];
      const [bx, bz] = pedRoad.pts[i + 1];
      const mx = (ax + bx) * 0.5;
      const mz = (az + bz) * 0.5;
      const len = Math.hypot(bx - ax, bz - az) || 1;
      const { group: pg, legL, legR } = createPersonMesh(
        palette[pedestrians.length % palette.length],
        0xf5f2eb,
        true,
        skinMat
      );
      pg.position.set(mx, 0, mz);
      group.add(pg);
      pedestrians.push({
        group: pg,
        baseX: mx,
        baseZ: mz,
        x: mx,
        z: mz,
        dirX: (bx - ax) / len,
        dirZ: (bz - az) / len,
        span: Math.min(8, len * 0.4),
        phase: i,
        speed: 1.1,
        isCrossing: false,
        scaredTimer: 0,
        knockedTimer: 0,
        hitCooldown: 0,
        vx: 0,
        vz: 0,
        fallRot: 0,
        spinAngle: 0,
        legL,
        legR,
      });
    }
  }

  // 4. Waiting & Boarding Passenger Clusters at each Taxi Stop
  const stopClusters = new Map<string, StopPassengerCluster>();
  for (const stop of world.stops) {
    if (stop.isFinish) continue;
    const clusterGroup = new THREE.Group();
    const rightX = Math.cos(stop.heading);
    const rightZ = Math.sin(stop.heading);
    const waitX = stop.curbX + rightX * 2.1;
    const waitZ = stop.curbZ + rightZ * 2.1;
    clusterGroup.position.set(waitX, 0, waitZ);
    clusterGroup.rotation.y = -stop.heading;

    const peds: THREE.Group[] = [];
    for (let i = 0; i < 4; i++) {
      const { group: pg } = createPersonMesh(
        palette[(i + stop.routeIdx) % palette.length],
        i % 2 === 0 ? 0xf5f2eb : null,
        i === 2,
        skinMat
      );
      const localZ = (i - 1.5) * 1.1;
      const localX = (i % 2) * 0.45;
      pg.position.set(localX, 0, localZ);
      pg.rotation.y = -Math.PI / 2;
      pg.userData.homeX = localX;
      pg.userData.homeZ = localZ;
      clusterGroup.add(pg);
      peds.push(pg);
    }
    group.add(clusterGroup);

    stopClusters.set(stop.id, {
      stopId: stop.id,
      group: clusterGroup,
      peds,
      setVisibleCount: (n: number) => {
        peds.forEach((p, idx) => {
          p.visible = idx < n;
        });
      },
      setBoardingProgress: (t: number,door?:THREE.Vector3) => {
        const target=door?clusterGroup.worldToLocal(door.clone()):new THREE.Vector3(-1.45,0,0);
        const clamped = Math.max(0, Math.min(1, t));
        peds.forEach((p,idx) => {
          const hx = (p.userData.homeX as number) ?? 0;
          const hz = (p.userData.homeZ as number) ?? 0;
          const progress=THREE.MathUtils.clamp(clamped*2.6-idx*.44,0,1);
          p.position.set(THREE.MathUtils.lerp(hx,target.x,progress),Math.max(0,progress-.75)*1.5,THREE.MathUtils.lerp(hz,target.z,progress));
          const stride=progress>0&&progress<1?Math.sin(progress*14)*.34:0;
          p.children[0].rotation.x=stride;p.children[1].rotation.x=-stride;
          p.getObjectByName('leftArm')!.rotation.x=-stride*.7;p.getObjectByName('rightArm')!.rotation.x=stride*.7;
          if(progress>=1)p.visible=false;
        });
      },
    });
  }

  // 5. Pooled Impact Dust Puff Particles (InstancedMesh, zero GC)
  const MAX_PUFFS = 36;
  const puffGeo = new THREE.SphereGeometry(0.32, 6, 6);
  const puffMat = new THREE.MeshBasicMaterial({
    color: 0xd6c2a3,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const puffInst = new THREE.InstancedMesh(puffGeo, puffMat, MAX_PUFFS);
  puffInst.frustumCulled = false;
  group.add(puffInst);

  const puffs: DustPuff[] = Array.from({ length: MAX_PUFFS }, () => ({
    x: 0,
    y: -10,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    maxLife: 0.5,
  }));
  let puffCursor = 0;
  const puffDummy = new THREE.Object3D();

  const spawnDustBurst = (x: number, z: number) => {
    for (let i = 0; i < 10; i++) {
      const p = puffs[puffCursor];
      puffCursor = (puffCursor + 1) % MAX_PUFFS;
      const ang = (i / 10) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 1.8 + Math.random() * 2.5;
      p.x = x;
      p.y = 0.55;
      p.z = z;
      p.vx = Math.cos(ang) * spd;
      p.vy = 1.2 + Math.random() * 1.4;
      p.vz = Math.sin(ang) * spd;
      p.maxLife = 0.48 + Math.random() * 0.2;
      p.life = p.maxLife;
    }
  };

  const seller=createPersonMesh(0xac693e,0xe0c4a0,true,skinMat);
  const enforcer=makeOfficer();
  group.add(seller.group,enforcer);
  const scenePoint=sampleRouteAtS(world.route,25);
  let eventTime=-1,eventCooldown=0;
  let currentDensity: TrafficDensity = 'normal';

  const applyDensity = (density: TrafficDensity) => {
    currentDensity = density;
    const maxAi = density === 'low' ? 4 : density === 'normal' ? 7 : trafficVehicles.length;
    trafficVehicles.forEach((v, idx) => {
      v.active = idx < maxAi;
      v.group.visible = v.active;
    });
    const pedStep = density === 'low' ? 2 : 1;
    pedestrians.forEach((p, idx) => {
      p.group.visible = idx % pedStep === 0 || p.isCrossing;
    });
  };
  applyDensity('normal');

  return {
    group,
    trafficVehicles,
    pedestrians,
    parkedColliders,parkedBodies,
    stopClusters,
    setDensity: applyDensity,
    triggerHornReaction: (px, pz) => {
      for (const p of pedestrians) {
        const d = Math.hypot(p.x - px, p.z - pz);
        if (d < 22) {
          p.scaredTimer = 2.2;
        }
      }
    },
    greetNear: (px, pz) => {          // the nearest upright passer-by within 5 m slows down and turns to you
      let best: PedestrianActor | null = null, bd = 5;
      for (const p of pedestrians) { if (!p.group.visible || p.knockedTimer > 0) continue; const d = Math.hypot(p.x - px, p.z - pz); if (d < bd) { bd = d; best = p; } }
      if (best) { best.scaredTimer = 3; return true; }
      return false;
    },
    knockPedestrian: (ped, impulseX, impulseZ, speedMs) => {
      ped.vx = impulseX;
      ped.vz = impulseZ;
      ped.knockedTimer = speedMs >= 2.2 ? 3.4 : 1.1;
      ped.hitCooldown = 1.5;
      ped.spinAngle = Math.atan2(impulseX, impulseZ);
      spawnDustBurst(ped.x, ped.z);
    },
    update: (dt, playerX, playerZ, playerSpeedMs, elapsed,taxi) => {
      for(const light of signals)light.rig.update(elapsed,light.offset);
      // A localized fictional enforcement encounter. Both actors stay on the pavement.
      const distance=Math.hypot(playerX-scenePoint.x,playerZ-scenePoint.z);
      eventCooldown=Math.max(0,eventCooldown-dt);
      if(eventTime<0 && eventCooldown===0 && distance<36){eventTime=0;eventCooldown=90;}
      if(eventTime>=0){eventTime+=dt;if(eventTime>18)eventTime=-1;}
      const f=Math.sin(scenePoint.heading),g=-Math.cos(scenePoint.heading);
      for(const [i,actor] of [seller.group,enforcer].entries()){
        const t=Math.max(0,eventTime-i*.8);
        const along=(i?-3:0)+(t<5?t*1.7:t<11?8.5:Math.max(0,8.5-(t-11)*1.3));
        actor.position.set(scenePoint.x+f*along+g*5.5,0,scenePoint.z+g*along-f*5.5);
        actor.rotation.y=Math.atan2(f,g)+(t>11?Math.PI:0);
        const stride=eventTime>=0 && (t<5 || t>11)?Math.sin(t*10)*.55:0;
        actor.children[0].rotation.x=stride;actor.children[1].rotation.x=-stride;
      }
      // Update traffic along route
      for (let i = 0; i < trafficVehicles.length; i++) {
        const v = trafficVehicles[i];
        if (!v.active) continue;

        let targetSpeed = v.baseSpeed;
        for(const stop of signals){
          const ahead=(stop.x-v.x)*Math.sin(v.heading)-(stop.z-v.z)*Math.cos(v.heading);
          const lateral=Math.abs((stop.x-v.x)*Math.cos(v.heading)+(stop.z-v.z)*Math.sin(v.heading));
          const state=signalState(elapsed,stop.offset);
          if(lateral<3.5 && ahead>2.5 && ahead<22 && (state.red||state.amber))targetSpeed=Math.min(targetSpeed,Math.max(0,(ahead-4)*.9));
        }
        const dxP = playerX - v.x;
        const dzP = playerZ - v.z;
        const distP = Math.hypot(dxP, dzP);
        const fwdX = Math.sin(v.heading);
        const fwdZ = -Math.cos(v.heading);
        const dotP = dxP * fwdX + dzP * fwdZ;
        if (distP < 20 && dotP > 0 && Math.abs(dxP*fwdZ-dzP*fwdX)<1.65) {
          targetSpeed = Math.min(targetSpeed, Math.max(0, (distP - 6.8) * 1.2));
        }

        for (let j = 0; j < trafficVehicles.length; j++) {
          if (i === j || !trafficVehicles[j].active) continue;
          const o = trafficVehicles[j];
          const dxO = o.x - v.x;
          const dzO = o.z - v.z;
          const distO = Math.hypot(dxO, dzO);
          if (distO < 22 && dxO * fwdX + dzO * fwdZ > 0 && Math.abs(dxO*fwdZ-dzO*fwdX)<1.7) {
            targetSpeed = Math.min(targetSpeed, Math.max(0, (distO - 6.5) * 1.1));
          }
        }

        for (const p of pedestrians) {
          if (!p.group.visible) continue;
          const distPed = Math.hypot(p.x - v.x, p.z - v.z);
          if (distPed < 10 && Math.abs((p.x-v.x)*fwdZ-(p.z-v.z)*fwdX)<1.5 && (p.x - v.x) * fwdX + (p.z - v.z) * fwdZ > 0) {
            targetSpeed = 0;
            break;
          }
        }

        const isBraking = targetSpeed < v.currentSpeed - 0.5 || targetSpeed < 0.5;
        v.brakeLightMat.emissiveIntensity = isBraking ? 1.6 : 0.2;
        v.currentSpeed+=THREE.MathUtils.clamp(targetSpeed-v.currentSpeed,-5.8*dt,2.2*dt);

        v.s += v.currentSpeed * dt;
        if (v.s > world.totalRouteLength) v.s -= world.totalRouteLength;

        const pt = sampleRouteAtS(world.route, v.s);
        const rightX = Math.cos(pt.heading);
        const rightZ = Math.sin(pt.heading);
        const proposed={...v,x:pt.x+rightX*v.laneOffset,z:pt.z+rightZ*v.laneOffset,heading:pt.heading};
        if(contact(playerX,playerZ,.33,proposed)||bodyContact(proposed,taxi)
          ||parkedBodies.some(b=>bodyContact(proposed,b))
          ||trafficVehicles.some(o=>o!==v&&o.active&&bodyContact(proposed,o))
          ||pedestrians.some(p=>p.group.visible&&contact(p.x,p.z,.32,proposed))){
          v.s-=v.currentSpeed*dt;if(v.s<0)v.s+=world.totalRouteLength;v.currentSpeed=0;continue;
        }
        v.x = pt.x + rightX * v.laneOffset;
        v.z = pt.z + rightZ * v.laneOffset;
        v.heading = pt.heading;
        v.group.position.set(v.x, 0, v.z);
        v.group.rotation.y = -v.heading;
        for(const wheel of v.wheels)wheel.rotation.x-=v.currentSpeed*dt/.329;
      }

      const solids=[taxi,...parkedBodies,...trafficVehicles.filter(v=>v.active)];
      // Update pedestrians (walking + physical knockdown / crush tumble recovery)
      for (const p of pedestrians) {
        if (!p.group.visible) continue;
        if (p.hitCooldown > 0) p.hitCooldown = Math.max(0, p.hitCooldown - dt);
        if (p.scaredTimer > 0) p.scaredTimer = Math.max(0, p.scaredTimer - dt);

        if (p.knockedTimer > 0) {
          p.knockedTimer = Math.max(0, p.knockedTimer - dt);
          p.x += p.vx * dt;
          p.z += p.vz * dt;
          const damp = Math.exp(-4.8 * dt);
          p.vx *= damp;
          p.vz *= damp;

          let hopY = 0;
          if (p.knockedTimer > 0.7) {
            // Knocked flat onto ground (first 0.4s hops slightly)
            const elapsedKnock = 3.4 - p.knockedTimer;
            if (elapsedKnock < 0.45) {
              hopY = Math.sin((elapsedKnock / 0.45) * Math.PI) * 0.42;
            }
            p.fallRot = Math.min(Math.PI * 0.48, p.fallRot + dt * 9.5);
          } else {
            // Getting back up
            p.fallRot = Math.max(0, p.fallRot - dt * 2.5);
            // Smoothly return base anchor near settled position or sidewalk
            p.x += (p.baseX - p.x) * Math.min(1, dt * 1.4);
            p.z += (p.baseZ - p.z) * Math.min(1, dt * 1.4);
          }

          separatePerson(p,solids,.36);
          p.group.position.set(p.x, hopY + (p.fallRot / (Math.PI * 0.48)) * 0.16, p.z);
          p.group.rotation.set(p.fallRot, p.spinAngle, 0);
          p.legL.rotation.x = p.fallRot * 0.25;
          p.legR.rotation.x = -p.fallRot * 0.25;
          continue;
        }

        // Upright walking behavior
        p.fallRot = 0;
        const distPlayer = Math.hypot(p.x - playerX, p.z - playerZ);
        let speedScale = 1;
        let offset:number,cosDir:number;
        if(p.isCrossing){
          const state=signalState(elapsed,p.signalOffset??0);
          cosDir=state.reverse?-1:1;
          offset=(state.crossing*2-1)*p.span*cosDir;
          speedScale=state.walk?1:0;
        }else{
          const mind=p.group.userData;
          if(mind.decideAt===undefined)mind.decideAt=elapsed+2+Math.random()*12;
          if(elapsed>=mind.decideAt){
            mind.waitUntil=elapsed+Math.random()*2.8;mind.decideAt=elapsed+5+Math.random()*13;
            mind.pace=.82+Math.random()*.34;
          }
          speedScale=elapsed<(mind.waitUntil??0)?0:p.scaredTimer>0?.15:(mind.pace??1);
          p.phase+=dt*p.speed*speedScale*.4;
          offset=Math.sin(p.phase)*p.span;
          cosDir=Math.cos(p.phase)>=0?1:-1;
        }
        const oldX=p.x,oldZ=p.z;
        const goalX=p.baseX+p.dirX*offset,goalZ=p.baseZ+p.dirZ*offset;
        const dx=goalX-p.x,dz=goalZ-p.z,d=Math.hypot(dx,dz);
        const step=Math.min(d,dt*(p.isCrossing?2.3:1.65));
        if(d>.001){
          p.x+=dx/d*step;p.z+=dz/d*step;
          for(const b of solids){
            const edge=contact(p.x,p.z,.40,b);if(!edge)continue;
            const ahead=dx*(-edge.nz)+dz*edge.nx;
            const side=Math.abs(ahead)>.01?Math.sign(ahead):1;
            p.x-=edge.nz*side*step;p.z+=edge.nx*side*step;break;
          }
        }
        separatePerson(p,solids);
        p.group.position.set(p.x, 0, p.z);
        const watching=!p.isCrossing&&p.scaredTimer>0&&distPlayer<20;
        const face=watching?Math.atan2(playerX-p.x,playerZ-p.z):Math.atan2(p.dirX*cosDir,p.dirZ*cosDir);
        const turn=face-p.group.rotation.y;
        p.group.rotation.set(0,p.group.rotation.y+Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-8*dt)),0);
        const distance=Math.min(.32,Math.hypot(p.x-oldX,p.z-oldZ));
        const gait=(p.group.userData.gait??p.phase)+distance*5.6;p.group.userData.gait=gait;
        const swing=Math.sin(gait)*.43*Math.min(1,distance/Math.max(.001,dt));
        p.legL.rotation.x = swing;
        p.legR.rotation.x = -swing;
        p.legL.children[0].rotation.x=Math.max(0,swing)*.85;
        p.legR.children[0].rotation.x=Math.max(0,-swing)*.85;
        p.group.getObjectByName('leftArm')!.rotation.x=-swing*.72;
        p.group.getObjectByName('rightArm')!.rotation.x=swing*.72;
      }

      // Update dust puffs
      for (let i = 0; i < MAX_PUFFS; i++) {
        const pf = puffs[i];
        if (pf.life > 0) {
          pf.life = Math.max(0, pf.life - dt);
          pf.x += pf.vx * dt;
          pf.y += pf.vy * dt;
          pf.z += pf.vz * dt;
          pf.vy -= 2.2 * dt;
          const t = pf.life / pf.maxLife;
          const scale = (1 - t) * 1.4 + 0.4;
          puffDummy.position.set(pf.x, Math.max(0.15, pf.y), pf.z);
          puffDummy.scale.setScalar(scale * t);
        } else {
          puffDummy.position.set(0, -20, 0);
          puffDummy.scale.setScalar(0.001);
        }
        puffDummy.updateMatrix();
        puffInst.setMatrixAt(i, puffDummy.matrix);
      }
      puffInst.instanceMatrix.needsUpdate = true;

      void currentDensity;
    },
    dispose: () => {
      puffGeo.dispose();
      puffMat.dispose();
      poleMat.dispose();
      umbPoleGeo.dispose();
      umbTopGeo.dispose();
    },
  };
}
