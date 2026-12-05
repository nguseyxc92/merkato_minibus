import seat from '../assets/audio/seat.ogg';
import sit from '../assets/audio/sit.ogg';
import next from '../assets/audio/next.ogg';
import thanks from '../assets/audio/thanks.ogg';
import fine from '../assets/audio/fine.ogg';
import argue from '../assets/audio/argue.ogg';
import board from '../assets/audio/board.ogg';
import depart from '../assets/audio/depart.ogg';
import fare from '../assets/audio/fare.ogg';
import coffee from '../assets/audio/coffee.ogg';
import price from '../assets/audio/price.ogg';
import reply from '../assets/audio/reply.ogg';
import stop from '../assets/audio/stop.ogg';

const clips={board,depart,fare,coffee,price,reply,stop,seat,sit,next,thanks,fine,argue};
export class MarketSound {
  private voices=new Map<string,HTMLAudioElement>();
  private nextCall=4;
  private nextCabin=6;
  private cabinIndex=0;
  private callIndex=0;
  private active=false;
  muted=false;
  private streetGain=.55;private cabinGain=1;private bases=new Map<string,number>();
  private gainFor(c:string){return c==='street'?this.streetGain:this.cabinGain;}
  /** Driving: street voices are muffled by the cab. On foot: vendors are clear, cab voices fade with distance. */
  setMix(street:number,cabin:number){this.streetGain=street;this.cabinGain=cabin;this.voices.forEach((v,c)=>{v.volume=Math.min(1,(this.bases.get(c)??.3)*this.gainFor(c));});}
  get mix(){return {street:this.streetGain,cabin:this.cabinGain};}
  activate(on:boolean){this.active=on;if(!on)this.voices.forEach(v=>v.pause());}
  setMute(value:boolean){this.muted=value;this.voices.forEach(v=>v.muted=value);}
  speak(line:keyof typeof clips,channel:'street'|'cabin'|'passenger'='cabin'){
    if(!this.active||this.muted)return;
    this.voices.get(channel)?.pause();
    const base=channel==='street'?.30:channel==='passenger'?.39:.74;this.bases.set(channel,base);const voice=new Audio(clips[line]);voice.volume=Math.min(1,base*this.gainFor(channel));
    this.voices.set(channel,voice);void voice.play().catch(()=>{});
  }
  reset(){this.voices.forEach(v=>v.pause());this.nextCall=4;this.nextCabin=6;this.cabinIndex=this.callIndex=0;}
  update(time:number,hearStalls:boolean,passengers:number){
    if(!this.active||this.muted)return;
    if(!hearStalls)this.voices.get('street')?.pause();
    else if(time>=this.nextCall){
      const lines=['coffee','price','reply'] as const;
      this.speak(lines[this.callIndex++%3],'street');this.nextCall=time+(this.callIndex%3===2?2.1:13);
    }
    if(!passengers||this.cabinGain<.04){this.voices.get('passenger')?.pause();return;}
    if(time>=this.nextCabin){
      const lines=['seat','sit','next','thanks'] as const;
      this.speak(lines[this.cabinIndex++%4],'passenger');this.nextCabin=time+(this.cabinIndex%2?2.5:16);
    }
  }
  dispose(){this.activate(false);}
}
