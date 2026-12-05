import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { localStore } from '../server/store.mjs';
import { handle } from '../server/app.mjs';

test('Complete gift flow, permissions, private votes, persistence, and deletion', async()=>{
 const dir=await mkdtemp(join(tmpdir(),'family-gift-'));let store=await localStore(join(dir,'test.sqlite'));
 const server=createServer((req,res)=>handle(req,res,store));server.listen(0,'127.0.0.1');await once(server,'listening');
 const base=`http://127.0.0.1:${server.address().port}/api/`;
 const call=async(path,data,token,cookie)=>{const res=await fetch(base+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...(cookie?{Cookie:cookie}:{})},body:data?JSON.stringify(data):undefined});return {status:res.status,body:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};};
 try{
  for (const [file,type] of [['christmas-gift-wrapping-v2.webp','image/webp'],['christmas-evergreen.jpg','image/jpeg'],['fonts/fraunces-regular.woff2','font/woff2']]) {
    const asset=await fetch(new URL('/'+file,base),{method:'HEAD'});
    assert.equal(asset.status,200);
    assert.equal(asset.headers.get('content-type'),type);
  }
  const c=await call('rooms',{name:'Alex',recipient:'Mom',occasion:'Christmas surprise',description:' A thank-you gift from the grandchildren. ',budget:150,currency:'USD',revealAt:new Date(Date.now()+86400000).toISOString(),demo:true});assert.equal(c.status,201);
  const {token,room}=c.body;const path='rooms/'+room.id;
  assert.equal(room.occasion,'Christmas surprise');
  assert.equal(room.description,'A thank-you gift from the grandchildren.');
  assert.equal(room.paid,40);
  assert.equal(room.members.find(x=>x.name==='Sam').payment.status,'pending');
  assert.equal((await call(path)).status,403);
  const beforeReveal=(await call(path+'/recipient',null,room.recipientToken)).body;
  assert.equal(beforeReveal.gift,null);
  assert.equal(beforeReveal.description,undefined);
  const joined=await call(path+'/join',{name:'Maya'},room.invite);const memberToken=joined.body.token;
  assert.equal(joined.body.room.recipientToken,undefined);
  assert.equal(joined.body.room.description,room.description);
  assert.equal((await call(path+'/details',{occasion:'Birthday',description:'Unauthorized'},memberToken)).status,403);
  assert.equal((await call(path+'/details',{occasion:'Birthday',description:'x'.repeat(501)},token)).status,400);
  const edited=await call(path+'/details',{occasion:'Birthday',description:'Surprise for Mom.\nFrom all of us.'},token);
  assert.equal(edited.status,200);
  assert.equal(edited.body.occasion,'Birthday');
  assert.equal((await call(path+'/select',{ideaId:room.ideas[0].id},memberToken)).status,403);
  const voters=await Promise.all(Array.from({length:5},(_,i)=>call(path+'/join',{name:'Member '+i},room.invite)));
  await Promise.all(voters.map(v=>call(path+'/vote',{ideaId:room.ideas[0].id},v.body.token)));
  await call(path+'/vote',{ideaId:room.ideas[0].id},token);
  const voted=await call(path+'/vote',{ideaId:room.ideas[1].id},token);
  assert.equal(voted.body.voteCount,8);assert.equal(voted.body.ideas[0].votes,null);assert.equal(voted.body.myVote,room.ideas[1].id);
  assert.equal((await call(path+'/ideas',{title:'Bad URL',note:'test',price:10,url:'javascript:alert(1)'},token)).status,400);
  await call(path+'/message',{text:'Love you!'},memberToken);
  await call(path+'/message',{text:'Love you, Mom!'},memberToken);
  const m=await call(path,null,memberToken);assert.equal(m.body.messages.filter(x=>x.name==='Maya').length,1);
  store.close();store=await localStore(join(dir,'test.sqlite'));
  assert.equal((await call(path,null,token)).body.recipient,'Mom');
  assert.equal((await call(path,null,memberToken)).body.description,'Surprise for Mom.\nFrom all of us.');
  await call(path+'/pledge',{amount:50},token);
  const pledged=await call(path+'/pledge',{amount:25},memberToken);assert.equal(pledged.body.pledged,140);
  const changed=await call(path+'/pledge',{amount:20},memberToken);assert.equal(changed.body.pledged,135);
  assert.equal((await call(path+'/method',{type:'bank',label:'Family bank',bank:'BCA',holder:'Alex',account:'123456'},memberToken)).status,403);
  const bank=(await call(path+'/method',{type:'bank',label:'Family bank',bank:'BCA',holder:'Alex',account:'123456'},token)).body.methods.at(-1);
  const paypal=(await call(path+'/method',{type:'paypal',label:'Family PayPal',link:'https://paypal.me/alex'},token)).body.methods.at(-1);
  const crypto=(await call(path+'/method',{type:'crypto',label:'USDT wallet',asset:'USDT',network:'Ethereum',address:'0x1234567890'},token)).body.methods.at(-1);
  assert.equal(paypal.type,'paypal');assert.equal(crypto.network,'Ethereum');
  assert.equal((await call(path+'/payment',{methodId:bank.id,amount:20,sourceBank:'Mandiri',senderName:'Maya'},memberToken)).status,400);
  const pending=await call(path+'/payment',{methodId:bank.id,amount:20,sourceBank:'Mandiri',senderName:'Maya',reference:'TRX-ABC'},memberToken);
  assert.equal(pending.body.members.find(x=>x.name==='Maya').payment.status,'pending');
  assert.equal(pending.body.paymentProofs,undefined);
  const anotherMember=await call(path,null,voters[0].body.token);assert.equal(anotherMember.body.members.find(x=>x.name==='Maya').payment.amount,20);assert.equal(anotherMember.body.paymentProofs,undefined);
  const organizerView=await call(path,null,token);assert.equal(organizerView.body.paymentProofs[joined.body.room.me.id].sourceBank,'Mandiri');
  assert.equal((await call(path+'/review-payment',{memberId:joined.body.room.me.id,decision:'confirmed'},memberToken)).status,403);
  const mayaId=joined.body.room.me.id;
  const oldVersion=organizerView.body.members.find(m=>m.id===mayaId).payment.version;
  const revisedFields={methodId:bank.id,amount:25,sourceBank:'Mandiri',senderName:'Maya',reference:'TRX-CORRECTED'};
  assert.equal((await call(path+'/payment',revisedFields,memberToken)).status,200);
  assert.equal((await call(path+'/review-payment',{memberId:mayaId,decision:'confirmed',version:oldVersion},token)).status,409);
  const latest=(await call(path,null,token)).body.members.find(m=>m.id===mayaId).payment;
  assert.equal(latest.amount,25);
  assert.equal((await call(path+'/disable-method',{methodId:bank.id},memberToken)).status,403);
  assert.equal((await call(path+'/disable-method',{methodId:bank.id},token)).status,200);
  assert.equal((await call(path,null,memberToken)).body.methods.find(m=>m.id===bank.id).account,undefined);
  assert.equal((await call(path+'/payment',revisedFields,memberToken)).status,409);
  const confirmed=await call(path+'/review-payment',{memberId:mayaId,decision:'confirmed',version:latest.version},token);
  assert.equal(confirmed.body.paid,65);
  const signature='3YxU31MMvYMNtNT5mLPTFWXq6TDTycPLXGgU1yxPm4Na';
  const cryptoMember=voters[0].body;
  const reportCrypto=transactionHash=>call(path+'/payment',{methodId:crypto.id,amount:12,transactionHash},cryptoMember.token);
  const cryptoSubmitted=await reportCrypto(signature);
  assert.equal(cryptoSubmitted.body.members.find(x=>x.name==='Member 0').payment.status,'pending');
  const cryptoMemberId=cryptoMember.room.me.id;
  assert.deepEqual((await call(path,null,token)).body.paymentProofs[cryptoMemberId],{transactionHash:signature});
  const ethereumHash='0x'+'ab'.repeat(32);
  const tronHash='cd'.repeat(32);
  for (const [url,hash] of [
    [`https://etherscan.io/tx/${ethereumHash}`,ethereumHash],
    [`https://tronscan.org/#/transaction/${tronHash}`,tronHash],
    [`https://explorer.solana.com/tx/${signature}?cluster=devnet`,signature],
  ]) {
    const submitted=await reportCrypto(url);
    assert.equal(submitted.status,200);
    assert.equal(submitted.body.paymentProofs,undefined);
    assert.deepEqual((await call(path,null,token)).body.paymentProofs[cryptoMemberId],{transactionHash:hash,transactionUrl:url});
  }
  for (const invalid of [`http://etherscan.io/tx/${ethereumHash}`,`https://etherscan.io/address/${ethereumHash}`,`https://user@etherscan.io/tx/${ethereumHash}`]) {
    assert.equal((await reportCrypto(invalid)).status,400);
  }
  const pendingCrypto=(await call(path,null,token)).body.members.find(m=>m.id===cryptoMemberId).payment;
  const rejected=await call(path+'/review-payment',{memberId:cryptoMemberId,decision:'rejected',version:pendingCrypto.version},token);assert.equal(rejected.body.paid,65);
  assert.equal((await call(path+'/pledge',{amount:1},memberToken)).status,409);
  assert.equal((await call(path+'/payment',{methodId:bank.id,amount:1,sourceBank:'Mandiri',senderName:'Maya',reference:'TRX-2'},memberToken)).status,409);
  const credentials={username:'Example_Organizer',password:'a fictional password for local tests'};
  const registered=await call('account/register',credentials);
  assert.equal(registered.status,200);
  assert.match(registered.cookie,/^fg_organizer=/);
  assert.equal((await call('account/login',{...credentials,password:'wrong password'})).status,401);
  const account=(await call('account/login',{...credentials,username:credentials.username.toLowerCase()}));
  assert.equal(account.body.account.username,credentials.username);
  const createCurrencyRoom = (currency,budget,cookie=account.cookie) => call('rooms',{
    name:'Alex',recipient:'Mom',occasion:'Holiday surprise',currency,budget,
    revealAt:new Date(Date.now()+86400000).toISOString()
  },null,cookie);
  assert.equal((await createCurrencyRoom('USD',30,null)).status,401);
  for (const [currency,budget] of [['CNY',150.25],['VND',150000],['RUB',150.25],['JPY',1500]]) {
    const created = await createCurrencyRoom(currency,budget);
    assert.equal(created.status,201);
    assert.equal(created.body.room.currency,currency);
    assert.equal(created.body.room.budget,budget);
  }
  assert.equal((await createCurrencyRoom('JPY',150.5)).status,400);
  assert.equal((await createCurrencyRoom('USDT',1.0000001)).status,400);
  const usdt = await createCurrencyRoom('USDT',12.345678);
  assert.equal(usdt.status,201);
  assert.equal(usdt.body.room.budget,12.345678);
  const usdtPath = 'rooms/'+usdt.body.room.id;
  assert.equal(usdt.body.token,null);
  const asOrganizer=(suffix,data)=>call(usdtPath+suffix,data,null,account.cookie);
  assert.equal((await call(usdtPath)).status,403);
  assert.equal((await asOrganizer('',null)).body.me.accountHost,true);
  assert.equal((await call('account/rooms',null,null,account.cookie)).body.rooms.length,5);
  const ownerOpeningInvite=await call(usdtPath+'/join',{name:'Duplicate'},usdt.body.room.invite,account.cookie);
  assert.equal(ownerOpeningInvite.body.room.me.host,true);
  assert.equal(ownerOpeningInvite.body.room.members.length,1);
  const wallet = {type:'crypto',label:'Token wallet',asset:'USDT',network:'Tron',address:'ExampleWalletAddress'};
  assert.equal((await asOrganizer('/method',{...wallet,asset:'ETH'})).status,400);
  assert.equal((await asOrganizer('/method',{type:'bank',label:'Bank'})).status,400);
  const usdtMethod = await asOrganizer('/method',wallet);
  assert.equal(usdtMethod.status,200);
  const report = {methodId:usdtMethod.body.methods[0].id,amount:'0.000001',transactionHash:'ab'.repeat(32)};
  assert.equal((await asOrganizer('/pledge',{amount:'0.000001'})).body.pledged,0.000001);
  const usdtReport=await asOrganizer('/payment',report);
  assert.equal(usdtReport.body.myPayment.amount,0.000001);
  await asOrganizer('/funding',{closed:true});
  assert.equal((await asOrganizer('/payment',report)).status,409);
  const microVersion=usdtReport.body.members[0].payment.version;
  const usdtConfirmed = await asOrganizer('/review-payment',{memberId:usdt.body.room.me.id,decision:'confirmed',version:microVersion});
  assert.equal(usdtConfirmed.body.paid,0.000001);
  const legacy = (await call('rooms',{name:'Legacy host',recipient:'Legacy recipient',occasion:'Birthday',budget:50,currency:'USD',revealAt:new Date(Date.now()+86400000).toISOString(),demo:true})).body;
  const legacyPath = 'rooms/'+legacy.room.id;
  await store.update(legacy.room.id, r => { r.demo = false; delete r.description; });
  assert.equal((await call(legacyPath+'/claim',{},legacy.token)).status,401);
  assert.equal((await call(legacyPath+'/claim',{},null,account.cookie)).status,403);
  assert.equal((await call(legacyPath+'/claim',{},legacy.token,account.cookie)).body.me.accountHost,true);
  assert.equal((await call(legacyPath,null,legacy.token)).status,403);
  assert.equal((await call(legacyPath,null,null,account.cookie)).body.me.host,true);
  assert.equal((await call(legacyPath,null,null,account.cookie)).body.description,'');
  assert.equal((await call(legacyPath+'/details',{occasion:'Christmas surprise',description:'A shared gift.'},null,account.cookie)).body.description,'A shared gift.');
  assert.equal((await call(legacyPath+'/details',{occasion:'Christmas surprise',description:''},null,account.cookie)).body.description,'');
  assert.equal((await call('account/logout',{},null,account.cookie)).status,200);
  assert.equal((await asOrganizer('',null)).status,403);
  assert.equal((await call(path+'/close-vote',{},memberToken)).status,403);
  const closed=await call(path+'/close-vote',{},token);assert.equal(closed.body.ideas[0].votes,7);assert.equal(closed.body.selected,null);
  assert.equal((await call(path+'/vote',{ideaId:room.ideas[1].id},memberToken)).status,409);
  const selected=await call(path+'/select',{ideaId:room.ideas[0].id},token);assert.equal(selected.body.ideas[0].votes,7);
  assert.equal((await call(path+'/vote',{ideaId:room.ideas[1].id},memberToken)).status,409);
  assert.equal((await call(path+'/recipient',null,room.recipientToken)).body.ready,false);
  await call(path+'/reveal',{},token);
  const surprise=await call(path+'/recipient',null,room.recipientToken);assert.equal(surprise.body.ready,true);assert.equal(surprise.body.gift.title,room.ideas[0].title);assert.equal(surprise.body.messages.length,3);
  assert.equal(surprise.body.description,undefined);
  assert.equal((await call(path+'/message',{text:'late'},memberToken)).status,409);
  const lateReport={methodId:paypal.id,amount:8,senderName:'Member 1',transactionId:'LOCAL-AUDIT-FAKE'};
  assert.equal((await call(path+'/payment',lateReport,voters[1].body.token)).status,200);
  await call(path+'/delete',{},token);assert.equal((await call(path,null,token)).status,403);assert.equal((await call(path+'/recipient',null,room.recipientToken)).status,403);
  assert.equal((await store.get(room.id)).description,undefined);
 }finally{server.close();store.close();await rm(dir,{recursive:true,force:true});}
});

test('Scheduled reveal opens from persisted time without a background timer',async()=>{
 const store=await localStore(':memory:');const server=createServer((req,res)=>handle(req,res,store));server.listen(0,'127.0.0.1');await once(server,'listening');const base=`http://127.0.0.1:${server.address().port}/api/rooms`;
 try{const c=await (await fetch(base,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'A',recipient:'B',occasion:'Holiday',budget:10,currency:'USD',revealAt:new Date(Date.now()+86400000).toISOString(),demo:true})})).json();
 await store.update(c.room.id,r=>{r.selected=r.ideas[0].id;r.revealAt=new Date(Date.now()-1000).toISOString();});
 const r=await (await fetch(base+'/'+c.room.id+'/recipient',{headers:{Authorization:'Bearer '+c.room.recipientToken}})).json();assert.equal(r.ready,true);
 }finally{server.close();store.close();}
});
