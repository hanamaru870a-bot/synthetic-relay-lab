// DEV-011: UNDEPLOYED, DISABLED synthetic-only read relay candidate.
// Never configure with a production or existing read helper ID.
const RELAY_ENABLED = false;
const HELPER_ID = 'UNSET';
const FIXTURE_ID = 'UNSET';
const EXPECTED_SHA = 'UNSET';
const REQUEST_ID = 'dev011-synthetic-read-v1';
const DOMAIN = 'mamoru-dev011-read-v2';
const RESPONSE_DOMAIN = 'mamoru-dev011-read-response-v2';
const KEY_PROPERTY = 'DEV011_READ_RELAY_KEY';
const USED_PROPERTY = 'DEV011_READ_RELAY_USED_V1';
const BASELINE_CODE = "function mamoruSyntheticMarker() {\n  return 'MAMORU_DEV011_BASELINE_V1';\n}";
const SAFE_MANIFEST = {timeZone:'Asia/Tokyo',runtimeVersion:'V8',exceptionLogging:'STACKDRIVER'};
const sha = s => Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s,Utilities.Charset.UTF_8).map(n=>(n & 255).toString(16).padStart(2,'0')).join('');
const fail = code => { throw new Error(code); };
const requireThat = (ok,code) => { if (!ok) fail(code); };
const validInt = n => Number.isSafeInteger(n) && n > 0;
const compare = (a,b) => a < b ? -1 : a > b ? 1 : 0;
const canonical = x => Array.isArray(x) ? '['+x.map(canonical).join(',')+']' : x!==null && typeof x==='object' ? '{'+Object.keys(x).sort(compare).map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}' : JSON.stringify(x);
const digest = x => sha(canonical(x));

function summarizeContent(body, id) {
  requireThat(body?.scriptId===id && Array.isArray(body.files) && body.files.length>0 && body.files.length<=500,'CONTENT_INVALID');
  const seen=new Set();
  let manifest=0;
  const files=body.files.map(f=>{
    requireThat(typeof f?.name==='string' && f.name.length>0 && f.name.length<=200 && ['SERVER_JS','HTML','JSON'].includes(f.type) && typeof f.source==='string','FILE_INVALID');
    requireThat(!seen.has(f.name+'\0'+f.type),'FILE_DUPLICATE');
    seen.add(f.name+'\0'+f.type);
    if(f.name==='appsscript' && f.type==='JSON') {
      manifest++;
      try { const m=JSON.parse(f.source); requireThat(m && typeof m==='object' && !Array.isArray(m),'MANIFEST_INVALID'); } catch { fail('MANIFEST_INVALID'); }
    }
    return {name:f.name,type:f.type,sourceSha256:sha(f.source)};
  }).sort((a,b)=>compare(a.name+'\0'+a.type,b.name+'\0'+b.type));
  requireThat(manifest===1,'MANIFEST_MISSING');
  return {fileCount:files.length,sha256:digest(files)};
}

function exactKeys(x, keys) {
  const actual=x!==null && typeof x==='object' && !Array.isArray(x)?Object.keys(x).sort():[];
  const expected=keys.split(',');
  return actual.length===expected.length&&actual.every((k,i)=>k===expected[i]);
}
function constantEqual(a,b) {
  if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;
  let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0;
}
function validConfig(id) {
  return RELAY_ENABLED===true && HELPER_ID!=='UNSET' && FIXTURE_ID!=='UNSET' && HELPER_ID!==FIXTURE_ID && id===HELPER_ID && /^[a-f0-9]{64}$/.test(EXPECTED_SHA);
}
function verifyEvent(e,key,now) {
  if(!exactKeys(e,'id,mac,nonce,sha256,ts')||typeof e.nonce!=='string'||!/^[a-f0-9]{64}$/.test(e.nonce)||e.id!==REQUEST_ID||e.sha256!==EXPECTED_SHA||!Number.isSafeInteger(e.ts)||!Number.isSafeInteger(now)||Math.abs(now-e.ts)>120||typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key)||typeof e.mac!=='string'||!/^[a-f0-9]{64}$/.test(e.mac))return false;
  const msg=[DOMAIN,e.id,e.sha256,e.ts,e.nonce].join('\n');
  const mac=Utilities.computeHmacSha256Signature(msg,key,Utilities.Charset.UTF_8).map(n=>(n&255).toString(16).padStart(2,'0')).join('');
  return constantEqual(mac,e.mac);
}
function allowedObject(x,allowed) {
  return x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>allowed.includes(k));
}
function validList(x,field) {
  return allowedObject(x,[field,'nextPageToken'])&&
    (x[field]===undefined||Array.isArray(x[field]))&&
    (x.nextPageToken===undefined||typeof x.nextPageToken==='string'&&x.nextPageToken==='');
}
function validUtcTimestamp(s) {
  if(typeof s!=='string')return false;
  const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?Z$/.exec(s);
  if(!m)return false;
  const [y,mo,d,h,mi,se]=m.slice(1).map(Number);
  const leap=y%4===0&&(y%100!==0||y%400===0);
  const days=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
  return y>=1&&mo>=1&&mo<=12&&d>=1&&d<=days[mo-1]&&h<=23&&mi<=59&&se<=59;
}
function validHeadDeployment(x) {
  if(!allowedObject(x,['deploymentId','deploymentConfig','updateTime','entryPoints'])||
     typeof x.deploymentId!=='string'||!/^[A-Za-z0-9_-]{1,200}$/.test(x.deploymentId)||
     !(x.entryPoints===undefined||Array.isArray(x.entryPoints)&&x.entryPoints.length===0)||
     !(x.updateTime===undefined||validUtcTimestamp(x.updateTime)))return false;
  const c=x.deploymentConfig;
  return allowedObject(c,['scriptId','versionNumber','manifestFileName','description'])&&c.scriptId===FIXTURE_ID&&
    (c.versionNumber===undefined||c.versionNumber===0)&&
    (c.manifestFileName===undefined||typeof c.manifestFileName==='string'&&c.manifestFileName.length>0)&&
    (c.description===undefined||typeof c.description==='string');
}
function readSynthetic({helperId,token,fetchImpl,checkActive}) {
  requireThat(validConfig(helperId),'DISABLED');
  requireThat(typeof checkActive==='function','ACTIVE_CHECK_REQUIRED');
  requireThat(typeof token==='string'&&token.length>0&&!/\s/.test(token),'AUTH_REQUIRED');
  const base='https://script.googleapis.com/v1/projects/'+encodeURIComponent(FIXTURE_ID)+'/';
  let calls=0;
  function req(endpoint) {
    checkActive();
    requireThat(['content','deployments','versions'].includes(endpoint),'ENDPOINT_REJECTED');
    requireThat(++calls<=6,'REQUEST_LIMIT');
    const method='get';
    const opts={method,headers:{Authorization:'Bearer '+token,Accept:'application/json'},followRedirects:false,muteHttpExceptions:true,validateHttpsCertificates:true,escaping:false};
    let res;
    try {res=fetchImpl(base+endpoint,opts);} catch(e) {fail('TRANSPORT_FAILED');}
    requireThat(res&&res.getResponseCode()===200,'HTTP_REJECTED');
    let raw;
    try{raw=res.getContentText('UTF-8');}catch(e){fail('BODY_UNREADABLE');}
    requireThat(typeof raw==='string' && Utilities.newBlob(raw).getBytes().length<=8000000,'BODY_TOO_LARGE');
    try {const b=JSON.parse(raw);requireThat(b&&typeof b==='object'&&!Array.isArray(b),'JSON_INVALID');return b;}catch(e){fail('JSON_INVALID');}
  }
  function emptyInventory(){
    const d=req('deployments'),v=req('versions');
    // Fail closed on pagination or any immutable version / published deployment.
    requireThat(validList(d,'deployments')&&validList(v,'versions'),'INVENTORY_INVALID');
    const ds=d.deployments===undefined?[]:d.deployments,vs=v.versions===undefined?[]:v.versions;
    requireThat(Array.isArray(ds)&&Array.isArray(vs)&&vs.length===0&&ds.length<=1,'INVENTORY_NOT_EMPTY');
    requireThat(ds.every(validHeadDeployment),'DEPLOYMENT_NOT_EMPTY');
    return digest({deployments:ds,versions:vs});
  }
  function get(){const b=req('content'); const info=summarizeContent(b,FIXTURE_ID); return {files:b.files.map(f=>({name:f.name,type:f.type,source:f.source})),hash:info.sha256};}
  const inv=emptyInventory();
  const before=get();
  requireThat(before.files.length===2,'FIXTURE_NOT_EXACT');
  const code=before.files.find(f=>f.name==='Code'&&f.type==='SERVER_JS');
  const manifest=before.files.find(f=>f.name==='appsscript'&&f.type==='JSON');
  requireThat(code&&manifest&&(code.source===BASELINE_CODE||code.source===BASELINE_CODE+'\n'),'FIXTURE_NOT_EXACT');
  requireThat(canonical(JSON.parse(manifest.source))===canonical(SAFE_MANIFEST),'MANIFEST_NOT_EXACT');
  requireThat(before.hash===EXPECTED_SHA,'BASELINE_MISMATCH');
  requireThat(emptyInventory()===inv&&get().hash===before.hash,'CONCURRENT_CHANGE');
  return {sha256:before.hash,fileCount:2,requests:calls};
}
function relayResult(obj) {return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);}
function doPost(e) {
  let lock,locked=false;
  try {
    if(!validConfig(ScriptApp.getScriptId()))return relayResult({ok:false,state:'DISABLED'});
    const raw=e&&e.postData&&e.postData.contents;
    if(typeof raw!=='string'||raw.length>1024)return relayResult({ok:false,state:'AUTH_REJECTED'});
    let event;try{event=JSON.parse(raw);}catch(_){return relayResult({ok:false,state:'AUTH_REJECTED'});}
    const props=PropertiesService.getScriptProperties();
    const key=props.getProperty(KEY_PROPERTY);
    if(!verifyEvent(event,key,Math.floor(Date.now()/1000)))return relayResult({ok:false,state:'AUTH_REJECTED'});
    lock=LockService.getScriptLock();locked=lock.tryLock(1000);
    if(!locked)return relayResult({ok:false,state:'BUSY'});
    // One-shot receipt persisted BEFORE token retrieval or API call. No retry on unknown result.
    const lockedKey=props.getProperty(KEY_PROPERTY);
    if(!constantEqual(lockedKey,key)||!verifyEvent(event,lockedKey,Math.floor(Date.now()/1000)))return relayResult({ok:false,state:'AUTH_REJECTED'});
    const checkActive=()=>requireThat(constantEqual(props.getProperty(KEY_PROPERTY),lockedKey)&&verifyEvent(event,lockedKey,Math.floor(Date.now()/1000)),'AUTH_EXPIRED_OR_REVOKED');
    if(props.getProperty(USED_PROPERTY)!==null)return relayResult({ok:false,state:'ALREADY_USED'});
    props.setProperty(USED_PROPERTY,REQUEST_ID);
    if(props.getProperty(USED_PROPERTY)!==REQUEST_ID)throw Error('RECEIPT_UNCONFIRMED');
    checkActive();
    const proof=readSynthetic({helperId:ScriptApp.getScriptId(),token:ScriptApp.getOAuthToken(),fetchImpl:(url,opts)=>UrlFetchApp.fetch(url,opts),checkActive});
    checkActive();
    const finished=Math.floor(Date.now()/1000);
    if(finished<event.ts-120||finished-event.ts>120)return relayResult({ok:false,state:'READ_UNCONFIRMED'});
    const result={ok:true,state:'SYNTHETIC_READ_VERIFIED',id:REQUEST_ID,...proof,nonce:event.nonce,ts:event.ts};
    const message=[RESPONSE_DOMAIN,result.id,result.sha256,result.ts,result.nonce,result.state,result.fileCount,result.requests,event.mac].join('\n');
    const mac=Utilities.computeHmacSha256Signature(message,key,Utilities.Charset.UTF_8).map(n=>(n&255).toString(16).padStart(2,'0')).join('');
    return relayResult({...result,mac});
  }catch(_){return relayResult({ok:false,state:'READ_UNCONFIRMED'});}
  finally{if(locked)lock.releaseLock();}
}
