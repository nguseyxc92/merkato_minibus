import {daylight} from './trafficVehicles';
import {poseSeated} from './figures';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {createPersonMesh} from './livingMarket';
import * as THREE from 'three';
import type { TextureBundle } from '../textures';

export interface MinibusRig {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  seatedDriver:THREE.Group;
  slidingDoor: THREE.Group;
  driverDoor:THREE.Group;
  dent:(side:number,forward:number,force:number)=>void;
  repair:()=>void;
  wheels: {
    flPivot: THREE.Group;
    frPivot: THREE.Group;
    flSpin: THREE.Group;
    frSpin: THREE.Group;
    rlSpin: THREE.Group;
    rrSpin: THREE.Group;
  };
  steeringWheel: THREE.Group;
  brakeLightsMat: THREE.MeshStandardMaterial;
  passengerMeshes: THREE.Group[];
  setDoorOpen: (ratio: number) => void;
  setOnboardCount: (count: number) => void;
  updateMotion: (
    wheelSpinDelta: number,
    steerAngleRad: number,
    pitchRad: number,
    rollRad: number,
    isBraking: boolean,
    speedMs: number
  ) => void;
}

function createWheel(tireMat: THREE.Material, rimMat: THREE.Material, hubMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 18), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  g.add(tire);

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.23, 12), rimMat);
  rim.rotation.z = Math.PI / 2;
  g.add(rim);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.25, 10), hubMat);
  hub.rotation.z = Math.PI / 2;
  g.add(hub);
  for(const side of [-1,1])for(let i=0;i<6;i++){
    const a=i*Math.PI/3;
    const vent=new THREE.Mesh(new THREE.CylinderGeometry(.031,.031,.014,10),hubMat);
    vent.rotation.z=Math.PI/2;vent.position.set(side*.115,.148*Math.cos(a),.148*Math.sin(a));g.add(vent);
  }
  return g;
}

function createSeatedPassenger(shirtColor: number, headMat: THREE.Material,variant?:number): THREE.Group {
  const person=createPersonMesh(shirtColor,null,false,headMat,variant);
  poseSeated(person);person.group.rotation.y=Math.PI;
  const anchor=new THREE.Group();person.group.position.y=-.755*person.group.scale.y;
  anchor.add(person.group);return anchor;
}

export function createEthiopianMinibus(textures: TextureBundle): MinibusRig {
  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  // Materials (varied roughness/metalness >= 0.25 between adjacent parts)
  const bluePaint = new THREE.MeshStandardMaterial({
    color: 0x1685d8,
    roughness: 0.34,
    metalness: 0.22,
  });
  const whitePaint = new THREE.MeshStandardMaterial({
    color: 0xf4f5f7,
    roughness: 0.38,
    metalness: 0.12,
  });
  const trimBlack = new THREE.MeshStandardMaterial({
    color: 0x1e2226,
    roughness: 0.82,
    metalness: 0.08,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd9dfe6,
    roughness: 0.2,
    metalness: 0.85,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x9fc4d8,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const interiorSeatMat = new THREE.MeshStandardMaterial({
    color: 0x7c7464,
    roughness: 0.88,
  });
  const dashMat = new THREE.MeshStandardMaterial({
    color: 0x26292e,
    roughness: 0.72,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xffeeb0,
    emissiveIntensity: 0.55,
    roughness: 0.2,
  });
  const brakeLightsMat = new THREE.MeshStandardMaterial({
    color: 0xb81d18,
    emissive: 0xff2211,
    emissiveIntensity: 0.25,
    roughness: 0.28,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    map: textures.taxiPlate,
    roughness: 0.45,
  });

  const env=daylight();
  for(const material of [bluePaint,whitePaint,chromeMat,glassMat]){
    material.envMap=env;material.envMapIntensity=material===glassMat?.60:.48;
  }
  // Contact shadow grounded under minibus
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.5, 5.2),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.067;
  root.add(contactShadow);

  // Dimensions: Toyota HiAce H50/H100 proportions: ~1.76m wide, 4.72m long, 1.98m tall
  // Local forward = -Z (front at z = -2.35, rear at z = +2.35)
  // Right curb side = +X (+0.88), driver left side = -X (-0.88)

  // 1. Floor pan & underbody frame
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.14, 4.58), trimBlack);
  floor.position.set(0, 0.38, 0);
  floor.castShadow = true;
  chassisGroup.add(floor);

  // 2. Lower Cerulean Blue Body Hull (split cleanly at beltline y = 1.14)
  // Front nose lower blue panel (slanted cab-over-axle face)
  const frontLower = new THREE.Mesh(new RoundedBoxGeometry(1.76, 0.68, 0.92,2,.10), bluePaint);
  frontLower.position.set(0, 0.79, -1.86);
  frontLower.castShadow = true;
  chassisGroup.add(frontLower);

  const dentable:THREE.Mesh[]=[frontLower];
  const driverDoor=new THREE.Group();
  driverDoor.position.set(-.865,0,-2.04);chassisGroup.add(driverDoor);
  function sidePanel(x:number,start:number,end:number,axles:number[]){
    const section=new THREE.Shape();
    section.moveTo(start,1.15);section.lineTo(end,1.15);section.lineTo(end,.45);
    for(const z of axles){
      section.lineTo(z+.369,.45);
      for(let j=0;j<=14;j++){
        const a=.25+j*(Math.PI-.5)/14;
        section.lineTo(z+.38*Math.cos(a),.35+.38*Math.sin(a));
      }
    }
    section.lineTo(start,.45);section.closePath();
    const geometry=new THREE.ExtrudeGeometry(section,{depth:.055,bevelEnabled:false});
    geometry.rotateY(-Math.PI/2);geometry.translate(x+.0275,0,0);
    const panel=new THREE.Mesh(geometry,bluePaint);panel.castShadow=true;chassisGroup.add(panel);dentable.push(panel);return panel;
  }
  sidePanel(-.865,-2.28,-2.04,[]);sidePanel(-.865,-.80,2.28,[1.38]);
  driverDoor.attach(sidePanel(-.865,-2.04,-.80,[-1.46]));
  sidePanel(.865,-2.32,-.72,[-1.46]);sidePanel(.865,.58,2.30,[1.38]);
  function strip(parent:THREE.Group,x:number,y:number,z:number,w:number,h:number,d:number,m:THREE.Material){
    const geo=new RoundedBoxGeometry(w,h,d,1,Math.min(w,h,d)*.24);
    const part=new THREE.Mesh(geo,m);part.position.set(x,y,z);parent.add(part);return part;
  }
  for(const side of [-1,1]){
    for(const [center,length] of (side<0?[[.74,3.03],[-2.16,.22]]:[[-1.51,1.55],[1.43,1.61]])){
      strip(chassisGroup,side*.889,1.152,center,.026,.045,length,trimBlack);
      strip(chassisGroup,side*.893,.842,center,.017,.021,length,chromeMat);
    }
    for(const z of [-.78,.68,2.16]){
      strip(chassisGroup,side*.86,1.51,z,.045,.69,.026,trimBlack);
    }
    const handle=strip(chassisGroup,side*.896,1.025,-.91,.033,.052,.156,trimBlack);if(side<0)driverDoor.attach(handle);
  }
  for(const [y,h] of [[1.15,.045],[1.84,.046]])strip(driverDoor,0,y,.62,.047,h,1.21,trimBlack);
  strip(driverDoor,0,1.5,1.20,.044,.69,.041,whitePaint);
  strip(driverDoor,.035,.89,.65,.045,.43,1.12,dashMat);
  strip(driverDoor,.070,1.01,.8,.07,.043,.23,trimBlack);
  const driverGlass=new THREE.Mesh(new THREE.PlaneGeometry(1.14,.62),glassMat);
  driverGlass.rotation.y=-Math.PI/2;driverGlass.position.set(0,1.50,.62);driverDoor.add(driverGlass);
  // Step sill under sliding door
  const doorSill = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 1.3), trimBlack);
  doorSill.position.set(0.84, 0.43, -0.04);
  chassisGroup.add(doorSill);

  // Rear tailgate lower blue panel
  const rearLower = new THREE.Mesh(new RoundedBoxGeometry(1.76,0.7,0.13,3,.060), bluePaint);
  rearLower.position.set(0, 0.8, 2.26);
  rearLower.castShadow = true;
  chassisGroup.add(rearLower);

  // 3. Upper White Cabin (roof, pillars, window frames)
  const roof = new THREE.Mesh(new RoundedBoxGeometry(1.74, 0.12, 4.18,2,.055), whitePaint);
  roof.position.set(0, 1.94, 0.15);
  roof.castShadow = true;
  chassisGroup.add(roof);

  // Slanted upper front nose + windshield pillars
  const frontUpperBrow = new THREE.Mesh(new RoundedBoxGeometry(1.72, 0.095, 0.23,2,.038), whitePaint);
  frontUpperBrow.position.set(0, 1.92, -1.96);
  frontUpperBrow.rotation.x = 0.25;
  chassisGroup.add(frontUpperBrow);

  const leftAPillar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.82, 0.1), whitePaint);
  leftAPillar.position.set(-0.83, 1.51, -2.1);
  leftAPillar.rotation.x = -0.32;
  chassisGroup.add(leftAPillar);

  const rightAPillar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.82, 0.1), whitePaint);
  rightAPillar.position.set(0.83, 1.51, -2.1);
  rightAPillar.rotation.x = -0.32;
  chassisGroup.add(rightAPillar);

  // Windshield (clear enough for driver-seat visibility)
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.58, 0.74), glassMat);
  windshield.position.set(0, 1.52, -2.13);
  windshield.rotation.x = -0.32;
  windshield.rotation.y = Math.PI; // face outward/inward DoubleSide
  windshield.material=glassMat.clone();
  windshield.material.opacity=.07;
  windshield.material.side = THREE.DoubleSide;
  windshield.renderOrder = 3;
  chassisGroup.add(windshield);

  // Side pillars (B, C, D) on left and right
  const leftBPillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.14), whitePaint);
  leftBPillar.position.set(-0.84, 1.53, -0.78);
  chassisGroup.add(leftBPillar);

  const leftCPillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.14), whitePaint);
  leftCPillar.position.set(-0.84, 1.53, 0.68);
  chassisGroup.add(leftCPillar);

  const leftDPillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.22), whitePaint);
  leftDPillar.position.set(-0.84, 1.53, 2.18);
  chassisGroup.add(leftDPillar);

  const rightBPillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.14), whitePaint);
  rightBPillar.position.set(0.84, 1.53, -0.78);
  chassisGroup.add(rightBPillar);

  const rightCPillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.14), whitePaint);
  rightCPillar.position.set(0.84, 1.53, 0.68);
  chassisGroup.add(rightCPillar);

  const rightDPillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.22), whitePaint);
  rightDPillar.position.set(0.84, 1.53, 2.18);
  chassisGroup.add(rightDPillar);

  // Rear window frame & glass
  const rearTopRail = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.14, 0.12), whitePaint);
  rearTopRail.position.set(0, 1.87, 2.25);
  chassisGroup.add(rearTopRail);

  const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 0.62), glassMat);
  rearGlass.position.set(0, 1.5, 2.26);
  rearGlass.renderOrder = 3;
  chassisGroup.add(rearGlass);

  // Left side glass & right rear glass
  const leftSideGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.95, 0.62), glassMat);
  leftSideGlass.rotation.y = -Math.PI / 2;
  leftSideGlass.position.set(-0.84,1.52,.70);
  leftSideGlass.renderOrder = 3;
  chassisGroup.add(leftSideGlass);

  const rightRearGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.62), glassMat);
  rightRearGlass.rotation.y = Math.PI / 2;
  rightRearGlass.position.set(0.84, 1.52, 1.44);
  rightRearGlass.renderOrder = 3;
  chassisGroup.add(rightRearGlass);

  // 4. Sliding Side Door (+X curb side, z center = -0.05, width = 1.32)
  const slidingDoor = new THREE.Group();
  slidingDoor.position.set(0.87, 0.46, -0.05);

  const doorLower = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.69, 1.32), bluePaint);
  doorLower.position.y = 0.345;
  doorLower.castShadow = true;
  slidingDoor.add(doorLower);

  const doorFrameTop = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.12, 1.32), whitePaint);
  doorFrameTop.position.y = 1.42;
  slidingDoor.add(doorFrameTop);

  const doorPillarL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.74, 0.09), whitePaint);
  doorPillarL.position.set(0, 1.05, -0.61);
  slidingDoor.add(doorPillarL);

  const doorPillarR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.74, 0.09), whitePaint);
  doorPillarR.position.set(0, 1.05, 0.61);
  slidingDoor.add(doorPillarR);

  const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.6), glassMat);
  doorGlass.rotation.y = Math.PI / 2;
  doorGlass.position.set(0.01, 1.04, 0);
  doorGlass.renderOrder = 3;
  slidingDoor.add(doorGlass);

  const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.14), trimBlack);
  doorHandle.position.set(0.05, 0.56, -0.48);
  slidingDoor.add(doorHandle);

  chassisGroup.add(slidingDoor);

  // Black sliding door track along right rear flank (signature HiAce detail!)
  const doorTrack = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 1.55), trimBlack);
  doorTrack.position.set(0.89, 1.04, 1.44);
  chassisGroup.add(doorTrack);

  // 5. Bumpers, Grille, Lights, Mirrors & Code-3 Plates
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.18, 0.18), trimBlack);
  frontBumper.position.set(0, 0.45, -2.35);
  chassisGroup.add(frontBumper);

  const rearBumper = new THREE.Mesh(new RoundedBoxGeometry(1.8,.18,.19,3,.075), trimBlack);
  rearBumper.position.set(0, 0.45, 2.34);
  chassisGroup.add(rearBumper);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.24, 0.06), trimBlack);
  grille.position.set(0, 0.84, -2.32);
  chassisGroup.add(grille);
  for(let i=0;i<5;i++)strip(chassisGroup,0,.76+i*.036,-2.357,.96,.011,.010,chromeMat);
  strip(chassisGroup,0,1.162,2.273,1.55,.051,.043,trimBlack);
  strip(chassisGroup,.42,.97,2.319,.17,.046,.030,trimBlack);
  strip(chassisGroup,-.12,1.24,2.288,.72,.017,.024,trimBlack).rotation.z=.09;

  // Rear hatch seals, stamped lower panels, glass heater wires and roof drainage channels.
  const seal=new THREE.MeshStandardMaterial({color:0x343532,roughness:.92});
  const indicator=new THREE.MeshStandardMaterial({color:0xc87b27,roughness:.30});
  const reverseLamp=new THREE.MeshStandardMaterial({color:0xd7d0ae,roughness:.34});
  const darkBlue=new THREE.MeshStandardMaterial({color:0x1d5d88,roughness:.60});
  for(const side of [-1,1]){
    strip(chassisGroup,side*.752,1.52,2.269,.042,.67,.029,seal);
    strip(chassisGroup,side*.642,.839,2.329,.015,.58,.014,seal);
    strip(chassisGroup,side*.833,1.945,.16,.034,.036,4.12,chromeMat);
  }
  for(const y of [1.19,1.834])strip(chassisGroup,0,y,2.271,1.51,.041,.028,seal);
  for(let j=0;j<6;j++)strip(chassisGroup,0,1.31+j*.075,2.269,1.41,.003,.004,darkBlue);
  for(let j=-2;j<=2;j++)strip(chassisGroup,j*.264,2.003,.18,.037,.024,3.77,whitePaint);
  strip(chassisGroup,0,.827,2.323,1.20,.057,.028,darkBlue);
  strip(chassisGroup,0,.692,2.333,.49,.182,.025,trimBlack);
  strip(chassisGroup,0,.554,2.329,1.24,.017,.019,seal);
  for(const sx of [-.724,.724]){
    strip(chassisGroup,sx,.86,2.305,.171,.451,.080,seal);
    strip(chassisGroup,sx,1.001,2.351,.132,.091,.017,indicator);
    strip(chassisGroup,sx,.730,2.351,.132,.048,.017,reverseLamp);
  }
  // Twin rectangular headlights
  for (const sx of [-0.67, 0.67]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.06), headlightMat);
    hl.position.set(sx, 0.84, -2.32);
    chassisGroup.add(hl);

    // Tall vertical HiAce taillights
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.06), brakeLightsMat);
    tl.position.set(sx * 1.08, 0.86, 2.31);
    chassisGroup.add(tl);
  }

  // Code-3 Addis Taxi plates (front door + rear)
  const frontDoorPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.14), plateMat);
  frontDoorPlate.rotation.y = Math.PI / 2;
  frontDoorPlate.position.set(0.892, 0.98, -1.45);
  chassisGroup.add(frontDoorPlate);

  const rearPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.15), plateMat);
  rearPlate.position.set(0,.692,2.35);
  chassisGroup.add(rearPlate);

  const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.14), plateMat);
  frontPlate.rotation.y = Math.PI;
  frontPlate.position.set(0, 0.52, -2.445);
  chassisGroup.add(frontPlate);

  // Side Wing Mirrors on A-pillars (high visibility for tight streets!)
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.03), trimBlack);
    arm.position.set(sx * 0.94, 1.32, -1.96);
    chassisGroup.add(arm);

    const mirrorHousing = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.22, 0.12,2,.026), trimBlack);
    mirrorHousing.position.set(sx * 1.02, 1.34, -1.96);
    chassisGroup.add(mirrorHousing);

    const mirrorGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.18), chromeMat);
    mirrorGlass.rotation.y = sx > 0 ? 0.15 : -0.15;
    mirrorGlass.position.set(sx * 1.01, 1.34, -1.895);
    chassisGroup.add(mirrorGlass);
    if(sx<0)for(const part of [arm,mirrorHousing,mirrorGlass])driverDoor.attach(part);
  }

  // Interior Rear-View Mirror + Dashboard + Steering Wheel (for Driver's-Seat Camera!)
  const interiorMirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.03), trimBlack);
  interiorMirror.position.set(0, 1.76, -1.82);
  chassisGroup.add(interiorMirror);

  const dashboard = new THREE.Mesh(new RoundedBoxGeometry(1.56, 0.26, 0.42,2,.08), dashMat);
  dashboard.position.set(0, 1.08, -1.88);
  chassisGroup.add(dashboard);

  const dashHood = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.12, 0.24,2,.045), trimBlack);
  dashHood.position.set(-0.42, 1.24, -1.86);
  chassisGroup.add(dashHood);
  const panel=document.createElement('canvas');
  panel.width=512;panel.height=192;
  const ctx=panel.getContext('2d')!;
  ctx.fillStyle='#222827';ctx.fillRect(0,0,512,192);
  const cx=160,cy=114;
  ctx.textAlign='center';ctx.textBaseline='middle';
  for(let value=0;value<=120;value+=5){
    const a=(150+value*2)*Math.PI/180,major=value%20===0;
    ctx.strokeStyle='#dbdec8';ctx.lineWidth=major?4:2;ctx.beginPath();
    ctx.moveTo(cx+Math.cos(a)*91,cy+Math.sin(a)*91);
    ctx.lineTo(cx+Math.cos(a)*(major?78:84),cy+Math.sin(a)*(major?78:84));ctx.stroke();
    if(major){ctx.fillStyle='#edead5';ctx.font='16px sans-serif';ctx.fillText(String(value),cx+Math.cos(a)*64,cy+Math.sin(a)*64);}
  }
  ctx.font='13px sans-serif';ctx.fillText('km/h',cx,cy+24);
  for(let i=0;i<6;i++){
    ctx.fillStyle='#111514';ctx.fillRect(307+i*24,81,22,31);
    ctx.fillStyle='#e1decb';ctx.font='21px monospace';ctx.fillText('284731'[i],318+i*24,97);
  }
  const panelMap=new THREE.CanvasTexture(panel);panelMap.colorSpace=THREE.SRGBColorSpace;
  const cluster=new THREE.Mesh(new THREE.PlaneGeometry(.48,.18),new THREE.MeshBasicMaterial({map:panelMap}));
  cluster.position.set(-.42,1.17,-1.656);chassisGroup.add(cluster);
  const spindle=new THREE.Group();
  spindle.position.set((cx/512-.5)*.48,(.5-cy/192)*.18,.002);
  cluster.add(spindle);
  const needle=new THREE.Mesh(new THREE.PlaneGeometry(.070,.003),new THREE.MeshBasicMaterial({color:0xef854f}));
  needle.position.x=.035;spindle.add(needle);spindle.rotation.z=-150*Math.PI/180;

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(-0.42, 1.22, -1.56);
  steeringWheel.rotation.x = -0.55;
  const swRim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.022, 8, 20), trimBlack);
  steeringWheel.add(swRim);
  const swBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.02), trimBlack);
  steeringWheel.add(swBar);
  chassisGroup.add(steeringWheel);

  // Interior passenger benches (4 rows inside cabin)
  for (const bz of [-0.55, 0.2, 0.95, 1.72]) {
    const bench = new THREE.Mesh(new RoundedBoxGeometry(1.36, 0.14, 0.42,2,.055), interiorSeatMat);
    bench.position.set(-0.08, 0.68, bz);
    chassisGroup.add(bench);
    const backrest = new THREE.Mesh(new RoundedBoxGeometry(1.36, 0.44, 0.1,2,.048), interiorSeatMat);
    backrest.position.set(-0.08, 0.94, bz + 0.16);
    chassisGroup.add(backrest);
  }

  // 12 Seated passenger meshes inside cabin (toggled by onboard count)
  const seatCoords: [number, number][] = [
    [-0.5, -0.55], [0.0, -0.55], [0.45, -0.55],
    [-0.5, 0.2], [0.0, 0.2], [0.45, 0.2],
    [-0.5, 0.95], [0.0, 0.95], [0.45, 0.95],
    [-0.5, 1.72], [0.0, 1.72], [0.45, 1.72],
  ];
  const shirtColors = [0xd97706, 0x2563eb, 0x059669, 0xe11d48, 0xf3f4f6, 0x7c3aed, 0x0d9488, 0xca8a04];
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x6f4632, roughness: 0.78 });
  const passengerMeshes: THREE.Group[] = seatCoords.map(([sx, sz], idx) => {
    const p = createSeatedPassenger(shirtColors[idx % shirtColors.length], skinMat);
    p.position.set(sx, 0.75, sz);
    p.visible = false;
    chassisGroup.add(p);
    return p;
  });

  // 6. Wheels
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1a1c1f, roughness: 0.88, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xadb5bd, roughness: 0.35, metalness: 0.65 });
  const hubMat = new THREE.MeshStandardMaterial({ color: 0x2d3238, roughness: 0.45, metalness: 0.5 });

  const flPivot = new THREE.Group();
  flPivot.position.set(-0.78, 0.34, -1.46);
  const flSpin = createWheel(tireMat, rimMat, hubMat);
  flPivot.add(flSpin);
  root.add(flPivot);

  const frPivot = new THREE.Group();
  frPivot.position.set(0.78, 0.34, -1.46);
  const frSpin = createWheel(tireMat, rimMat, hubMat);
  frPivot.add(frSpin);
  root.add(frPivot);

  const rlSpin = createWheel(tireMat, rimMat, hubMat);
  rlSpin.position.set(-0.78, 0.34, 1.38);
  root.add(rlSpin);

  const rrSpin = createWheel(tireMat, rimMat, hubMat);
  rrSpin.position.set(0.78, 0.34, 1.38);
  root.add(rrSpin);

  const seatedDriver=createSeatedPassenger(0x5a6869,new THREE.MeshStandardMaterial({color:0x774d34}),0);
  seatedDriver.position.set(-.42,.75,-1.26);seatedDriver.visible=false;chassisGroup.add(seatedDriver);
  const assistant=createPersonMesh(0x366b71,null,false,new THREE.MeshStandardMaterial({color:0x795036})).group;
  assistant.scale.setScalar(.89);assistant.position.set(.48,.39,.46);assistant.rotation.y=1.1;
  chassisGroup.add(assistant);
  const bag=new THREE.Mesh(new THREE.BoxGeometry(.23,.18,.1),trimBlack);
  bag.position.set(.12,.83,.13);assistant.add(bag);
  dentable.push(rearLower,doorLower,rearBumper,frontBumper);
  chassisGroup.updateMatrixWorld(true);
  const panels=dentable.map(mesh=>{
    const original=mesh.geometry.getAttribute('position').clone();
    return {mesh,original,restMatrix:mesh.matrixWorld.clone()};
  });
  const point=new THREE.Vector3(),delta=new THREE.Vector3();
  const dent=(side:number,forward:number,force:number)=>{
    const broadside=Math.abs(side)>Math.abs(forward);
    const x=broadside?Math.sign(side)*.88:side*.75;
    const z=broadside?-forward*1.8:-Math.sign(forward)*2.28;
    for(const {mesh,original,restMatrix} of panels){
      const vertices=mesh.geometry.getAttribute('position');
      delta.set(-side,0,forward).transformDirection(restMatrix.clone().invert());
      for(let i=0;i<vertices.count;i++){
        point.fromBufferAttribute(original,i).applyMatrix4(restMatrix);
        const d=((point.x-x)/.68)**2+((point.z-z)/.87)**2+((point.y-.76)/.64)**2;
        if(d>=1)continue;
        const bend=(1-d)**2*force*.21;
        vertices.setXYZ(i,vertices.getX(i)+delta.x*bend,vertices.getY(i),vertices.getZ(i)+delta.z*bend);
      }
      vertices.needsUpdate=true;mesh.geometry.computeVertexNormals();
    }
  };
  const repair=()=>{for(const {mesh,original} of panels){mesh.geometry.setAttribute('position',original.clone());mesh.geometry.computeVertexNormals();}};
  const beckon=assistant.getObjectByName('rightArm')!;
  return {
    root,
    chassisGroup,seatedDriver,
    slidingDoor,driverDoor,dent,repair,
    wheels: { flPivot, frPivot, flSpin, frSpin, rlSpin, rrSpin },
    steeringWheel,
    brakeLightsMat,
    passengerMeshes,
    setDoorOpen: (ratio: number) => {
      const clamped = Math.max(0, Math.min(1, ratio));
      assistant.position.x=.48+clamped*.50;
      assistant.position.y=.39-clamped*.32;
      beckon.rotation.z=clamped*(-1.05+Math.sin(performance.now()*.009)*.52);
      // Slide backward along +Z and kick outward slightly on rail
      slidingDoor.position.z = -0.05 + clamped * 1.12;
      slidingDoor.position.x = 0.87 + Math.sin(Math.min(1, clamped * 3) * (Math.PI / 2)) * 0.08;
    },
    setOnboardCount: (count: number) => {
      for (let i = 0; i < passengerMeshes.length; i++) {
        passengerMeshes[i].visible = i < count;
      }
    },
    updateMotion: (wheelSpinDelta, steerAngleRad, pitchRad, rollRad, isBraking, speedMs) => {
      spindle.rotation.z=-(150+2*Math.min(120,Math.abs(speedMs)*3.6))*Math.PI/180;
      flSpin.rotation.x -= wheelSpinDelta;
      frSpin.rotation.x -= wheelSpinDelta;
      rlSpin.rotation.x -= wheelSpinDelta;
      rrSpin.rotation.x -= wheelSpinDelta;
      flPivot.rotation.y = steerAngleRad;
      frPivot.rotation.y = steerAngleRad;
      steeringWheel.rotation.z = -steerAngleRad * 3.2;
      chassisGroup.rotation.x = pitchRad;
      chassisGroup.rotation.z = rollRad;
      brakeLightsMat.emissiveIntensity = isBraking ? 1.85 : 0.25;
    },
  };
}
