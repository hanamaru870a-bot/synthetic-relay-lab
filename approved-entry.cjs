'use strict';
const {runApproved}=require('./transport.cjs');
const {execFileSync}=require('node:child_process');
const BRANCH='refs/heads/synthetic-read-approved';
const WORKFLOW='.github/workflows/approved-read.yml';
function validate(env,head,dirty){
 const stop=()=>{throw Error('APPROVAL_UNCONFIRMED_NO_SEND');};
 const commit=env.MAMORU_APPROVED_COMMIT;
 const repo=env.MAMORU_APPROVED_REPO;
 if(env.MAMORU_LIVE_ENABLED!=='YES_ONCE'||typeof repo!=='string'||! /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)||
   typeof commit!=='string'||! /^[a-f0-9]{40}$/.test(commit)||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REF!==BRANCH||
   env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_SHA!==commit||
   env.GITHUB_WORKFLOW_SHA!==commit||env.GITHUB_WORKFLOW_REF!==`${repo}/${WORKFLOW}@${BRANCH}`||head!==commit||dirty!=='')return stop();
 if(typeof env.MAMORU_RELAY_KEY!=='string'||! /^[a-f0-9]{64}$/.test(env.MAMORU_RELAY_KEY)||
   typeof env.MAMORU_RELAY_URL!=='string'||! /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(env.MAMORU_RELAY_URL)||
   typeof env.MAMORU_FIXTURE_SHA!=='string'||! /^[a-f0-9]{64}$/.test(env.MAMORU_FIXTURE_SHA)||
   typeof env.MAMORU_GITHUB_TOKEN!=='string'||!env.MAMORU_GITHUB_TOKEN||/\s/.test(env.MAMORU_GITHUB_TOKEN))return stop();
 return {enabled:true,url:env.MAMORU_RELAY_URL,sha:env.MAMORU_FIXTURE_SHA,repo};
}
async function execute({env,head,dirty,fetcher}){
 const configuration=validate(env,head,dirty);
 // Sole approved network entry. The injected transport is used only by offline tests.
 const p=await runApproved({configuration,key:env.MAMORU_RELAY_KEY,githubToken:env.MAMORU_GITHUB_TOKEN,env,...(fetcher?{fetcher}:{})});
 return {state:p.state,fileCount:p.fileCount,requests:p.requests};
}
if(require.main===module){
 (async()=>{
  try{
   // Do not pass secrets to git subprocesses.
   const options={encoding:'utf8',env:{PATH:process.env.PATH,HOME:process.env.HOME,GIT_CONFIG_NOSYSTEM:'1'},stdio:['ignore','pipe','pipe'],timeout:5000};
   const head=execFileSync('git',['rev-parse','HEAD'],options).trim();
   const dirty=execFileSync('git',['status','--porcelain','--untracked-files=all'],options);
   const p=await execute({env:process.env,head,dirty});
   console.log(JSON.stringify(p));
  }catch(_){console.error('ISOLATED_READ_UNCONFIRMED_NO_RETRY');process.exitCode=1;}
 })();
}
module.exports={validate,execute};
