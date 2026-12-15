'use strict';
// Candidate only: fixed one-use tag in a dedicated isolation repository.
// No real configuration or credentials. Never delete, update, or reuse the receipt.
const REF='refs/tags/dev011-synthetic-read-v1-consumed';
const stop=()=>{throw Error('CLAIM_UNCONFIRMED_NO_SEND');};
async function claimOnce({repo,commit,githubToken,env,fetcher}){
 if(typeof repo!=='string'||! /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)||typeof commit!=='string'||! /^[a-f0-9]{40}$/.test(commit)||
    env?.GITHUB_REPOSITORY!==repo||env?.GITHUB_SHA!==commit||env?.GITHUB_RUN_ATTEMPT!=='1'||env?.GITHUB_EVENT_NAME!=='workflow_dispatch'||
    typeof githubToken!=='string'||!githubToken||/\s/.test(githubToken)||typeof fetcher!=='function')return stop();
 const ac=new AbortController();let timer,reader;
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{ac.abort();reject(Error('CLAIM_UNCONFIRMED_NO_SEND'));},10000);});
 const wait=p=>Promise.race([deadline,p]);
 try{
   const response=await wait(fetcher('https://api.github.com/repos/'+repo+'/git/refs',{method:'POST',headers:{Authorization:'Bearer '+githubToken,Accept:'application/vnd.github+json','Content-Type':'application/json','X-GitHub-Api-Version':'2022-11-28'},body:JSON.stringify({ref:REF,sha:commit}),redirect:'manual',credentials:'omit',signal:ac.signal}));
   if(response?.status!==201||!response.body?.getReader)return stop();
   reader=response.body.getReader();let total=0;const chunks=[];
   for(;;){const p=await wait(reader.read());if(p.done)break;if(!(p.value instanceof Uint8Array)||!p.value.length)return stop();total+=p.value.length;if(total>8192)return stop();chunks.push(Buffer.from(p.value));}
   const b=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,total)));
   if(b?.ref!==REF||b.object?.type!=='commit'||b.object.sha!==commit)return stop();
   return true;
 }catch(_){return stop();}finally{clearTimeout(timer);ac.abort();try{Promise.resolve(reader?.cancel()).catch(()=>{});}catch(_){}}
}
module.exports={claimOnce,REF};
