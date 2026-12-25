// pictures for the four tiles, from the app itself
import { chromium } from 'playwright'; import fs from 'fs'; // kept as frontend/tools/make-home-pictures.mjs
 const b=await chromium.launch({channel:'chrome',args:['--use-angle=gl','--ignore-gpu-blocklist']}); const p=await (await b.newContext({viewport:{width:900,height:560}})).newPage(); p.on('pageerror',e=>console.log('ERR',e.message));
await p.route(u=>u.pathname==='/src/main.js',async r=>{const x=await r.fetch(); await r.fulfill({response:x,body:await x.text()+'\n;Object.assign(window,{A:()=>avatar,S:stage,D:dressing,PA:party,RM:rooms,SK:showKind});'})});
await p.goto('http://localhost:5188/'); await p.waitForFunction(()=>window.A?.().kind==='male',null,{timeout:40000}); await p.waitForTimeout(2500);
await p.addStyleTag({content:'body>*:not(#stage),#stage>*:not(canvas){display:none!important} #stage{inset:0!important}'}); await p.waitForTimeout(500);
const add=(id,kind,spec={},look={})=>p.evaluate(([id,kind,spec,look])=>RM.debug.remote.show(id,{kind,spec,look,hair:null,photo:null},null,''),[id,kind,spec,look]);
const shot=async(name,place,pose,cam)=>{ await p.evaluate(([place,pose,cam])=>{PA.backdrop(place); window.pose=pose; S.controls.target.set(...cam.t); S.camera.position.set(...cam.p); S.controls.update();},[place,pose,cam]); await p.waitForTimeout(1300); const d=await p.evaluate(([pose])=>{ const c=document.createElement('canvas');c.width=460;c.height=200; const all=[A(),...RM.debug.remote.ids.map(i=>RM.debug.remote.avatarOf(i))]; all.forEach((a,i)=>{const q=pose[i]; a.object3d.visible=!!q; if(q){a.object3d.position.x=q[0];a.object3d.position.z=q[1];a.object3d.rotation.y=q[2];}}); S.picture(920,400,(r,sc)=>{const k=S.camera.clone(); k.clearViewOffset(); k.aspect=2.3; k.updateProjectionMatrix(); r.render(sc,k); c.getContext('2d').drawImage(r.domElement,0,0,460,200);}); return c.toDataURL('image/webp',0.82);},[pose]); fs.writeFileSync(`home-${name}.webp`,Buffer.from(d.split(',')[1],'base64')); };
const RED={topColor:'#5a1f2b'},DAY={topColor:'#e8e4da',bottomColor:'#2b2f36',shoeColor:'#4a3222',layer:'blazer',layerColor:'#7a6650',layerColor2:'#5e4d3b'},LEATHER={topColor:'#d9d6cf',layer:'jacket',layerColor:'#241f1d',layerColor2:'#8d8a84'}; // a phone shows only the middle 60 % of each picture
await add('x2','female',{},RED); await add('x3','male',{skin_tone:'#85532f'},DAY); await add('x4','female',{skin_tone:'#a66e45',hair_color:'#17110e'},LEATHER); await p.waitForTimeout(4500);
await shot('avatar','studio',[[0,0.15,0],[-0.46,0,0.2],[0.46,0,-0.2],null],{t:[0,1.36,0],p:[0,1.44,1.9]});
await shot('world','plaza',[[-0.95,1.9,0.8],[-0.4,2.3,-0.2],[0.42,1.9,0.1],[0.9,2.2,-0.9]],{t:[0,1.15,1],p:[0,1.7,6.6]});
await shot('friends','rooftop',[null,[-0.36,0,0.8],[0.36,0,-0.8],null],{t:[0,1.4,0],p:[0.4,1.46,1.7]});
await p.evaluate(()=>A().setMouth({open:0.4})); await shot('talk','candle',[[0,0,0.12],null,null,null],{t:[0,1.5,0],p:[0.1,1.56,1.35]});
await b.close();
