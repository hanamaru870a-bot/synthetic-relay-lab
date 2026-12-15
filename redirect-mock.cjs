'use strict';
// ONLY an injected simulated HTTP client. No default fetch, credentials or live URL.
// Google ContentService uses a one-time HTTPS URL on script.googleusercontent.com.
const MOCK_ENDPOINT='https://script.google.com/macros/s/mock-only/exec';
async function redirectMock(raw,fetcher){
 if(typeof fetcher!=='function'||typeof raw!=='string'||Buffer.byteLength(raw)>1024)throw Error('INVALID_MOCK');
 const stop=()=>{throw Error('TRANSPORT_UNCONFIRMED');};
 // No retry. No request-body forwarding after the single allowed redirect.
 try{
  const first=await fetcher(MOCK_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:raw,redirect:'manual'});
  if(!first||![302,303].includes(first.status))return stop();
  const location=first.headers.get('location');
  if(typeof location!=='string'||location.length>4096)return stop();
  const u=new URL(location);
  if(u.origin!=='https://script.googleusercontent.com'||u.username||u.password||u.hash||u.pathname!=='/macros/echo')return stop();
  const next=await fetcher(u.href,{method:'GET',redirect:'manual'});
  if(!next||next.status!==200)return stop();
  const value=await next.text();
  if(typeof value!=='string'||Buffer.byteLength(value)>4096)return stop();
  return value;
 }catch(_){return stop();}
}
module.exports={redirectMock,MOCK_ENDPOINT};
