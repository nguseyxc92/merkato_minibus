import * as THREE from 'three';

export function signalState(time:number,offset:number){
  const t=(time+offset)%34;
  return {red:t>=13,amber:t>=10&&t<13,walk:t>=15&&t<29,
    crossing:THREE.MathUtils.clamp((t-15)/13,0,1),reverse:Math.floor((time+offset)/34)%2===1};
}
export function makeCrossing(x:number,z:number,heading:number,width:number,officer:THREE.Group){
  const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=-heading;
  const simple=(color:number)=>new THREE.MeshStandardMaterial({color,roughness:.8});
  const grey=simple(0x424944),paint=simple(0xd3cec1);
  function box(w:number,h:number,d:number,px:number,y:number,pz:number,mat:THREE.Material){
    const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(px,y,pz);g.add(m);return m;
  }
  for(let xx=-width/2+.45;xx<width/2;xx+=.95)box(.43,.018,2.7,xx,.067,0,paint);
  const lamps:THREE.MeshBasicMaterial[][]=[];
  const pedLamps:THREE.MeshBasicMaterial[]=[];
  for(const side of [-1,1]){
    const px=side*(width*.5+.36);
    box(.10,3.65,.10,px,1.83,side*.9,grey);
    box(.43,1.12,.3,px,3.27,side*.9,grey);
    const bank=[0,1,2].map((_,i)=>{
      const m=new THREE.MeshBasicMaterial();const bulb=new THREE.Mesh(new THREE.SphereGeometry(.115,8,6),m);
      bulb.position.set(px,3.61-i*.34,side*1.06);g.add(bulb);return m;
    });lamps.push(bank);
    const walk=new THREE.MeshBasicMaterial();pedLamps.push(walk);
    box(.18,.22,.20,px-side*.1,2.05,side*.9,walk);
  }
  officer.position.set(width*.5+.92,0,1.15);g.add(officer);
  const arm=officer.getObjectByName('rightArm')!;
  function update(time:number,offset:number){
    const state=signalState(time,offset);
    lamps.forEach(bank=>{bank[0].color.setHex(state.red?0xff3326:0x582926);bank[1].color.setHex(state.amber?0xffb621:0x50422c);bank[2].color.setHex(!state.red&&!state.amber?0x21df75:0x253d30);});
    pedLamps.forEach(m=>m.color.setHex(state.walk?0x37df75:0xde462f));
    arm.rotation.z=state.red?-1.4:-.38+.32*Math.sin(time*2);
  }
  return {group:g,update};
}
