// pictures for the four tiles, from the app itself
import { chromium } from 'playwright'; import fs from 'fs'; // kept as frontend/tools/make-home-pictures.mjs
 const b=await chromium.launch({channel:'chrome',args:['--use-angle=gl','--ignore-gpu-blocklist']}); const p=await (await b.newContext({viewport:{width:900,height:560}})).newPage(); p.on('pageerror',e=>console.log('ERR',e.message));
await p.route(u=>u.pathname==='/src/main.js',async r=>{const x=await r.fetch(); await r.fulfill({response:x,body:await x.text()+'\n;Object.assign(window,{A:()=>avatar,S:stage,D:dressing,PA:party,RM:rooms,SK:showKind});'})});
await p.goto('http://localhost:5188/'); await p.waitForFunction(()=>window.A?.().kind==='male',null,{timeout:40000}); await p.waitForTimeout(2500);
await p.addStyleTag({content:'body>*:not(#stage),#stage>*:not(canvas){display:none!important} #stage{inset:0!important}'}); await p.waitForTimeout(500);
const add=(id,kind,spec={},look={})=>p.evaluate(([id,kind,spec,look])=>RM.debug.remote.show(id,{kind,spec,look,hair:null,photo:null},null,''),[id,kind,spec,look]);
const shot=async(name,place,pose,cam)=>{ await p.evaluate(([place,pose,cam])=>{PA.backdrop(place); window.pose=pose; S.controls.target.set(...cam.t); S.camera.position.set(...cam.p); S.controls.update();},[place,pose,cam]); await p.waitForTimeout(1300); const d=await p.evaluate(([pose])=>{ const c=document.createElement('canvas');c.width=460;c.height=200; const all=[A(),...RM.debug.remote.ids.map(i=>RM.debug.remote.avatarOf(i))]; all.forEach((a,i)=>{const q=pose[i]; a.object3d.visible=!!q; if(q){a.object3d.position.x=q[0];a.object3d.position.z=q[1];a.object3d.rotation.y=q[2];}}); S.picture(920,400,(r,sc)=>{const k=S.camera.clone(); k.clearViewOffset(); k.aspect=2.3; k.updateProjectionMatrix(); r.render(sc,k); c.getContext('2d').drawImage(r.domElement,0,0,460,200);}); return c.toDataURL('image/webp',0.82);},[pose]); fs.writeFileSync(`home-${name}.webp`,Buffer.from(d.split(',')[1],'base64')); };
await add('x2','female',{},{}); await add('x3','male',{skin_tone:'#85532f'},{layer:'hoodie'}); await add('x4','female',{skin_tone:'#a66e45'},{layer:'jacket'}); await p.waitForTimeout(1500);
await shot('avatar','sunset',[[-0.55,0,0.25],[0,0.15,0],[0.58,0,-0.25],null],{t:[0,1.42,0],p:[0,1.47,1.75]});
await shot('world','plaza',[[-1.5,1.5,0.9],[-0.4,2.2,-0.5],[1.2,1.2,-0.8],[2.2,2.4,-1.2]],{t:[0.1,1.15,1],p:[0.1,1.75,6.3]});
await shot('friends','beach',[null,[-0.42,0,0.6],[0.42,0,-0.6],null],{t:[0,1.4,0],p:[0,1.46,1.75]});
await p.evaluate(()=>A().setMouth({open:0.45})); await shot('talk','disco',[[0,0,0.12],null,null,null],{t:[0,1.5,0],p:[0.1,1.54,1.5]});
await b.close();
