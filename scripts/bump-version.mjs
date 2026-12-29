// Run once per user-visible change, keeping Android and the in-app history in sync.
import {readFileSync, writeFileSync} from 'node:fs';
const args = process.argv.slice(2);
const target = args[0]?.startsWith('--version=') ? args.shift().slice(10) : undefined;
const description=args.join(' ').trim();
if (!description) throw new Error('Informe o que mudou.');
const path='android/app/build.gradle';
const gradle=readFileSync(path,'utf8');
const [,major,minor]=gradle.match(/versionName "(\d+)\.(\d+)"/);
const code=Number(gradle.match(/versionCode (\d+)/)[1]);
// Each major release follows x.99. A deliberate jump reserves skipped Android codes.
const current = Number(major) * 100 + Number(minor);
if (target !== undefined && !/^[1-9]\d*\.(0|[1-9]\d?)$/.test(target)) throw Error('Versão inválida.');
const next = target ? Number(target.split('.')[0]) * 100 + Number(target.split('.')[1]) : current + 1;
if (next <= current) throw Error('A versão deve avançar.');
const version = Math.floor(next / 100) + '.' + (next % 100);
const nextCode = code + next - current;
const log=JSON.parse(readFileSync('src/releases.json','utf8'));
if(log[0].version!==major+'.'+minor || log[0].code!==code)throw Error('Versões divergentes.');
log.unshift({version,code:nextCode,description});
writeFileSync('src/releases.json',JSON.stringify(log,null,2)+'\n');
writeFileSync(path,gradle.replace(/versionName "[^"]+"/,'versionName "'+version+'"').replace(/versionCode \d+/,'versionCode '+nextCode));
console.log(version);
