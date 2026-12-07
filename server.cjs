const http=require('node:http');
const crypto=require('node:crypto');
const {makePlayer,newRaid,stepRaid}=require('./combat.js');
const rooms=new Map();
const codeChars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function code(){return Array.from({length:6},()=>codeChars[crypto.randomInt(codeChars.length)]).join('');}
function fail(message){throw new Error(message);}
function join(room,data){
  if(room.state)fail('이미 시작한 레이드입니다.');
  if(room.members.size>=4)fail('방이 가득 찼습니다.');
  const id=crypto.randomBytes(12).toString('hex'),token=crypto.randomBytes(24).toString('hex');
  room.members.set(id,{token,p:makePlayer(id,data.job,data.power,data.guard),input:{},last:Date.now(),seq:0});
  return {id,token,code:room.code};
}
function view(room){return {code:room.code,state:room.state,party:[...room.members.values()].map(m=>({id:m.p.id,job:m.p.job}))};}
function remove(room,id){room.members.delete(id);if(room.state)room.state.players=room.state.players.filter(p=>p.id!==id);if(!room.members.size)rooms.delete(room.code);}
function handle(route,d){
  if(route==='create'){
    if(rooms.size>=256)fail('현재 방이 가득 찼습니다.');
    let key=code();while(rooms.has(key))key=code();
    const room={code:key,members:new Map(),state:null};rooms.set(key,room);return join(room,d);
  }
  const room=rooms.get(String(d.code).toUpperCase());if(!room)fail('방을 찾을 수 없습니다.');
  if(route==='join')return join(room,d);
  const m=room.members.get(d.id);if(!m||m.token!==d.token)fail('접속이 종료됐습니다.');
  m.last=Date.now();
  if(route==='leave'){remove(room,d.id);return {};}
  if(route==='start'&&!room.state)room.state=newRaid([...room.members.values()].map(v=>v.p));
  if(route==='input' && Number.isSafeInteger(d.seq)&&d.seq>m.seq){
    m.seq=d.seq;
    for(const k of ['x','y'])m.input[k]=Math.max(-1,Math.min(1,Number(d[k])||0));
    m.input.attack=!!d.attack;m.input.roll||=!!d.roll;m.input.skill||=!!d.skill;
  }
  return view(room);
}
setInterval(()=>{for(const room of rooms.values()){
  const inputs={};for(const [id,m] of room.members){
    if(Date.now()-m.last>15000){remove(room,id);continue;}
    inputs[id]=Date.now()-m.last<750?m.input:{};
  }
  if(room.state)stepRaid(room.state,inputs,.05);
  for(const m of room.members.values()){m.input.roll=false;m.input.skill=false;}
}},50);
http.createServer(async(req,res)=>{
  const respond=(status,obj)=>{res.writeHead(status,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*','Cache-Control':'no-store'});res.end(JSON.stringify(obj));};
  if(req.url==='/health')return respond(200,{ok:true});
  if(req.method!=='POST'||!/^\/(create|join|start|input|leave)$/.test(req.url))return respond(404,{error:'지원하지 않는 요청입니다.'});
  try{let body='';for await(const chunk of req){body+=chunk;if(body.length>4096)fail('요청이 너무 큽니다.');}
    respond(200,handle(req.url.slice(1),JSON.parse(body)));
  }catch(e){respond(400,{error:e.message});}
}).listen(process.env.PORT||8787,'0.0.0.0',()=>console.log('Moonkeep raid server ready'));
