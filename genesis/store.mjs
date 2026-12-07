import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {dirname} from 'node:path';
export class Store {
 constructor(path){this.path=path;this.state={ratings:{},matches:[],memory:{},drafts:[],usage:{},events:{}};this.chain=Promise.resolve();}
 async load(){try{this.state=JSON.parse(await readFile(this.path,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}return this;}
 async mutate(fn){
  const job=this.chain.then(async()=>{const next=structuredClone(this.state);const out=await fn(next);await mkdir(dirname(this.path),{recursive:true});await writeFile(this.path+'.tmp',JSON.stringify(next),{mode:0o600});await rename(this.path+'.tmp',this.path);this.state=next;return out;});
  this.chain=job.catch(()=>{});return job;
 }
}
