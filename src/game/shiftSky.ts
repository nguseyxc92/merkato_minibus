import * as THREE from 'three';

// Game clock runs one minute per four seconds of active shift time.
export function shiftMinutes(start:number,seconds:number){return (start+seconds/4)%1440;}
const keys=[
  [0,0x26324a,0x495672,0x8fabc7,.15,.53],
  [5.5,0x4b536b,0xa78380,0xf4ac85,.44,.68],
  [7.5,0x8ab3d2,0xeac8a1,0xffdbab,1.72,.90],
  [12,0x72a7d2,0xddd6c3,0xffedcf,2.13,.88],
  [16,0x85abc5,0xe2c39d,0xffdaad,1.85,.84],
  [18.3,0x777d9c,0xdca084,0xffad6b,1.06,.75],
  [19.5,0x424963,0x85778a,0xb3bdd4,.32,.61],
  [22,0x26324a,0x495672,0x8fabc7,.15,.53],
  [24,0x26324a,0x495672,0x8fabc7,.15,.53],
];
export class ShiftSky{
  private material=new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,uniforms:{zenith:{value:new THREE.Color()},haze:{value:new THREE.Color()},sunColor:{value:new THREE.Color()},direction:{value:new THREE.Vector3()},power:{value:1}},
    vertexShader:'varying vec3 vRay;void main(){vRay=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 vRay;uniform vec3 zenith,haze,sunColor,direction;uniform float power;
      void main(){vec3 ray=normalize(vRay);float dotSun=max(dot(ray,direction),0.);
      vec3 color=mix(haze,zenith,smoothstep(-.02,.70,ray.y))+sunColor*power*(.28*pow(dotSun,22.)+1.5*smoothstep(.99975,.99996,dotSun));
      gl_FragColor=vec4(color,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`});
  readonly dome=new THREE.Mesh(new THREE.SphereGeometry(880,40,20),this.material);
  private color=new THREE.Color();
  constructor(){this.dome.renderOrder=-4;}
  update(minutes:number,x:number,z:number,sun:THREE.DirectionalLight,hemi:THREE.HemisphereLight,fog:THREE.Fog,horizon:THREE.Mesh){
    const hour=minutes/60,end=keys.findIndex(k=>k[0]>hour),a=keys[end-1],b=keys[end];
    const t=THREE.MathUtils.smoothstep(hour,a[0],b[0]),u=this.material.uniforms;
    for(const [index,name] of [[1,'zenith'],[2,'haze'],[3,'sunColor']] as const){
      u[name].value.setHex(a[index]).lerp(this.color.setHex(b[index]),t);
    }
    const angle=(hour-6)*Math.PI/12;
    const dir=u.direction.value as THREE.Vector3;
    dir.set(Math.cos(angle),Math.max(.12,Math.sin(angle)),.32).normalize();
    sun.position.copy(dir).multiplyScalar(145);sun.position.x+=x;sun.position.z+=z;
    sun.target.position.set(x,0,z);sun.color.copy(u.sunColor.value);
    sun.intensity=THREE.MathUtils.lerp(a[4],b[4],t);
    hemi.intensity=THREE.MathUtils.lerp(a[5],b[5],t);
    u.power.value=THREE.MathUtils.smoothstep(sun.intensity,.2,1.5);
    hemi.color.copy(u.zenith.value).lerp(this.color.setHex(0xffffff),.4);
    fog.color.copy(u.haze.value);fog.far=460+150*u.power.value;
    this.dome.position.set(x,0,z);horizon.position.set(x,43,z);
    (horizon.material as THREE.MeshBasicMaterial).color.copy(u.haze.value).multiplyScalar(.68+.38*u.power.value);
    return 1-THREE.MathUtils.smoothstep(sun.intensity,.3,1.3);
  }
  dispose(){this.material.dispose();this.dome.geometry.dispose();}
}
