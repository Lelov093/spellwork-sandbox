import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const research=path.dirname(fileURLToPath(import.meta.url));
const destination=path.resolve(process.argv[2]??path.join(research,'../release'));
const folder='MagicSandbox-0.1';
const stage=path.join(destination,folder);
const zip=path.join(destination,'MagicSandbox-Windows-x64-0.1.zip');
if(process.platform!=='win32'||process.arch!=='x64'||process.version!=='v24.11.1'){
  throw new Error('请使用 Windows x64 Node.js 24.11.1 制作本版试玩包。');
}
if(fs.existsSync(stage)||fs.existsSync(zip))throw new Error('该位置已有试玩包，请选择新的输出目录。');

const screenshots=['main-menu','recipe','ice-route','cut-line','timber-support','glacier'];
const media=screenshots.map(name=>name+'.png');
const optionalFilm=['gameplay.mp4','gameplay.vtt'];
if(optionalFilm.every(file=>fs.existsSync(path.join(research,'showcase/media',file))))media.push(...optionalFilm);
const guideShots=['freeze-blank','fireball-draft','cool-along','cool-arrival','object-targets','plate-rule','rope','lash','fire-training'];
const guideFiles=['guide.html','guide.css',...guideShots.map(name=>'media/guide/'+name+'.png')];
const courseShots=['freeze','fireball','compose','flip','timber','beacon','lift','arch','graduation'].map(id=>'menu-assets/shot-'+id+'.png');
const gameAssets=['menu-assets/title.png','menu-assets/study.png','menu-assets/training.png',...courseShots];
for(const file of [...media.map(name=>'showcase/media/'+name),...guideFiles.map(name=>'showcase/'+name),
  ...gameAssets.map(name=>'fire-training/'+name),'showcase/Node-v24.11.1-LICENSE.txt']){
  if(!fs.existsSync(path.join(research,file)))throw new Error('展示资源缺失 '+file);
}

function copy(source,to){
  const output=path.join(stage,to);
  fs.mkdirSync(path.dirname(output),{recursive:true});
  fs.copyFileSync(path.join(research,source),output);
}
function game(file){copy(file,'game/'+file);}
fs.mkdirSync(stage,{recursive:true});
for(const name of ['serve.mjs','lab.mjs','heat-transfer.mjs','mesh-cut.mjs'])game(name);
for(const name of fs.readdirSync(path.join(research,'fire-training'))){
  if(/\.(html|mjs|css|png)$/.test(name)&&!name.startsWith('verify'))game('fire-training/'+name);
}
for(const file of gameAssets)game('fire-training/'+file);
for(const name of ['flame_01.png','flame_04.png','smoke_05.png','spark_05.png'])game('fire-training/particles/'+name);
for(const name of ['style.css','fire.mjs','ice.mjs','save.mjs','scenery.mjs'])game('frostcourt/'+name);
for(const name of fs.readdirSync(path.join(research,'frostcourt/assets'))){
  if(name.endsWith('.png'))game('frostcourt/assets/'+name);
}
for(const name of [
  'three/build/three.module.js','three/build/three.core.js',
  'three/examples/jsm/geometries/RoundedBoxGeometry.js',
  'three/examples/jsm/objects/MarchingCubes.js',
  'three/examples/jsm/utils/BufferGeometryUtils.js',
  '@dimforge/rapier3d-compat/rapier.mjs'
])game('node_modules/'+name);
for(const name of ['index.html','showcase.css','credits.txt','portable-launch.mjs',...guideFiles,...media.map(file=>'media/'+file)]){
  game('showcase/'+name);
}
fs.writeFileSync(path.join(stage,'玩家指南.html'),`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta http-equiv="refresh" content="0;url=./game/showcase/guide.html">
  <title>《魔法沙盒》玩家指南</title>
</head>
<body><a href="./game/showcase/guide.html">打开《魔法沙盒》玩家指南</a></body>
</html>
`);
copy('showcase/PLAY.txt','请先阅读.txt');
copy('showcase/launch.cmd','启动魔法沙盒.cmd');
copy('showcase/credits.txt','licenses/署名与许可.txt');
copy('../LICENSE','licenses/Spellwork-Sandbox-Apache-2.0.txt');
copy('../NOTICE','licenses/NOTICE.txt');
copy('showcase/Node-v24.11.1-LICENSE.txt','licenses/Node-v24.11.1-LICENSE.txt');
copy('node_modules/three/LICENSE','licenses/Three-MIT.txt');
copy('licenses/Rapier-Apache-2.0.txt','licenses/Rapier-Apache-2.0.txt');
copy('fire-training/particles/LICENSE.txt','licenses/Kenney-CC0.txt');
copy('licenses/Earcut-ISC.txt','licenses/Earcut-ISC.txt');
fs.mkdirSync(path.join(stage,'runtime'));
fs.copyFileSync(process.execPath,path.join(stage,'runtime/node.exe'));

const packed=spawnSync('tar.exe',['-a','-cf',zip,'-C',destination,folder],{stdio:'inherit',windowsHide:true});
if(packed.error)throw packed.error;
if(packed.status!==0)throw new Error('创建 ZIP 失败。');
console.log(zip);
