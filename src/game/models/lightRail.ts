import * as THREE from 'three';
import rail from '../../data/merkatoRail.json';

function track(points:number[][]) {
  const lengths=[0];
  for(let i=1;i<points.length;i++) lengths.push(lengths[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
  const length=lengths.at(-1)!;
  function at(s:number) {
    s=THREE.MathUtils.clamp(s,0,length);
    let i=1;
    while(i<lengths.length-1 && lengths[i]<s)i++;
    const [x,z]=points[i-1], dx=points[i][0]-x,dz=points[i][1]-z;
    const t=(s-lengths[i-1])/(lengths[i]-lengths[i-1]||1);
    return {x:x+t*dx,z:z+t*dz,yaw:Math.atan2(dx,dz)};
  }
  return {at,length};
}
export function buildLightRail(){
  const group=new THREE.Group(), geometry=new THREE.BoxGeometry(1,1,1);
  const batches=new Map<number,THREE.Matrix4[]>(),dummy=new THREE.Object3D();
  function box(x:number,y:number,z:number,w:number,h:number,d:number,yaw:number,color:number){
    dummy.position.set(x,y,z);dummy.rotation.set(0,yaw,0);dummy.scale.set(w,h,d);dummy.updateMatrix();
    if(!batches.has(color))batches.set(color,[]);
    batches.get(color)!.push(dummy.matrix.clone());
  }
  const lines=rail.filter(r=>r.kind==='light_rail').map(r=>track(r.points));
  const platformCenters=rail.filter(r=>r.kind==='platform').map(r=>{
    const [a,b]=r.points;return {x:(a[0]+b[0])/2,z:(a[1]+b[1])/2};
  });
  const stationDistances:number[]=[];
  lines.forEach((line,idx)=>{
    let nearest=Infinity,station=0;
    for(let s=0;s<line.length;s+=4){
      const a=line.at(s),b=line.at(s+4),x=(a.x+b.x)/2,z=(a.z+b.z)/2;
      const len=Math.hypot(b.x-a.x,b.z-a.z),yaw=Math.atan2(b.x-a.x,b.z-a.z);
      const rx=Math.cos(yaw),rz=-Math.sin(yaw);
      box(x,6.3,z,4.3,0.95,len+.04,yaw,0xaaa497);
      for(const side of [-1,1]) box(x+rx*.7175*side,6.86,z+rz*.7175*side,.09,.15,len+.02,yaw,0x514c43);
      if(s%32===0){
        box(x,3.0,z,1.1,6,1.6,yaw,0xa7a298);
        box(x+rx*1.85,9.05,z+rz*1.85,.12,4.7,.12,yaw,0x58605f);
        box(x+rx*.9,11.25,z+rz*.9,2,.08,.1,yaw,0x58605f);
      }
      box(x,11.14,z,.033,.033,len,yaw,0x505653);
      const center=platformCenters[idx];
      const d=Math.hypot(center.x-x,center.z-z);if(d<nearest){nearest=d;station=s+2;}
    }
    stationDistances.push(station);
    const p=line.at(station),c=platformCenters[idx];
    box(c.x,6.98,c.z,3.1,.6,55,p.yaw,0xb5afa3);
    box(c.x,10.9,c.z,3.8,.22,51,p.yaw,0x68817d);
    for(let n=-22;n<=22;n+=11)box(c.x+Math.sin(p.yaw)*n,9,c.z+Math.cos(p.yaw)*n,.14,3.8,.14,p.yaw,0x777c74);
  });
  for(const [color,matrices] of batches){
    const mesh=new THREE.InstancedMesh(geometry,new THREE.MeshStandardMaterial({color,roughness:.9}),matrices.length);
    matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.receiveShadow=true;mesh.castShadow=true;group.add(mesh);
  }
  const train=new THREE.Group();group.add(train);
  const paint=new Map<number,THREE.MeshStandardMaterial>();
  function panel(parent:THREE.Group,x:number,y:number,z:number,w:number,h:number,d:number,color:number){
    if(!paint.has(color))paint.set(color,new THREE.MeshStandardMaterial({color,roughness:.56}));
    const mesh=new THREE.Mesh(geometry,paint.get(color));mesh.scale.set(w,h,d);mesh.position.set(x,y,z);parent.add(mesh);
  }
  const cars=Array.from({length:3},(_,i)=>{
    const g=new THREE.Group();train.add(g);
    panel(g,0,1.6,0,2.52,2.55,9.4,0xe5e8df); panel(g,0,.72,0,2.57,.76,9.45,0x388c47);
    for(const side of [-1,1]){
      for(let k=-3;k<=3;k++)panel(g,side*1.27,1.97,k*1.16,.05,.87,1.02,0x253c43);
      for(const z of [-2.4,2.4])panel(g,side*1.28,1.3,z,.05,1.55,.1,0x2d773e);
    }
    panel(g,0,2.15,i===0?4.72:-4.72,2.18,.97,.07,0x20363a);
    panel(g,0,3,0,1.6,.23,4.3,0x929d98);return g;
  });
  let distance=Math.max(32,stationDistances[0]-70),hold=0,served=false;
  function update(dt:number){
    if(hold>0)hold-=dt;
    else{
      const previous=distance;
      distance+=dt*(served?7.8:THREE.MathUtils.clamp((stationDistances[0]-distance)*.26+1.5,1.5,8.2));
      if(!served&&previous<=stationDistances[0]&&distance>=stationDistances[0]){distance=stationDistances[0];hold=7;served=true;}
      if(distance>lines[0].length+32){distance=0;served=false;}
    }
    cars.forEach((g,i)=>{
      const s=distance-i*10; g.visible=s>=0&&s<=lines[0].length;
      const p=lines[0].at(s);g.position.set(p.x,6.95,p.z);g.rotation.y=p.yaw;
    });
  }
  update(0);
  return {group,update};
}
