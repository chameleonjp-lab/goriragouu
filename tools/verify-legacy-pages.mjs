import {pathToFileURL} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';

export function branchBuildState(builds, targetSha) {
 const exact=builds.find(build=>build.commit===targetSha);
 if(!exact)return 'waiting';
 if(exact.status==='built')return 'ready';
 if(exact.status==='queued'||exact.status==='building')return 'waiting';
 return 'failed';
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const {GITHUB_REPOSITORY:repo,GITHUB_TOKEN:token,TARGET_SHA:sha}=process.env;
 if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo??'')||!/^[a-f0-9]{40}$/.test(sha??'')||!token){
  throw Error('Missing exact Pages revision, repository, or token');
 }
 for(let poll=0;poll<24;poll++){
  const response=await fetch('https://api.github.com/repos/'+repo+'/pages/builds?per_page=15',{
   headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','User-Agent':'pages-source-verification'},
   signal:AbortSignal.timeout(10000),
  });
  if(!response.ok)throw Error('Could not read GitHub Pages build status (HTTP '+response.status+')');
  const builds=await response.json();
  if(!Array.isArray(builds))throw Error('Unexpected Pages build status response');
  const state=branchBuildState(builds,sha);
  if(state==='ready'){console.log('Branch-based Pages verified exact SHA '+sha);break;}
  if(state==='failed'||poll===23)throw Error('Branch-based Pages did not build exact SHA '+sha+' ('+state+')');
  await sleep(10000);
 }
}
