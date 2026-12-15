'use strict';
// Undeployed candidate. No CLI, secrets, live URL, or workflow. Default remains disabled.
const {sendMock,ID}=require('./relay-mock.cjs');
const {claimOnce}=require('./one-shot.cjs');
const LIVE_ENABLED=false, APPROVED_URL='UNSET', APPROVED_SHA='UNSET';
const APPROVED_REPO='UNSET';
// The owner-approved commit must be provided by protected configuration AFTER the commit exists.
// It must not be a workflow_dispatch input or a self-referential constant.
const DEADLINE_MS=30000, MAX_BYTES=4096;
const validEndpoint=u=>typeof u==='string'&&/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(u);
const stop=()=>{throw Error('TRANSPORT_UNCONFIRMED');};
// Single overall deadline; races also bound a noncooperative injected transport.
async function boundedTransport(raw,{url,fetcher,deadlineMs=DEADLINE_MS}){
 if(!validEndpoint(url)||typeof fetcher!=='function'||typeof raw!=='string'||Buffer.byteLength(raw)>1024||!Number.isInteger(deadlineMs)||deadlineMs<=0||deadlineMs>DEADLINE_MS) return stop();
 const ac=new AbortController();let timer,reader;
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{ac.abort();reject(Error('TRANSPORT_UNCONFIRMED'));},deadlineMs);});
 const wait=p=>Promise.race([deadline,p]);
 const cancel=()=>{try{const p=reader?.cancel();if(p)Promise.resolve(p).catch(()=>{});}catch(_){}};
 try{
  const first=await wait(fetcher(url,{method:'POST',headers:{'Content-Type':'application/json'},body:raw,redirect:'manual',credentials:'omit',signal:ac.signal}));
  if(!first||![302,303].includes(first.status))return stop();
  const location=first.headers.get('location');
  if(typeof location!=='string'||location.length>4096)return stop();
  const u=new URL(location);
  if(u.origin!=='https://script.googleusercontent.com'||u.username||u.password||u.hash||u.pathname!=='/macros/echo')return stop();
  // No body or authentication headers on redirected request. No further redirects.
  try{const p=first.body?.cancel();if(p)Promise.resolve(p).catch(()=>{});}catch(_){}
  const next=await wait(fetcher(u.href,{method:'GET',redirect:'manual',credentials:'omit',signal:ac.signal}));
  if(!next||next.status!==200||!next.body||typeof next.body.getReader!=='function')return stop();
  const len=next.headers.get('content-length');
  if(len!==null&&(!/^\d+$/.test(len)||Number(len)>MAX_BYTES))return stop();
  reader=next.body.getReader();const chunks=[];let total=0;
  for(;;){const part=await wait(reader.read());if(part.done)break;
   if(!(part.value instanceof Uint8Array)||!part.value.length)return stop();
   total+=part.value.byteLength;if(total>MAX_BYTES)return stop();chunks.push(Buffer.from(part.value));
  }
  return new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,total));
 }catch(_){return stop();}finally{clearTimeout(timer);ac.abort();cancel();}
}
async function runApproved({key,fetcher=fetch,githubToken,env=process.env,configuration}={}){
 // Runtime configuration is supplied only by the protected, pinned workflow entry.
 // The checked-in defaults remain disabled, and the prior tests retain their entry.
 const cfg=configuration??{enabled:LIVE_ENABLED,url:APPROVED_URL,sha:APPROVED_SHA,repo:APPROVED_REPO};
 if(cfg.enabled!==true||!validEndpoint(cfg.url)||typeof cfg.sha!=='string'||! /^[a-f0-9]{64}$/.test(cfg.sha))throw Error('LIVE_DISABLED');
 if(typeof key!=='string'||! /^[a-f0-9]{64}$/.test(key))throw Error('INVALID_REQUEST');
 // A fixed, durable reference must be newly created before any GAS request.
 // No update, delete, or retry; runner restarts cannot reset the reference.
 await claimOnce({repo:cfg.repo,commit:env?.MAMORU_APPROVED_COMMIT,githubToken,env,fetcher});
 const proof=await sendMock({id:ID,sha256:cfg.sha},key,Math.floor(Date.now()/1000),raw=>boundedTransport(raw,{url:cfg.url,fetcher}));
 // Never expose MAC, nonce, credentials or raw body to output/logging.
 return {state:proof.state,sha256:proof.sha256,fileCount:proof.fileCount,requests:proof.requests};
}
module.exports={boundedTransport,runApproved};
