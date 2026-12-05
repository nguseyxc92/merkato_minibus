import {stallFigure} from './figures';
import * as THREE from 'three';

const rigs=new Map<string,ReturnType<typeof stallFigure>>();
function stallRig(outfit:number,vendor:boolean){
  const key=outfit+String(vendor);
  if(!rigs.has(key))rigs.set(key,stallFigure(outfit,vendor));
  return rigs.get(key)!;
}
export interface Counter { x:number; z:number; nx:number; nz:number; seed:number; }
export function createShopTrade(counters:Counter[],dispose:{dispose():void}[]){
  const group=new THREE.Group(),grid=new Map<string,Counter[]>();
  for(const c of counters){
    const key=Math.floor(c.x/64)+','+Math.floor(c.z/64);
    if(!grid.has(key))grid.set(key,[]);
    grid.get(key)!.push(c);
  }
  const stamp=document.createElement('canvas');stamp.width=stamp.height=64;
  const ctx=stamp.getContext('2d')!,falloff=ctx.createRadialGradient(32,32,5,32,32,32);
  falloff.addColorStop(0,'rgba(30,20,12,.67)');falloff.addColorStop(.50,'rgba(30,20,12,.48)');falloff.addColorStop(1,'rgba(30,20,12,0)');
  ctx.fillStyle=falloff;ctx.fillRect(0,0,64,64);
  const shadowMap=new THREE.CanvasTexture(stamp);shadowMap.colorSpace=THREE.SRGBColorSpace;
  const shadowMaterial=new THREE.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  dispose.push(shadowMap,shadowMaterial);
  const tiles=Array.from(grid.entries()).map(([key,items])=>{
    const [col,row]=key.split(',').map(Number);
    const tile=tradeBlock(items,dispose,shadowMaterial);group.add(tile.group);
    return {...tile,x:(col+.5)*64,z:(row+.5)*64};
  });
  function update(time:number,px:number,pz:number,horn:boolean){
    for(const tile of tiles){
      tile.group.visible=(tile.x-px)**2+(tile.z-pz)**2<155**2;
      if(tile.group.visible)tile.update(time,px,pz,horn,(tile.x-px)**2+(tile.z-pz)**2<68**2);
    }
  }
  function nearby(x:number,z:number,visit:(c:Counter)=>void){
    for(let a=Math.floor((x-5)/64);a<=Math.floor((x+5)/64);a++)
      for(let b=Math.floor((z-5)/64);b<=Math.floor((z+5)/64);b++)
        for(const c of grid.get(a+','+b)??[])visit(c);
  }
  function blocksStall(x:number,z:number,r:number){
    let hit=false;
    nearby(x,z,c=>{
      const dx=x-c.x,dz=z-c.z,side=dx*c.nz-dz*c.nx,depth=dx*c.nx+dz*c.nz;
      const counter=Math.hypot(Math.max(0,Math.abs(side)-.74),Math.max(0,Math.abs(depth-.28)-.29));
      if(counter<=r || (c.seed%3!==1 && Math.hypot(Math.abs(side)-.94,depth-1.46)<=r+.025)
        || (c.seed%2===0 && Math.hypot(side+.83,depth-.26)<=r+.25))hit=true;
    });
    return hit;
  }
  function sellerDistance(x:number,z:number){
    let distance=Infinity;
    nearby(x,z,c=>{distance=Math.min(distance,Math.hypot(c.x+c.nz*.63+c.nx*.06-x,c.z-c.nx*.63+c.nz*.06-z));});
    return distance;
  }
  return {group,update,blocksStall,sellerDistance};
}
function tradeBlock(counters:Counter[],dispose:{dispose():void}[],shadowMaterial:THREE.Material) {
  const group=new THREE.Group(), transform=new THREE.Object3D();
  const box=new THREE.BoxGeometry(1,1,1), round=new THREE.SphereGeometry(.5,8,6);
  const cloth=[0x12676e,0x905335,0x374e7b,0xd0b672,0x753f51,0x5e6845];
  const produce=[0xd6a330,0xa6432c,0x71793d,0x99714d];
  const skin=[0x66412c,0x81533a,0x543629,0x98684a];
  const mat=new THREE.MeshStandardMaterial({roughness:.94});dispose.push(box,round,mat);
  type Part=[number,number,number,number,number,number,number,number];
  const boxes:Part[]=[],rounds:Part[]=[];
  const canopyPositions:number[]=[],canopyColors:number[]=[];
  const contactPlane=new THREE.PlaneGeometry(1,1);contactPlane.rotateX(-Math.PI/2);
  const shadeMesh=new THREE.InstancedMesh(contactPlane,shadowMaterial,counters.length);
  group.add(shadeMesh);dispose.push(contactPlane,shadeMesh);
  let shadeIndex=0;
  for(const c of counters){
    transform.position.set(c.x+c.nx*.57,.157,c.z+c.nz*.57);
    transform.rotation.set(0,Math.atan2(c.nx,c.nz),0);transform.scale.set(2.7,1,2.15);
    transform.updateMatrix();shadeMesh.setMatrixAt(shadeIndex++,transform.matrix);
    const yaw=Math.atan2(c.nx,c.nz),i=c.seed, tx=c.nz,tz=-c.nx;
    const part=(target:Part[],side:number,depth:number,y:number,w:number,h:number,d:number,color:number)=>{
      target.push([c.x+tx*side+c.nx*depth,y,c.z+tz*side+c.nz*depth,w,h,d,yaw,color]);
    };
    if(i%3!==1){
      const shade=[0xae6049,0x888f77,0xcf9668,0x607a86,0xc3ab83][i%5];
      const roofPoint=(u:number,v:number,hem=false)=>{
        const s=(u-.5)*2.05,d=v*1.65-.05;
        const sag=.12*Math.sin(Math.PI*u)*Math.sin(Math.PI*v);
        const height=2.42-.29*v-sag+.027*Math.cos(8*Math.PI*u)*v-(hem?.13+.035*Math.sin(Math.PI*u*12)**2:0);
        return [c.x+tx*s+c.nx*d,height,c.z+tz*s+c.nz*d];
      };
      for(let a=0;a<12;a++)for(let b=0;b<5;b++){
        const u=a/12,w=(a+1)/12,v=b/4,q=Math.min(1,(b+1)/4);
        const corners=[roofPoint(u,v),roofPoint(w,v),roofPoint(w,q,b===4),roofPoint(u,q,b===4)];
        const tone=new THREE.Color(shade);
        if(i%3===0&&a%4===0)tone.lerp(new THREE.Color(0xe0d5b2),.56);
        tone.multiplyScalar(b===4?.79:1-.035*(a%2));
        for(const index of [0,2,1,0,3,2]){canopyPositions.push(...corners[index]);canopyColors.push(tone.r,tone.g,tone.b);}
      }
      for(const edge of [-.94,.94])part(boxes,edge,1.46,1.04,.041,2.06,.041,0x6a5c48);
    }
    if(i%2===0){
      for(let k=0;k<3;k++)part(rounds,-.91+(k%2)*.22,.26,.25+Math.floor(k/2)*.27,.44,.47,.48,[0x9d8061,0xb4ab91,0x517680][k]);
    }
    part(boxes,0,.28,.58,1.48,.16,.58,0x72533b);
    for(const side of [-.59,.59])part(boxes,side,.28,.26,.12,.52,.38,0x655445);
    for(let k=0;k<4;k++){
      const color=produce[(i+k)%4],s=(k-1.5)*.34;
      if(i%3===0){ // Folded fabric and hanging rolls
        for(let j=0;j<3;j++)part(boxes,s,.29,.70+j*.09,.31,.09,.46,cloth[(i+k+j)%cloth.length]);
      }else{
        part(boxes,s,.3,.7,.32,.14,.48,0xa18654);
        for(let j=0;j<3;j++)part(rounds,s+(j-1)*.06,.29+.055*(j%2),.8,.17,.17,.22,color);
      }
    }
  }
  function instances(parts:Part[],geometry:THREE.BufferGeometry){
    const m=new THREE.InstancedMesh(geometry,mat,parts.length);
    parts.forEach(([x,y,z,w,h,d,yaw,color],i)=>{
      transform.position.set(x,y,z);transform.scale.set(w,h,d);transform.rotation.set(0,yaw,0);
      transform.updateMatrix();m.setMatrixAt(i,transform.matrix);m.setColorAt(i,new THREE.Color(color));
    });
    m.receiveShadow=true;group.add(m);dispose.push(m);
  }
  if(canopyPositions.length){
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(canopyPositions,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(canopyColors,3));
    geo.computeVertexNormals();
    const canvas=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide});
    const roofs=new THREE.Mesh(geo,canvas);roofs.receiveShadow=true;group.add(roofs);dispose.push(geo,canvas);
  }
  instances(boxes,box);instances(rounds,round);
  const crowd=new THREE.Group();group.add(crowd);
  const cast=counters.flatMap(c=>[
    {c,role:'seller',outfit:c.seed%6},
    ...(c.seed%3===0?[{c,role:'customer',outfit:(c.seed+1)%6}]:[]),
    ...(c.seed%3!==1?[{c,role:'browser',outfit:(c.seed+2)%6}]:[])
  ]);
  const sections:{actors:typeof cast;rig:ReturnType<typeof stallFigure>;bodies:THREE.InstancedMesh;arms:THREE.InstancedMesh|null}[]=[];
  for(let outfit=0;outfit<6;outfit++)for(const seller of [false,true]){
    const actors=cast.filter(v=>v.outfit===outfit&&(v.role==='seller')===seller);
    if(!actors.length)continue;
    const rig=stallRig(outfit,seller);
    const bodies=new THREE.InstancedMesh(rig.geometry,rig.material,actors.length);
    const arms=seller?new THREE.InstancedMesh(rig.armGeo,rig.material,actors.length):null;
    for(const m of [bodies,arms])if(m){crowd.add(m);dispose.push(m);}
    sections.push({actors,rig,bodies,arms});
  }
  const armPose=new THREE.Object3D(),actorPose=new THREE.Object3D(),worldArm=new THREE.Matrix4();
  let last=-10;
  const update=(time:number,px:number,pz:number,horn:boolean,close=true)=>{
    if(time-last<.14&&time>=last)return;last=time;
    for(const {actors,rig,bodies,arms} of sections){
      bodies.geometry=close?rig.geometry:rig.distant;
      actors.forEach(({c,role},i)=>{
        const near=(px-c.x)**2+(pz-c.z)**2<18**2,reaction=near&&horn;
        const side=role==='seller'?.63:role==='customer'?-.64:Math.sin(time*.58+c.seed)*.49;
        const depth=role==='seller'?.06:role==='customer'?.91:1.18;
        const x=c.x+c.nz*side+c.nx*depth,z=c.z-c.nx*side+c.nz*depth;
        const yaw=reaction?Math.atan2(px-x,pz-z):Math.atan2(c.nx,c.nz)+(role==='seller'?0:Math.PI);
        actorPose.position.set(x,0,z);actorPose.rotation.set(0,yaw,0);actorPose.updateMatrix();
        bodies.setMatrixAt(i,actorPose.matrix);
        if(arms){
          armPose.position.copy(rig.arm).multiply(rig.scale);armPose.scale.copy(rig.scale);
          armPose.rotation.set(-.35+.13*Math.sin(time*2+c.seed),0,reaction?-2+.25*Math.sin(time*7):.16);
          armPose.updateMatrix();worldArm.multiplyMatrices(actorPose.matrix,armPose.matrix);arms.setMatrixAt(i,worldArm);
        }
      });
      bodies.instanceMatrix.needsUpdate=true;if(arms)arms.instanceMatrix.needsUpdate=true;
      for(const m of [bodies,arms]){
        if(m&&!m.boundingSphere){m.computeBoundingSphere();const bounds:THREE.Sphere|null=Reflect.get(m,'boundingSphere');if(bounds)bounds.radius+=2;}
      }
    }
  };
  update(0,0,0,false);
  return {group,update};
}
