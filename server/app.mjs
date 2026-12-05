import { randomBytes, createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { currencies, isCryptoCurrency } from '../public/currencies.js';
import { accountRequest, getAccount } from './accounts.mjs';
const token = () => randomBytes(24).toString('base64url');
const hash = v => createHash('sha256').update(v || '').digest('hex');
const fail = (message, status=400) => { throw Object.assign(new Error(message), { status }); };
const str = (v, max=100) => { if (typeof v !== 'string' || !v.trim() || v.trim().length > max) fail(`Please enter text between 1 and ${max} characters.`); return v.trim(); };
function roomDescription(value = '') {
  if (typeof value !== 'string' || value.length > 500) fail('Use up to 500 characters for the gift description.');
  return value.trim();
}
const transactionIdPattern = /^[A-Za-z0-9_-]{20,180}$/;
const explorerTransactionPath = /\/(?:tx|txn|transactions?|txid)\/([A-Za-z0-9_-]{20,180})\/?$/i;

function cryptoPaymentProof(input) {
  const invalid = 'Enter a valid transaction hash, signature, or HTTPS explorer link.';
  if (typeof input !== 'string' || input.length > 1024) fail(invalid);
  const value = input.trim();
  if (transactionIdPattern.test(value)) return { transactionHash: value };

  const url = URL.parse(value);
  if (!/^https:\/\/\S+$/i.test(value) || url?.protocol !== 'https:' || url.username || url.password) fail(invalid);
  // Some explorers use a fragment route instead of a URL path.
  const fragmentPath = url.hash.slice(1).split('?')[0];
  const transactionHash = url.pathname.match(explorerTransactionPath)?.[1] ?? fragmentPath.match(explorerTransactionPath)?.[1];
  if (!transactionHash) fail(invalid);
  return { transactionHash, transactionUrl: url.href };
}

function amount(value, currency) {
  const isNumber = typeof value === 'number' || (typeof value === 'string' && value.trim() !== '');
  const number = isNumber ? Number(value) : NaN;
  if (!Number.isFinite(number) || number < 0 || number > 1_000_000_000) fail('Enter a valid amount.');
  const { decimals } = currencies[currency];
  if (Number(number.toFixed(decimals)) !== number) {
    fail(decimals === 0 ? `Enter a whole amount in ${currency}.` : `Use up to ${decimals} decimal places for ${currency}.`);
  }
  return number;
}
const open = r => !!r.selected && (r.revealed || Date.now() >= Date.parse(r.revealAt));
function member(r, token, account) {
  const isAccountOwner = account && r.ownerId === account.id;
  const m = isAccountOwner ? r.members.find(m => m.id === r.host) : r.members.find(m => m.secret && m.secret === hash(token));
  if (!m) fail('This room needs your member link. Join with an invitation.',403);
  return m;
}

function paymentVersion(payment) {
  return payment.id || hash(JSON.stringify(payment));
}

function view(r,m) {
  const locked = !!r.selected || !!r.votingClosed;
  const payments=r.payments||{};
  const host = m.id === r.host;
  const members = r.members.map(({id,name}) => {
    const payment = payments[id];
    return { id, name, pledge:r.pledges?.[id] || 0, payment: payment ? {
      amount:payment.amount, status:payment.status, methodId:payment.methodId,
      ...(host && { version:paymentVersion(payment) }),
    } : null };
  });
  const methods = (r.methods || []).map(method => method.disabled && !host
    ? { id:method.id, type:method.type, label:method.label, disabled:true }
    : method);
  return {
    id:r.id, recipient:r.recipient, occasion:r.occasion, description:r.description ?? '', budget:r.budget, currency:r.currency,
    revealAt:r.revealAt, selected:r.selected, votingClosed:locked, revealed:open(r), demo:r.demo,
    fundingClosed:!!r.fundingClosed, me:{id:m.id,name:m.name,host,accountHost:host && !!r.ownerId},
    members, methods, myPayment:payments[m.id] || null,
    paymentProofs:host ? Object.fromEntries(Object.entries(payments).map(([id,p])=>[id,p.proof])) : undefined,
    ideas:r.ideas.map(i=>({...i, votes:locked ? Object.values(r.votes).filter(v=>v===i.id).length : null})),
    myVote:r.votes[m.id] || null, voteCount:Object.keys(r.votes).length,
    pledged:Object.values(r.pledges||{}).reduce((a,b)=>a+b,0),
    paid:Object.values(payments).filter(p=>p.status==='confirmed').reduce((a,p)=>a+p.amount,0),
    myPledge:r.pledges?.[m.id] || 0, messages:r.messages, invite:r.invite,
    recipientToken:host ? r.recipientToken : undefined,
  };
}
async function body(req) { let s=''; for await (const c of req) { s+=c; if (s.length>20000) fail('Request is too large.',413); } try { return JSON.parse(s || '{}'); } catch { fail('Invalid request.'); } }
const send = (res,data,status=200) => { res.writeHead(status, {'Content-Type':'application/json','Cache-Control':'no-store'}); res.end(JSON.stringify(data)); };
const staticFiles = new Set([
  'index.html', 'app.js', 'i18n.js', 'currencies.js', 'style.css',
  'family-gift-logo.png', 'family-gift-icon.png', 'christmas-evergreen.jpg',
  'christmas-bell.png', 'christmas-gift-wrapping-v2.webp',
  'fonts/fraunces-regular.woff2', 'fonts/fraunces-italic.woff2', 'fonts/fraunces-OFL.txt',
]);
const mediaTypes = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2',
};

export async function handle(req,res,store) {
  try {
    res.setHeader('X-Content-Type-Options','nosniff'); res.setHeader('Referrer-Policy','no-referrer'); res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
    const url = new URL(req.url,'http://localhost');
    if (!url.pathname.startsWith('/api/')) {
      if (!['GET','HEAD'].includes(req.method)) fail('Method not allowed.',405);
      const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      if (!staticFiles.has(file)) fail('Page not found.',404);
      const data=await readFile(resolve('public',file));
      res.setHeader('Content-Type',mediaTypes[extname(file)]); res.end(req.method==='HEAD'?undefined:data); return;
    }
    if (req.method==='POST' && req.headers.origin && new URL(req.headers.origin).host!==req.headers.host) fail('Request origin is not allowed.',403);
    if (url.pathname === '/api/account' || url.pathname.startsWith('/api/account/')) {
      return send(res, await accountRequest(req,res,store,url.pathname.slice(5),body));
    }
    const auth=(req.headers.authorization || '').replace(/^Bearer /,'');
    const account = await getAccount(req, store);
    if (url.pathname==='/api/rooms' && req.method==='POST') {
      const b=await body(req);
      const demo = b.demo === true;
      if (!demo && !account) fail('Sign in as the organizer first.', 401);
      const secret=demo ? token() : null; const id=randomBytes(8).toString('hex'); const host=token();
      const date=new Date(b.revealAt); if (!Number.isFinite(+date) || +date<Date.now()-60000) fail('Choose a future reveal date.');
      if (typeof b.currency !== 'string' || !Object.hasOwn(currencies,b.currency)) fail('Choose a supported currency.');
      if (demo && b.currency !== 'USD') fail('Choose a supported currency.');
      const r={id,host,ownerId:demo ? null : account.id,recipient:str(b.recipient,50),occasion:str(b.occasion,60),description:roomDescription(b.description),budget:amount(b.budget,b.currency),currency:b.currency,revealAt:date.toISOString(),invite:token(),recipientToken:token(),members:[{id:host,name:str(b.name,40),secret:secret ? hash(secret) : null}],ideas:[],votes:{},pledges:{},payments:{},methods:[],messages:[],selected:null,revealed:false,demo};
      if (demo) {
        for (const name of ['Lena','Sam','Jo']) r.members.push({id:token(),name,secret:hash(token())});
        r.ideas=[{id:token(),title:'A pottery afternoon',note:'Something to make, a memory to keep. A class for two at the little studio downtown.',price:85,category:'Experience',author:r.members[1].id,url:''},{id:token(),title:'The Sunday coffee kit',note:'A beautiful pour-over set for those wonderfully slow Sunday mornings.',price:65,category:'Something lovely',author:r.members[2].id,url:''},{id:token(),title:'Our family recipe book',note:'All our handwritten recipes, gathered into one very special book.',price:45,category:'Made with love',author:r.members[3].id,url:''}];
        r.votes[r.members[1].id]=r.ideas[0].id; r.votes[r.members[2].id]=r.ideas[0].id;
        r.messages=[{id:token(),author:r.members[1].id,name:'Lena',text:'For all the little things you do that mean so much. We love you!'},{id:token(),author:r.members[2].id,name:'Sam',text:'Here’s to more slow mornings and happy moments together.'}];
        const method = { id:token(),type:'bank',label:'Example bank · demo only',bank:'Example bank',holder:'Family Gift Demo',account:'0000000000' };
        r.methods = [method];
        for (const [index, value, status] of [[1,40,'confirmed'],[2,25,'pending']]) {
          const demoMember = r.members[index];
          r.pledges[demoMember.id] = value;
          r.payments[demoMember.id] = { id:token(),amount:value,methodId:method.id,status,submittedAt:new Date().toISOString(),proof:{sourceBank:'Example bank',senderName:demoMember.name,reference:`DEMO-${index}`} };
        }
      }
      await store.create(r); return send(res,{token:secret,room:view(r,r.members[0])},201);
    }
    const match=url.pathname.match(/^\/api\/rooms\/([a-f0-9]{16})(?:\/(join|claim|details|ideas|vote|pledge|funding|method|disable-method|payment|review-payment|close-vote|message|select|reveal|recipient|delete))?$/);
    if (!match) fail('Not found.',404);
    const [,id,action]=match;
    if(req.method==='GET') {
      const r=await store.get(id); if(!r) fail('Room not found.',404);
      if(action==='recipient') {
        if(hash(auth)!==hash(r.recipientToken)) fail('Invalid recipient link.',403);
        return send(res,{recipient:r.recipient,occasion:r.occasion,demo:r.demo,revealAt:r.revealAt,ready:open(r),gift:open(r)?r.ideas.find(i=>i.id===r.selected):null,messages:open(r)?r.messages:[],members:open(r)?r.members.map(m=>m.name):[]});
      }
      if(action==='join') { if(hash(auth)!==hash(r.invite)) fail('Invalid invitation.',403); return send(res,{recipient:r.recipient,occasion:r.occasion,demo:r.demo}); }
      if(action) fail('Method not allowed.',405);
      return send(res,view(r,member(r,auth,account)));
    }
    if(req.method!=='POST') fail('Method not allowed.',405);
    const b=await body(req);
    const result=await store.update(id,r=>{
      if(action==='join') {
        if(hash(auth)!==hash(r.invite)) fail('Invalid invitation.',403);
        if(account && account.id === r.ownerId) return { token:null, room:view(r,member(r,null,account)) };
        if(r.members.length>=30) fail('This room has reached 30 members.');
        const secret=token(); const m={id:token(),name:str(b.name,40),secret:hash(secret)};r.members.push(m);return {token:secret,room:view(r,m)};
      }
      const m=member(r,auth,account); const isHost=m.id===r.host;
      if(['select','reveal','delete','close-vote','claim','details','funding','method','disable-method','review-payment'].includes(action)&&!isHost) fail('Only the organizer can do that.',403);
      if (action === 'claim') {
        if (!account) fail('Sign in as the organizer first.',401);
        if (r.demo || r.ownerId) fail('This room cannot be linked to another account.',409);
        r.ownerId = account.id;
        m.secret = null;
        return view(r,m);
      }
      if(action==='ideas') {
        if(r.selected || r.votingClosed) fail('The ideas and voting are now closed.',409);
        if(r.ideas.length>=40) fail('This room has reached 40 ideas.');
        let link=''; if(b.url) { try { const u=new URL(b.url); if(!['https:','http:'].includes(u.protocol)) fail('Use a valid product link.'); link=u.href; } catch { fail('Use a valid product link.'); } }
        r.ideas.push({id:token(),title:str(b.title,80),note:str(b.note,500),price:amount(b.price,r.currency),category:['Experience','Something lovely','Made with love'].includes(b.category)?b.category:'Something lovely',url:link,author:m.id});
      } else if(action==='vote') {
        if(r.selected || r.votingClosed) fail('Voting has closed.',409);
        if(!r.ideas.some(i=>i.id===b.ideaId)) fail('Idea not found.',404);
        r.votes[m.id]=b.ideaId;
      } else if(action==='pledge') {
        if(r.fundingClosed) fail('Contributions are closed.',409);
        if(r.payments?.[m.id]?.status==='confirmed') fail('A confirmed contribution cannot be changed.',409);
        r.pledges ||= {}; r.pledges[m.id]=amount(b.amount,r.currency);
      } else if(action==='details') {
        r.occasion = str(b.occasion,60);
        r.description = roomDescription(b.description);
      } else if(action==='funding') {
        if (typeof b.closed !== 'boolean') fail('Invalid request.');
        r.fundingClosed = b.closed;
      } else if(action==='method') {
        r.methods ||= [];
        if(r.methods.filter(method => !method.disabled).length>=5) fail('You can add up to five payment methods.');
        if(r.methods.length>=50) fail('This room has reached its payment method limit.');
        const type=b.type; if(!['bank','paypal','crypto'].includes(type)) fail('Choose a supported payment method.');
        if (isCryptoCurrency(r.currency) && type !== 'crypto') fail('USDT rooms use a USDT wallet.');
        const method={id:token(),type,label:str(b.label,50)};
        if(type==='bank') { method.bank=str(b.bank,60);method.holder=str(b.holder,80);method.account=str(b.account,60); }
        if(type==='paypal') { let u;try{u=new URL(str(b.link,150));}catch{fail('Use a PayPal.Me link.');}if(u.protocol!=='https:' || !['paypal.me','www.paypal.me'].includes(u.hostname)) fail('Use a PayPal.Me link.');method.link=u.href; }
        if(type==='crypto') { method.asset=str(b.asset,20).toUpperCase();method.network=str(b.network,40);method.address=str(b.address,150); }
        if (isCryptoCurrency(r.currency) && method.asset !== r.currency) fail('Use USDT as the wallet asset in this room.');
        r.methods.push(method);
      } else if(action==='disable-method') {
        const method = r.methods?.find(method => method.id === b.methodId);
        if (!method) fail('Choose a payment method.');
        method.disabled = true;
      } else if(action==='payment') {
        if(r.fundingClosed) fail('Contributions are closed.',409);
        r.payments ||= {}; if(r.payments[m.id]?.status==='confirmed') fail('This contribution is already confirmed.',409);
        const method=(r.methods||[]).find(x=>x.id===b.methodId);if(!method) fail('Choose a payment method.');
        if(method.disabled) fail('This payment method is no longer available.',409);
        const value=amount(b.amount,r.currency);if(value<=0) fail('Enter an amount above zero.');
        const proof={};
        if(method.type==='bank') {proof.sourceBank=str(b.sourceBank,60);proof.senderName=str(b.senderName,80);proof.reference=str(b.reference,100);}
        if(method.type==='paypal') {proof.senderName=str(b.senderName,80);proof.transactionId=str(b.transactionId,120);}
        if(method.type==='crypto') Object.assign(proof, cryptoPaymentProof(b.transactionHash));
        r.pledges ||= {};r.pledges[m.id]=value;
        r.payments[m.id]={id:token(),amount:value,methodId:method.id,status:'pending',proof,submittedAt:new Date().toISOString()};
      } else if(action==='review-payment') {
        const p=r.payments?.[b.memberId];if(!p||p.status!=='pending') fail('No pending payment for this member.',409);
        if(b.version!==paymentVersion(p)) fail('The payment report changed. Review the latest details before confirming.',409);
        if(!['confirmed','rejected'].includes(b.decision)) fail('Choose confirm or reject.');
        p.status=b.decision;p.reviewedAt=new Date().toISOString();
      } else if(action==='message') {
        if(open(r)) fail('The card has already been opened.',409);
        const text=str(b.text,600); const old=r.messages.find(x=>x.author===m.id);
        if(old) old.text=text; else r.messages.push({id:token(),author:m.id,name:m.name,text});
      } else if(action==='close-vote') {
        if(!r.ideas.length) fail('Add a gift idea first.'); r.votingClosed=true;
      } else if(action==='select') {
        if(r.selected) fail('The gift is already locked.',409);
        if(!r.ideas.some(i=>i.id===b.ideaId)) fail('Choose a gift first.'); r.selected=b.ideaId;
      } else if(action==='reveal') {
        if(!r.selected) fail('Choose the final gift first.');r.revealed=true;
      } else if(action==='delete') {
        r.members=[];r.pledges={};r.payments={};r.methods=[];r.ideas=[];r.messages=[];r.votes={};r.ownerId=null;r.invite=token();r.recipientToken=token();r.recipient='Deleted room';delete r.description;return {deleted:true};
      } else fail('Not found.',404);
      return view(r,m);
    });send(res,result);
  } catch(e) { if(!e.status) console.error('Request failed:',e.message); send(res,{error:e.status?e.message:'Something went wrong. Please try again.'},e.status || 500); }
}
