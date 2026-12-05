import * as THREE from 'three';
import schools from '../../data/schools.json';
import type {MerkatoWorldData} from '../../data/merkatoRoutes';

export function buildNeighborhood(world:MerkatoWorldData){
  const group=new THREE.Group(), unit=new THREE.BoxGeometry(1,1,1);
  const locations:{x:number;z:number;text:string;am:string;kind:'school'|'poster'}[]=[];
  const walls:{ax:number;az:number;bx:number;bz:number}[]=[];
  const materials=new Map<number,THREE.MeshStandardMaterial>();
  function box(x:number,y:number,z:number,w:number,h:number,d:number,yaw:number,color:number){
    if(!materials.has(color))materials.set(color,new THREE.MeshStandardMaterial({color,roughness:.88}));
    const mesh=new THREE.Mesh(unit,materials.get(color));mesh.position.set(x,y,z);mesh.scale.set(w,h,d);mesh.rotation.y=yaw;mesh.castShadow=true;group.add(mesh);
  }
  function sign(x:number,y:number,z:number,yaw:number,width:number,height:number,lines:string[],color:string){
    const canvas=document.createElement('canvas');canvas.width=768;canvas.height=256;
    const ctx=canvas.getContext('2d')!;ctx.fillStyle=color;ctx.fillRect(0,0,768,256);
    ctx.strokeStyle='#ddca9d';ctx.lineWidth=6;ctx.strokeRect(12,12,744,232);
    ctx.textAlign='center';ctx.fillStyle='#fff1d4';
    lines.forEach((line,i)=>{ctx.font=i===0?'bold 62px sans-serif':'bold 42px sans-serif';ctx.fillText(line,384,104+i*78,716);});
    const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshStandardMaterial({map:texture,side:THREE.DoubleSide}));
    mesh.position.set(x,y,z);mesh.rotation.y=yaw;group.add(mesh);
  }
  for(const sc of schools){
    const pts=sc.poly.slice(0,-1), gate=pts[sc.gate%pts.length],r=world.route[sc.routeIdx];
    const yaw=Math.atan2(r.x-gate[0],r.z-gate[1]);
    const cx=pts.reduce((v,p)=>v+p[0],0)/pts.length,cz=pts.reduce((v,p)=>v+p[1],0)/pts.length;
    for(let i=0;i<pts.length;i++){
      const a=pts[i],b=pts[(i+1)%pts.length],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
      const cutA=i===sc.gate?Math.min(3,len*.4):0,cutB=(i+1)%pts.length===sc.gate?Math.min(3,len*.4):0;
      const fraction=(cutA+len-cutB)/(2*len);
      box(a[0]+dx*fraction,.87,a[1]+dz*fraction,.23,1.74,len-cutA-cutB,Math.atan2(dx,dz),0xc0a98b);
      walls.push({ax:a[0]+dx*cutA/len,az:a[1]+dz*cutA/len,bx:b[0]-dx*cutB/len,bz:b[1]-dz*cutB/len});
    }
    {const hw=8.5,hd=4,c=Math.cos(yaw),sn=Math.sin(yaw),corner=(u:number,v:number)=>[cx+u*c+v*sn,cz-u*sn+v*c];   // school block is solid
      const q=[corner(-hw,-hd),corner(hw,-hd),corner(hw,hd),corner(-hw,hd)];for(let i=0;i<4;i++)walls.push({ax:q[i][0],az:q[i][1],bx:q[(i+1)%4][0],bz:q[(i+1)%4][1]});}
    box(cx,2.8,cz,17,5.6,8,yaw,0xccb69a);box(cx,5.72,cz,17.7,.24,8.6,yaw,0x64736c);
    for(let i=-3;i<=3;i++)for(const y of [1.55,4.15]){
      box(cx+i*2.1*Math.cos(yaw)+4.03*Math.sin(yaw),y,cz-i*2.1*Math.sin(yaw)+4.03*Math.cos(yaw),1.42,1.2,.08,yaw,0x405557);
    }
    for(const side of [-1,1])box(gate[0]+side*3.3*Math.cos(yaw),1.8,gate[1]-side*3.3*Math.sin(yaw),.55,3.6,.6,yaw,0xc2a37d);
    sign(gate[0],3.32,gate[1],yaw,7.2,1.6,[sc.am,sc.name],'#284e4b');
    locations.push({x:gate[0],z:gate[1],text:sc.name,am:sc.am,kind:'school'});
  }
  const posters=[['የሙዚቃ ምሽት','Music night'],['የመጻሕፍት ገበያ','Book market'],['የቡና ሥነ ሥርዓት','Coffee ceremony']];
  world.route.forEach((p,i)=>{
    if(i%8!==1)return;
    const x=p.x+Math.cos(p.heading)*5.5,z=p.z+Math.sin(p.heading)*5.5,yaw=Math.atan2(p.x-x,p.z-z);
    const lines=posters[i%3];box(x,.92,z,.11,1.84,.12,yaw,0x594c3b);
    sign(x,1.68,z,yaw,.96,1.19,lines,['#873f39','#325568','#6a5735'][i%3]);locations.push({x,z,text:lines.join(' · '),am:lines[0],kind:'poster'});
  });
  return {group,locations,walls};
}
