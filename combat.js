// Shared by the Android client (solo) and the dedicated server (co-op).
(function (root) {
  const clamp = (x,a,b) => Math.max(a, Math.min(b,x));
  function makePlayer(id, job, power=0, guard=0) {
    return {id,job:job==='archer'?'archer':'swordsman',x:310,y:330,hp:100,max:100,
      power:clamp(Number(power)||0,0,40),guard:clamp(Number(guard)||0,0,25),face:1,
      cd:0,skillCd:0,rollCd:0,roll:0,dx:1,dy:0,swing:0,skillFx:0};
  }
  function move(p,x,y,speed,dt) {
    const len=Math.max(1,Math.hypot(x,y));
    p.x=clamp(p.x+x/len*speed*dt,48,912);
    p.y=clamp(p.y+y/len*speed*dt,208,446);
  }
  function drive(p,input,dt) {
    for(const key of ['cd','skillCd','rollCd','roll','swing','skillFx']) p[key]=Math.max(0,p[key]-dt);
    const x=clamp(input.x||0,-1,1), y=clamp(input.y||0,-1,1);
    if(input.roll && p.rollCd<=0) {
      const len=Math.hypot(x,y); p.dx=len?x/len:p.face; p.dy=len?y/len:0;
      p.roll=.32;p.rollCd=2.8;p.swing=0;p.cd=.32;
    }
    if(p.roll>0) move(p,p.dx,p.dy,305,dt);
    else {move(p,x,y,121,dt);if(Math.abs(x)>.1)p.face=Math.sign(x);}
  }
  function strike(p,input,targets) {
    if(p.roll>0||p.hp<=0)return;
    const skill=input.skill && p.skillCd<=0;
    if(!skill && (!input.attack||p.cd>0))return;
    const ranged=p.job==='archer';
    const reach=(ranged?219:54)+(skill?45:0);
    let hits=targets.filter(t=>t.hp>0 && Math.hypot(p.x-t.x,p.y-t.y)<reach+(t.radius||0))
      .sort((a,b)=>Math.hypot(p.x-a.x,p.y-a.y)-Math.hypot(p.x-b.x,p.y-b.y));
    if(!skill)hits=hits.slice(0,1);
    p.cd=ranged?.48:.39;p.swing=.23;
    if(skill){p.skillCd=4.5;p.skillFx=.36;}
    const target=hits[0]; if(target)p.face=Math.sign(target.x-p.x)||p.face;
    p.aimX=target?target.x:p.x+p.face*reach;p.aimY=target?target.y:p.y;
    for(const t of hits)t.hp=Math.max(0,t.hp-(ranged?10:14)-p.power-(skill?24+p.power:0));
  }
  function newRaid(players) {
    const max=510+Math.max(0,players.length-1)*330;
    players.forEach((p,i)=>{p.x=280+i*43;p.y=320+(i%2)*45;});
    return {players,boss:{x:590,y:320,hp:max,max,radius:22,phase:'rest',timer:.9,
      pattern:-1,angle:Math.PI,ox:590,oy:320,dist:0,prev:0,hit:[]},result:''};
  }
  function stepRaid(s,inputs,dt) {
    if(s.result)return;
    const b=s.boss;
    for(const p of s.players)if(p.hp>0){const i=inputs[p.id]||{};drive(p,i,dt);strike(p,i,[b]);}
    if(b.hp<=0){s.result='win';return;}
    const alive=s.players.filter(p=>p.hp>0);
    if(!alive.length){s.result='lose';return;}
    const t=alive.reduce((a,p)=>Math.hypot(p.x-b.x,p.y-b.y)<Math.hypot(a.x-b.x,a.y-b.y)?p:a);
    b.timer-=dt;
    if(b.phase==='rest'){
      const dx=t.x-b.x,dy=t.y-b.y,dist=Math.hypot(dx,dy);
      if(dist>42)move(b,dx/dist,dy/dist,64,dt);
      if(b.timer<=0){b.phase='warn';b.pattern=(b.pattern+1)%3;b.timer=[.9,1.05,1.1][b.pattern];
        b.angle=Math.atan2(t.y-b.y,t.x-b.x);b.ox=b.x;b.oy=b.y;b.dist=0;b.hit=[];}
    }else if(b.phase==='warn'){
      if(b.timer<=0){b.phase='active';b.timer=[.22,.52,1.65][b.pattern];}
    }else{
      b.prev=b.dist;b.dist+=dt*[0,540,280][b.pattern];
      if(b.pattern===1){b.x=clamp(b.ox+Math.cos(b.angle)*b.dist,48,912);b.y=clamp(b.oy+Math.sin(b.angle)*b.dist,208,446);}
      for(const p of alive){
        const dx=p.x-b.ox,dy=p.y-b.oy,r=Math.hypot(dx,dy);
        const diff=Math.atan2(Math.sin(Math.atan2(dy,dx)-b.angle),Math.cos(Math.atan2(dy,dx)-b.angle));
        const hit=b.pattern===0?r<151 && Math.abs(diff)<.73:b.pattern===1?Math.hypot(p.x-b.x,p.y-b.y)<37:r>=b.prev-9&&r<=b.dist+9;
        if(hit&&p.roll<=0&&!b.hit.includes(p.id)){p.hp=Math.max(0,p.hp-Math.max(14,[34,43,38][b.pattern]-p.guard));b.hit.push(p.id);}
      }
      if(b.timer<=0){b.phase='rest';b.timer=b.hp/b.max<.45?.58:1.08;}
    }
  }
  const api={makePlayer,drive,strike,newRaid,stepRaid,clamp};
  if(typeof module!=='undefined')module.exports=api;else root.Combat=api;
})(globalThis);
