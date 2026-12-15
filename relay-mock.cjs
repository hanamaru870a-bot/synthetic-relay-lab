'use strict';
// Mock-only sender: transport MUST be injected. No network entry point, no real credentials.
const {createHmac,randomBytes,timingSafeEqual}=require('node:crypto');
const DOMAIN='mamoru-dev011-read-v2', RESPONSE_DOMAIN='mamoru-dev011-read-response-v2', ID='dev011-synthetic-read-v1';
const keys=(x,k)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===k;
function sign(request,key,now,nonce=randomBytes(32).toString('hex')){
  if(!keys(request,'id,sha256')||request.id!==ID||typeof request.sha256!=='string'||!/^[a-f0-9]{64}$/.test(request.sha256)||typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key)||!Number.isSafeInteger(now)||typeof nonce!=='string'||!/^[a-f0-9]{64}$/.test(nonce))throw Error('INVALID_REQUEST');
  return {...request,ts:now,nonce,mac:createHmac('sha256',key).update([DOMAIN,request.id,request.sha256,now,nonce].join('\n')).digest('hex')};
}
async function sendMock(request,key,now,transport){
  if(typeof transport!=='function')throw Error('MOCK_TRANSPORT_REQUIRED');
  const event=sign(request,key,now);let result;
  try {result=JSON.parse(await transport(JSON.stringify(event)));}catch(_){throw Error('RESULT_UNKNOWN_NO_RETRY');}
  if(!keys(result,'fileCount,id,mac,nonce,ok,requests,sha256,state,ts')||result.ok!==true||result.state!=='SYNTHETIC_READ_VERIFIED'||result.id!==request.id||result.sha256!==request.sha256||result.fileCount!==2||result.requests!==6||result.ts!==event.ts||result.nonce!==event.nonce||typeof result.mac!=='string'||!/^[a-f0-9]{64}$/.test(result.mac))throw Error('READ_UNCONFIRMED');
  const expected=createHmac('sha256',key).update([RESPONSE_DOMAIN,result.id,result.sha256,result.ts,result.nonce,result.state,result.fileCount,result.requests,event.mac].join('\n')).digest();
  if(!timingSafeEqual(expected,Buffer.from(result.mac,'hex')))throw Error('READ_UNCONFIRMED');
  return result;
}
module.exports={sign,sendMock,ID};
