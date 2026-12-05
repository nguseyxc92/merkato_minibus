import paths from './shiftPaths.json';
import type {MerkatoWorldData,RoutePoint,TurnCue} from './merkatoRoutes';
export type Origin='random'|'autobis_start'|'ketema'|'gojam_berenda';
export function selectShift(base:MerkatoWorldData,origin:Origin,previous:number,forceIndex?:number){
  const choices=paths.map((p,i)=>({p,i})).filter(({p,i})=>(origin==='random'||p.stops[0]===origin)&&i!==previous);
  const pool=forceIndex!==undefined?[{p:paths[forceIndex],i:forceIndex}]:choices.length?choices:paths.map((p,i)=>({p,i})).filter(({p})=>origin==='random'||p.stops[0]===origin);
  const {p,i}=pool[Math.floor(Math.random()*pool.length)];
  let distance=0;
  const route:RoutePoint[]=p.points.map((point,j)=>{
    const x=Number(point[0]),z=Number(point[1]),before=p.points[Math.max(0,j-1)],after=p.points[Math.min(p.points.length-1,j+1)];
    distance+=Math.hypot(x-Number(before[0]),z-Number(before[1]));
    return {id:j,x,z,s:distance,heading:Math.atan2(Number(after[0])-Number(before[0]),Number(before[1])-Number(after[1]))};
  });
  const stops=p.stops.map((id,k)=>{
    const original=base.stops.find(st=>st.id===id)!;
    return {...original,routeIdx:p.indices[k],s:route[p.indices[k]].s,isStart:k===0,isFinish:k===p.stops.length-1};
  });
  const turnCues:TurnCue[]=[];
  for(let j=1;j<route.length-1;j++){
    const a=route[j-1],b=route[j],c=route[j+1];
    const h1=Math.atan2(b.x-a.x,a.z-b.z),h2=Math.atan2(c.x-b.x,b.z-c.z);
    const delta=Math.atan2(Math.sin(h2-h1),Math.cos(h2-h1));
    if(Math.abs(delta)>.65)turnCues.push({direction:Math.abs(delta)>2.65?'uturn':delta>0?'right':'left',streetName:String(p.points[j+1][2])||'Market street',distanceM:0,s:b.s});
  }
  return {index:i,world:{...base,route,stops,turnCues,totalRouteLength:distance}};
}
