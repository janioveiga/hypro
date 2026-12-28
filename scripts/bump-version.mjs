// Run once per user-visible change, keeping Android and the in-app history in sync.
import {readFileSync, writeFileSync} from 'node:fs';
const description=process.argv.slice(2).join(' ').trim();
if (!description) throw new Error('Informe o que mudou.');
const path='android/app/build.gradle';
const gradle=readFileSync(path,'utf8');
const [,major,minor]=gradle.match(/versionName "(\d+)\.(\d+)"/);
const code=Number(gradle.match(/versionCode (\d+)/)[1]);
const version=major+'.'+(Number(minor)+1);
const log=JSON.parse(readFileSync('src/releases.json','utf8'));
if(log[0].version!==major+'.'+minor || log[0].code!==code)throw Error('Versões divergentes.');
log.unshift({version,code:code+1,description});
writeFileSync('src/releases.json',JSON.stringify(log,null,2)+'\n');
writeFileSync(path,gradle.replace(/versionName "[^"]+"/,'versionName "'+version+'"').replace(/versionCode \d+/,'versionCode '+(code+1)));
console.log(version);
