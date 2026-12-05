import { buildStreetSurfaces } from './streetSurfaces';
import { buildMarketFrontages } from './marketFrontages';
import * as THREE from 'three';
import type { BuildingFootprint, MerkatoWorldData, RoadSegment, TaxiStop } from '../../data/merkatoRoutes';
import type { TextureBundle } from '../textures';

export interface StopVisual {
  stop: TaxiStop;
  bayMesh: THREE.Mesh;
  bayMat: THREE.MeshBasicMaterial;
  beaconMesh: THREE.Mesh;
}

export interface RoadblockCollider {
  x: number;
  z: number;
  radius: number;
}

export interface MerkatoSceneAssets {
  worldGroup: THREE.Group;
  blocksStall:(x:number,z:number,r:number)=>boolean;
  sellerDistance:(x:number,z:number)=>number;
  setNight:(strength:number)=>void;
  nearShop:(x:number,z:number)=>boolean;
  updateShops:(time:number,x:number,z:number,horn:boolean)=>void;
  stopVisuals: Map<string, StopVisual>;
  roadblockColliders: RoadblockCollider[];
  roadblockBeacons: THREE.Mesh[];
  dispose: () => void;
}

export const DISTRICT_BOUNDS = {
  minX: -665,
  maxX: 250,
  minZ: -295,
  maxZ: 310,
};

function pointToSegDistSq(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return (px - ax) ** 2 + (pz - az) ** 2;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq));
  const dx = px - (ax + t * vx);
  const dz = pz - (az + t * vz);
  return dx * dx + dz * dz;
}

function minDistToRoute(world: MerkatoWorldData, px: number, pz: number): number {
  let best = Infinity;
  for (let i = 0; i < world.route.length - 1; i++) {
    const a = world.route[i];
    const b = world.route[i + 1];
    const dSq = pointToSegDistSq(px, pz, a.x, a.z, b.x, b.z);
    if (dSq < best) best = dSq;
  }
  return Math.sqrt(best);
}

function createAnwarGrandMosque(b: BuildingFootprint, textures: TextureBundle): THREE.Group {
  const group = new THREE.Group();
  group.position.set(b.cx, 0, b.cz);
  group.rotation.y = -b.angle;

  const whitePlaster = new THREE.MeshStandardMaterial({
    map: textures.mosqueWall,
    roughness: 0.72,
  });
  const solidWhite = new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.74 });
  const emeraldGreen = new THREE.MeshStandardMaterial({ color: 0x1a6842, roughness: 0.56 });
  const domeTeal = new THREE.MeshStandardMaterial({ color: 0x2f7d64, roughness: 0.42, metalness: 0.14 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9b043, roughness: 0.28, metalness: 0.85 });
  const minaretMat = new THREE.MeshStandardMaterial({ map: textures.minaretTile, roughness: 0.68 });
  const zincMat = new THREE.MeshStandardMaterial({ map: textures.corrugatedZinc, roughness: 0.58, metalness: 0.35 });
  const elecBayMat = new THREE.MeshStandardMaterial({ map: textures.shopInteriorBays[1], roughness: 0.65 });

  const w = Math.min(84, b.width * 0.76);
  const d = Math.min(72, b.depth * 0.72);

  // Raised marble/concrete courtyard plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 6, 0.7, d + 6), solidWhite);
  plinth.position.y = 0.35;
  plinth.receiveShadow = true;
  group.add(plinth);

  // Main Prayer Hall
  const hallH = 11.5;
  const hall = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, hallH, d * 0.72), whitePlaster);
  hall.position.set(-w * 0.05, 0.7 + hallH / 2, 0);
  hall.castShadow = true;
  hall.receiveShadow = true;
  group.add(hall);

  // Signature deep emerald-green scalloped parapet crown around prayer hall
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(w * 0.8, 2.2, d * 0.74), emeraldGreen);
  parapet.position.set(-w * 0.05, 0.7 + hallH + 1.0, 0);
  parapet.castShadow = true;
  group.add(parapet);

  for (let x = -w * 0.36; x <= w * 0.3; x += 3.6) {
    const merlon = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.5, 4), emeraldGreen);
    merlon.position.set(x, 0.7 + hallH + 2.6, d * 0.37);
    merlon.rotation.y = Math.PI / 4;
    group.add(merlon);

    const merlonEast = merlon.clone();
    merlonEast.position.set(w * 0.35, 0.7 + hallH + 2.6, (x / w) * d * 0.8);
    group.add(merlonEast);
  }

  // East Colonnade Porch facing Tesema Aba Kemaw Street
  const porch = new THREE.Mesh(new THREE.BoxGeometry(8.5, 8.0, d * 0.7), whitePlaster);
  porch.position.set(w * 0.39, 4.7, 0);
  porch.castShadow = true;
  group.add(porch);

  // Central Great Teal Dome + Crescent Finial
  const centralDome = new THREE.Mesh(
    new THREE.SphereGeometry(9.5, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62),
    domeTeal
  );
  centralDome.position.set(-w * 0.05, 0.7 + hallH + 1.8, 0);
  centralDome.castShadow = true;
  group.add(centralDome);

  const finialPole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 3.8, 8), goldMat);
  finialPole.position.set(-w * 0.05, 0.7 + hallH + 12.6, 0);
  group.add(finialPole);
  const crescent = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.14, 8, 18, Math.PI * 1.45), goldMat);
  crescent.position.set(-w * 0.05, 0.7 + hallH + 14.5, 0);
  crescent.rotation.z = Math.PI * 0.25;
  group.add(crescent);

  for (const [tx, tz] of [
    [-w * 0.38, -d * 0.3],
    [w * 0.28, -d * 0.3],
    [-w * 0.38, d * 0.3],
    [w * 0.28, d * 0.3],
  ]) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.3, 4.2, 8), solidWhite);
    drum.position.set(tx, 0.7 + hallH + 2.8, tz);
    group.add(drum);
    const tDome = new THREE.Mesh(
      new THREE.SphereGeometry(3.2, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
      domeTeal
    );
    tDome.position.set(tx, 0.7 + hallH + 4.8, tz);
    group.add(tDome);
  }

  // Iconic Tall Stone-Tiled Minaret
  const mx = w * 0.38;
  const mz = -d * 0.24;
  const baseTower = new THREE.Mesh(new THREE.BoxGeometry(6.8, 17, 6.8), minaretMat);
  baseTower.position.set(mx, 8.5, mz);
  baseTower.castShadow = true;
  group.add(baseTower);

  const balc1 = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.9, 8.2), emeraldGreen);
  balc1.position.set(mx, 17.2, mz);
  group.add(balc1);

  const upperShaft = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 3.1, 11.5, 8), minaretMat);
  upperShaft.position.set(mx, 23.4, mz);
  upperShaft.castShadow = true;
  group.add(upperShaft);

  const balc2 = new THREE.Mesh(new THREE.CylinderGeometry(3.9, 3.9, 0.8, 12), emeraldGreen);
  balc2.position.set(mx, 29.3, mz);
  group.add(balc2);

  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 3.6, 8), solidWhite);
  lantern.position.set(mx, 31.4, mz);
  group.add(lantern);

  const minDome = new THREE.Mesh(
    new THREE.SphereGeometry(2.45, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.65),
    domeTeal
  );
  minDome.position.set(mx, 33.2, mz);
  group.add(minDome);

  const minSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 2.8, 8), goldMat);
  minSpire.position.set(mx, 36.2, mz);
  group.add(minSpire);

  // Streetfront Electronics Shop Row along the outer perimeter with open stocked bays
  const signTexList = textures.shopSigns;
  for (let i = 0; i < 4; i++) {
    const sz = -d * 0.3 + i * 11.5;
    const shopBody = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.8, 10.6), elecBayMat);
    shopBody.position.set(w * 0.49, 1.9, sz);
    shopBody.castShadow = true;
    group.add(shopBody);

    const roofAwning = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.24, 10.9), zincMat);
    roofAwning.position.set(w * 0.505, 4.0, sz);
    roofAwning.rotation.z = -0.14;
    group.add(roofAwning);

    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(0.25, 1.45, 9.6),
      new THREE.MeshStandardMaterial({ map: signTexList[i % signTexList.length], roughness: 0.45 })
    );
    signBoard.position.set(w * 0.54, 4.65, sz);
    group.add(signBoard);
  }

  return group;
}

function createRaguelChurch(b: BuildingFootprint, textures: TextureBundle): THREE.Group {
  const group = new THREE.Group();
  group.position.set(b.cx, 0, b.cz);
  group.rotation.y = -b.angle;

  const stoneMat = new THREE.MeshStandardMaterial({ map: textures.churchStone, roughness: 0.78 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xede2cb, roughness: 0.72 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x969a99, roughness: 0.52, metalness: 0.25 });
  const copperDome = new THREE.MeshStandardMaterial({ color: 0xa9acad, roughness: 0.35, metalness: 0.65 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe3b93c, roughness: 0.25, metalness: 0.88 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xd2c4ab, roughness: 0.84 });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(20, 21.5, 1.1, 8), creamMat);
  plinth.position.y = 0.55;
  plinth.receiveShadow = true;
  group.add(plinth);

  const mainBody = new THREE.Mesh(new THREE.CylinderGeometry(16.5, 17.0, 9.6, 8), stoneMat);
  mainBody.position.y = 1.1 + 4.8;
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  group.add(mainBody);

  for (const ang of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
    const porch = new THREE.Mesh(new THREE.BoxGeometry(5.2, 6.2, 3.2), creamMat);
    porch.position.set(Math.sin(ang) * 16.5, 4.2, Math.cos(ang) * 16.5);
    porch.rotation.y = ang;
    porch.castShadow = true;
    group.add(porch);
  }

  const lowerRoof = new THREE.Mesh(new THREE.ConeGeometry(19.2, 5.2, 8), roofMat);
  lowerRoof.position.y = 1.1 + 9.6 + 2.4;
  lowerRoof.castShadow = true;
  group.add(lowerRoof);

  const drum = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.0, 4.2, 8), creamMat);
  drum.position.y = 15.8;
  drum.castShadow = true;
  group.add(drum);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(5.6, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6),
    copperDome
  );
  dome.position.y = 17.8;
  dome.castShadow = true;
  group.add(dome);

  const crossPost = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.2, 8), goldMat);
  crossPost.position.y = 24.4;
  group.add(crossPost);
  const crossBar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.32, 0.24), goldMat);
  crossBar.position.y = 25.1;
  group.add(crossBar);
  const crossRing = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.14, 8, 16), goldMat);
  crossRing.position.y = 25.1;
  group.add(crossRing);

  // A separate ochre bell tower with an open belfry breaks the sanctuary roofline.
  const tower = new THREE.Group();
  tower.position.set(13.5,0,9.5);
  const ochre = new THREE.MeshStandardMaterial({color:0xcfa650,roughness:0.88});
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(4.1,14.5,4.1),ochre);
  shaft.position.y=7.25;
  tower.add(shaft);
  for (const x of [-1.75,1.75]) for (const z of [-1.75,1.75]) {
    const pillar=new THREE.Mesh(new THREE.BoxGeometry(0.65,4.8,0.65),ochre);
    pillar.position.set(x,16.6,z);
    tower.add(pillar);
  }
  for (const angle of [0,Math.PI/2,Math.PI,Math.PI*1.5]) {
    const arch=new THREE.Mesh(new THREE.TorusGeometry(1.65,0.25,5,16,Math.PI),ochre);
    arch.rotation.y=angle;
    arch.position.set(Math.sin(angle)*1.75,17.45,Math.cos(angle)*1.75);
    tower.add(arch);
  }
  const cap=new THREE.Mesh(new THREE.ConeGeometry(3.4,3.9,4),roofMat);
  cap.rotation.y=Math.PI/4;
  cap.position.y=20.9;
  tower.add(cap);
  group.add(tower);

  const halfW = Math.min(34, b.width * 0.44);
  const halfD = Math.min(30, b.depth * 0.44);
  const wallH = 2.6;
  const wallSegs: [number, number, number, number][] = [
    [0, -halfD, halfW * 2, 0.7],
    [-halfW, 0, 0.7, halfD * 2],
    [halfW, 0, 0.7, halfD * 2],
    [-halfW * 0.56, halfD, halfW * 0.85, 0.7],
    [halfW * 0.56, halfD, halfW * 0.85, 0.7],
  ];
  for (const [wx, wz, ww, wd] of wallSegs) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, wallH, wd), wallMat);
    wall.position.set(wx, wallH / 2, wz);
    wall.castShadow = true;
    group.add(wall);
  }

  const gateArch = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.8, 1.1), creamMat);
  gateArch.position.set(0, 2.4, halfD);
  gateArch.castShadow = true;
  group.add(gateArch);

  const gateCross = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.4, 0.3), goldMat);
  gateCross.position.set(0, 5.5, halfD);
  group.add(gateCross);

  return group;
}

export function buildMerkatoWorldScene(world: MerkatoWorldData, textures: TextureBundle): MerkatoSceneAssets {
  const worldGroup = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const stopVisuals = new Map<string, StopVisual>();
  const roadblockColliders: RoadblockCollider[] = [];
  const roadblockBeacons: THREE.Mesh[] = [];

  // 1. Ground Terrain extending far beyond playable area + distant Entoto mountain rim
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0xb5afa4,
    map: textures.sidewalk,
    roughness: 0.94,
    metalness: 0.0,
  });
  disposables.push(groundMat);

  const groundGeo = new THREE.PlaneGeometry(3400, 3400);
  disposables.push(groundGeo);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  groundGeo.getAttribute('uv').array.set([0,425,425,425,0,0,425,0]);
  ground.receiveShadow = true;
  worldGroup.add(ground);

  worldGroup.add(buildStreetSurfaces(textures,disposables,world.drivableRoads));
  const dummy = new THREE.Object3D();
  const unitBoxGeo = new THREE.BoxGeometry(1,1,1);
  const steelStrutMat = new THREE.MeshStandardMaterial({color:0x495050,roughness:0.82});
  disposables.push(unitBoxGeo,steelStrutMat);
  const shops = world.buildings.filter(b => b.kind !== 'mosque' && b.kind !== 'church');
  const shopfronts=buildMarketFrontages(shops,world.roads,textures,disposables);
  worldGroup.add(shopfronts.group);
  for (const b of world.buildings) {
    if (b.kind === 'mosque') worldGroup.add(createAnwarGrandMosque(b,textures));
    if (b.kind === 'church') worldGroup.add(createRaguelChurch(b,textures));
  }

  // 5. Wooden Utility Poles + Streetlamp Arms + Overhead Power Wires along the route
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.15, 7.8, 6);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.92 });
  const armGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.8, 6);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff0b3 });
  const wireMat = new THREE.MeshBasicMaterial({ color: 0x1e2024 });
  const wireGeo = new THREE.CylinderGeometry(0.025, 0.025, 1, 4);
  wireGeo.rotateX(Math.PI / 2);
  disposables.push(poleGeo, poleMat, armGeo, lampMat, wireMat, wireGeo);

  const poleCoords: { x: number; z: number; heading: number }[] = [];
  for (let i = 0; i < world.route.length; i += 4) {
    const rp = world.route[i];
    const rightX = Math.cos(rp.heading);
    const rightZ = Math.sin(rp.heading);
    poleCoords.push({ x: rp.x + rightX * 5.7, z: rp.z + rightZ * 5.7, heading: rp.heading });
  }
  const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, poleCoords.length);
  const armInst = new THREE.InstancedMesh(armGeo, steelStrutMat, poleCoords.length);
  const lampInst = new THREE.InstancedMesh(unitBoxGeo, lampMat, poleCoords.length);

  poleCoords.forEach((p, idx) => {
    dummy.position.set(p.x, 3.9, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(idx, dummy.matrix);

    const rightX = Math.cos(p.heading);
    const rightZ = Math.sin(p.heading);
    dummy.position.set(p.x - rightX * 0.75, 7.2, p.z - rightZ * 0.75);
    dummy.rotation.set(0, -p.heading, Math.PI / 2 - 0.18);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    armInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(p.x - rightX * 1.45, 7.32, p.z - rightZ * 1.45);
    dummy.rotation.set(0, -p.heading, 0);
    dummy.scale.set(0.32, 0.14, 0.55);
    dummy.updateMatrix();
    lampInst.setMatrixAt(idx, dummy.matrix);
  });
  poleInst.instanceMatrix.needsUpdate = true;
  poleInst.computeBoundingSphere();
  armInst.instanceMatrix.needsUpdate = true;
  armInst.computeBoundingSphere();
  lampInst.instanceMatrix.needsUpdate = true;
  lampInst.computeBoundingSphere();
  worldGroup.add(poleInst, armInst, lampInst);
  const poolCanvas=document.createElement('canvas');poolCanvas.width=poolCanvas.height=64;
  const brush=poolCanvas.getContext('2d')!,pool=brush.createRadialGradient(32,32,0,32,32,32);
  pool.addColorStop(0,'rgba(255,203,123,.65)');pool.addColorStop(.45,'rgba(248,177,101,.29)');pool.addColorStop(1,'rgba(248,177,101,0)');
  brush.fillStyle=pool;brush.fillRect(0,0,64,64);
  const poolMap=new THREE.CanvasTexture(poolCanvas);poolMap.colorSpace=THREE.SRGBColorSpace;
  const poolMat=new THREE.MeshBasicMaterial({map:poolMap,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  const poolGeo=new THREE.PlaneGeometry(9,12);poolGeo.rotateX(-Math.PI/2);
  const pools=new THREE.InstancedMesh(poolGeo,poolMat,poleCoords.length);
  poleCoords.forEach((p,i)=>{
    dummy.position.set(p.x-2.3*Math.cos(p.heading),.165,p.z-2.3*Math.sin(p.heading));
    dummy.rotation.set(0,-p.heading,0);dummy.scale.setScalar(1);dummy.updateMatrix();pools.setMatrixAt(i,dummy.matrix);
  });
  pools.visible=false;worldGroup.add(pools);disposables.push(pools,poolGeo,poolMat,poolMap);

  // Connect consecutive utility poles with overhead electric cables
  const wireSegs: { mx: number; mz: number; len: number; yaw: number }[] = [];
  for (let i = 0; i < poleCoords.length - 1; i++) {
    const a = poleCoords[i];
    const b = poleCoords[i + 1];
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    if (dist > 4 && dist < 85) {
      wireSegs.push({
        mx: (a.x + b.x) * 0.5,
        mz: (a.z + b.z) * 0.5,
        len: dist,
        yaw: Math.atan2(b.x - a.x, b.z - a.z),
      });
    }
  }
  if (wireSegs.length > 0) {
    const wireInst = new THREE.InstancedMesh(wireGeo, wireMat, wireSegs.length * 2);
    wireSegs.forEach((ws, idx) => {
      for (let strand = 0; strand < 2; strand++) {
        dummy.position.set(ws.mx, 7.35 + strand * 0.35, ws.mz);
        dummy.rotation.set(0, ws.yaw, 0);
        dummy.scale.set(1, 1, ws.len);
        dummy.updateMatrix();
        wireInst.setMatrixAt(idx * 2 + strand, dummy.matrix);
      }
    });
    wireInst.instanceMatrix.needsUpdate = true;
    wireInst.computeBoundingSphere();
    worldGroup.add(wireInst);
  }

  // 6. GTA-Style District Perimeter Roadblocks (on every drivable road crossing DISTRICT_BOUNDS)
  const barrierMat = new THREE.MeshStandardMaterial({ map: textures.jerseyBarrier, roughness: 0.72 });
  const signBlockMat = new THREE.MeshStandardMaterial({ map: textures.roadClosedSign, roughness: 0.48 });
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.42 });
  const coneStripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  const barrierGeo = new THREE.BoxGeometry(2.6, 1.05, 0.85);
  const closedSignGeo = new THREE.BoxGeometry(3.4, 1.55, 0.14);
  const coneGeo = new THREE.ConeGeometry(0.28, 0.78, 10);
  const beaconGeo = new THREE.SphereGeometry(0.18, 8, 8);
  disposables.push(barrierMat, signBlockMat, coneMat, coneStripeMat, barrierGeo, closedSignGeo, coneGeo, beaconGeo);

  const roadblockPlacements: { x: number; z: number; roadHeading: number; width: number }[] = [];
  const tryAddRoadblock = (x: number, z: number, roadHeading: number, width: number) => {
    if (minDistToRoute(world, x, z) < 16) return;
    for (const ex of roadblockPlacements) {
      if (Math.hypot(ex.x - x, ex.z - z) < 11) return;
    }
    roadblockPlacements.push({ x, z, roadHeading, width });
  };

  for (const r of world.drivableRoads) {
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i];
      const [bx, bz] = r.pts[i + 1];
      const heading = Math.atan2(bx - ax, -(bz - az));
      const checkAxis = (p0: number, p1: number, q0: number, q1: number, bound: number, isX: boolean) => {
        if ((p0 - bound) * (p1 - bound) <= 0 && Math.abs(p1 - p0) > 1e-4) {
          const t = (bound - p0) / (p1 - p0);
          if (t >= 0 && t <= 1) {
            const q = q0 + (q1 - q0) * t;
            const ix = isX ? bound : q;
            const iz = isX ? q : bound;
            if (
              ix >= DISTRICT_BOUNDS.minX - 6 &&
              ix <= DISTRICT_BOUNDS.maxX + 6 &&
              iz >= DISTRICT_BOUNDS.minZ - 6 &&
              iz <= DISTRICT_BOUNDS.maxZ + 6
            ) {
              tryAddRoadblock(ix, iz, heading, r.width);
            }
          }
        }
      };
      checkAxis(ax, bx, az, bz, DISTRICT_BOUNDS.minX, true);
      checkAxis(ax, bx, az, bz, DISTRICT_BOUNDS.maxX, true);
      checkAxis(az, bz, ax, bx, DISTRICT_BOUNDS.minZ, false);
      checkAxis(az, bz, ax, bx, DISTRICT_BOUNDS.maxZ, false);
    }
  }

  for (const rb of roadblockPlacements) {
    const rbGroup = new THREE.Group();
    rbGroup.position.set(rb.x, 0, rb.z);
    rbGroup.rotation.y = -rb.roadHeading;

    const span = Math.max(7.2, rb.width + 1.4);
    const numBarriers = Math.max(2, Math.round(span / 2.9));
    for (let b = 0; b < numBarriers; b++) {
      const lx = (b - (numBarriers - 1) * 0.5) * 2.85;
      const jersey = new THREE.Mesh(barrierGeo, barrierMat);
      jersey.position.set(lx, 0.525, 0);
      jersey.castShadow = true;
      jersey.receiveShadow = true;
      rbGroup.add(jersey);

      // Push physical collision sphere into world coordinates
      const cos = Math.cos(-rb.roadHeading);
      const sin = Math.sin(-rb.roadHeading);
      roadblockColliders.push({
        x: rb.x + lx * cos,
        z: rb.z - lx * sin,
        radius: 1.5,
      });
    }

    // Center "ROAD CLOSED / መንገድ ተዘግቷል" signboard on twin metal posts
    for (const px of [-1.35, 1.35]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.5, 6), steelStrutMat);
      post.position.set(px, 1.25, -0.45);
      rbGroup.add(post);

      const beaconMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
      disposables.push(beaconMat);
      const beacon = new THREE.Mesh(beaconGeo, beaconMat);
      beacon.position.set(px, 2.6, -0.45);
      rbGroup.add(beacon);
      roadblockBeacons.push(beacon);
    }
    const board = new THREE.Mesh(closedSignGeo, signBlockMat);
    board.position.set(0, 1.78, -0.35);
    board.castShadow = true;
    rbGroup.add(board);

    // Orange traffic cones in front & behind barricade
    for (const cx of [-span * 0.36, 0, span * 0.36]) {
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(cx, 0.39, 1.35);
      rbGroup.add(cone);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.21, 0.16, 10), coneStripeMat);
      band.position.set(cx, 0.42, 1.35);
      rbGroup.add(band);
    }

    worldGroup.add(rbGroup);
  }

  // 7. Stop Bays & Addis Taxi Signposts along the right curb
  const postMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.45, metalness: 0.4 });
  const signHeadMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x0284c7,
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });
  disposables.push(postMat, signHeadMat);

  const paint=document.createElement('canvas');paint.width=192;paint.height=384;
  const pen=paint.getContext('2d')!;
  pen.strokeStyle='#fff4d5';pen.lineWidth=6;pen.setLineDash([28,15]);pen.strokeRect(5,5,182,374);
  pen.font='bold 27px sans-serif';pen.fillStyle='#fff4d5';pen.textAlign='center';pen.fillText('MINIBUS',96,205);
  pen.globalCompositeOperation='destination-out';
  for(let i=0;i<1100;i++)pen.fillRect((i*107)%192,(i*i*7+i*41)%384,2,4);
  const bayPaint=new THREE.CanvasTexture(paint);bayPaint.colorSpace=THREE.SRGBColorSpace;disposables.push(bayPaint);
  for (const stop of world.stops) {
    const bayMat = new THREE.MeshBasicMaterial({
      map:bayPaint,color:0xe7dbac,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    const bayGeo = new THREE.PlaneGeometry(3.2, 7.4);
    disposables.push(bayMat, bayGeo);

    const bayMesh = new THREE.Mesh(bayGeo, bayMat);
    bayMesh.rotation.x = -Math.PI / 2;
    bayMesh.rotation.z = -stop.heading;
    bayMesh.position.set(stop.curbX, 0.07, stop.curbZ);
    worldGroup.add(bayMesh);

    const rightX = Math.cos(stop.heading);
    const rightZ = Math.sin(stop.heading);
    const sx = stop.curbX + rightX * 2.1;
    const sz = stop.curbZ + rightZ * 2.1;

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 3.1, 8), postMat);
    post.position.set(sx, 1.55, sz);
    worldGroup.add(post);

    const board=document.createElement('canvas');board.width=512;board.height=160;
    const ctx=board.getContext('2d')!;
    ctx.fillStyle='#1b4a63';ctx.fillRect(0,0,512,160);
    ctx.strokeStyle='#dfdec9';ctx.lineWidth=5;ctx.strokeRect(5,5,502,150);
    ctx.fillStyle='#fff2dc';ctx.textAlign='center';ctx.font='bold 39px sans-serif';ctx.fillText(stop.nameAm,256,65,480);
    ctx.font='bold 32px sans-serif';ctx.fillText(stop.name.split(' (')[0],256,118,480);
    const tex=new THREE.CanvasTexture(board);tex.colorSpace=THREE.SRGBColorSpace;
    const face=new THREE.MeshStandardMaterial({map:tex,roughness:.85});disposables.push(tex,face);
    const signHead = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.50, 0.08),[postMat,postMat,postMat,postMat,face,face]);
    signHead.position.set(sx, 3.15, sz);
    signHead.rotation.y = -stop.heading;
    worldGroup.add(signHead);

    const beaconMat = new THREE.MeshBasicMaterial({
      color: stop.isFinish ? 0xfbbf24 : 0x34d399,
      transparent: true,
      opacity: 0.65,
    });
    const beaconMesh = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), beaconMat);
    beaconMesh.position.set(sx,3.44,sz);
    worldGroup.add(beaconMesh);
    disposables.push(beaconMat);

    stopVisuals.set(stop.id, { stop, bayMesh, bayMat, beaconMesh });
  }

  return {
    worldGroup,
    setNight:strength=>{poolMat.opacity=.65*strength;pools.visible=strength>.025;shopfronts.setNight(strength);},
    blocksStall:shopfronts.blocksStall,sellerDistance:shopfronts.sellerDistance,updateShops:shopfronts.update,nearShop:shopfronts.near,
    stopVisuals,
    roadblockColliders,
    roadblockBeacons,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
