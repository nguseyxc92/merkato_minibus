export interface Body {x:number;z:number;heading:number;halfWidth?:number;halfLength?:number}
export function contact(x:number,z:number,r:number,b:Body){
  const dx=x-b.x,dz=z-b.z,w=b.halfWidth??.93,l=b.halfLength??2.36;
  if(Math.abs(dx)>l+w+r||Math.abs(dz)>l+w+r)return null;
  const c=Math.cos(b.heading),s=Math.sin(b.heading);
  const across=dx*c+dz*s,along=dx*s-dz*c;
  const ex=Math.abs(across)-w,ez=Math.abs(along)-l;
  let nx=0,nz=0,depth=0;
  if(ex<=0&&ez<=0){
    if(ex>ez){nx=Math.sign(across)||1;depth=r-ex;}
    else{nz=Math.sign(along)||1;depth=r-ez;}
  }else{
    nx=Math.sign(across)*Math.max(0,ex);nz=Math.sign(along)*Math.max(0,ez);
    const d=Math.hypot(nx,nz);if(d>=r)return null;
    nx/=d;nz/=d;depth=r-d;
  }
  return {nx:nx*c+nz*s,nz:nx*s-nz*c,depth};
}
export function separatePerson(p:{x:number;z:number},bodies:Body[],radius=.32){
  for(let pass=0;pass<3;pass++){
    let moved=false;
    for(const b of bodies){const hit=contact(p.x,p.z,radius,b);if(hit){
      p.x+=hit.nx*(hit.depth+.005);p.z+=hit.nz*(hit.depth+.005);moved=true;
    }}
    if(!moved)break;
  }
}

/** Minimum horizontal displacement of a out of b, using both vehicles' local axes. */
export function bodyContact(a:Body,b:Body){
  const dx=a.x-b.x,dz=a.z-b.z;
  if(Math.abs(dx)>7||Math.abs(dz)>7)return null;
  const ax=Math.cos(a.heading),az=Math.sin(a.heading),bx=Math.cos(b.heading),bz=Math.sin(b.heading);
  let depth=Infinity,nx=0,nz=0;
  for(const [x,z] of [[ax,az],[az,-ax],[bx,bz],[bz,-bx]]){
    const radiusA=(a.halfWidth??.93)*Math.abs(x*ax+z*az)+(a.halfLength??2.36)*Math.abs(x*az-z*ax);
    const radiusB=(b.halfWidth??.93)*Math.abs(x*bx+z*bz)+(b.halfLength??2.36)*Math.abs(x*bz-z*bx);
    const center=dx*x+dz*z,overlap=radiusA+radiusB-Math.abs(center);
    if(overlap<=0)return null;
    if(overlap<depth){depth=overlap;nx=x*(Math.sign(center)||1);nz=z*(Math.sign(center)||1);}
  }
  return {nx,nz,depth};
}
