import {parentPort,workerData} from 'node:worker_threads';
import {simulateMatch} from './matches.mjs';
try{parentPort.postMessage({ok:true,match:simulateMatch(workerData.a,workerData.b)});}catch{parentPort.postMessage({ok:false});}
