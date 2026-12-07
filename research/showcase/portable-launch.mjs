import {spawn} from 'node:child_process';
import {serve} from '../serve.mjs';

const port=42176;
const url='http://127.0.0.1:'+port+'/fire-training/menu.html';
const version='<meta name="game-release" content="magic-sandbox-0.1">';
try{
  await serve(port,'fire-training/menu.html');
  console.log('魔法沙盒 0.1　'+url);
  console.log('关闭此窗口会停止游戏服务。');
}catch(error){
  if(error.code!=='EADDRINUSE')throw error;
  const matching=await fetch(url,{signal:AbortSignal.timeout(1500)})
    .then(async res=>res.ok&&(await res.text()).includes(version)).catch(()=>false);
  if(!matching){
    console.error('本地端口 42176 已被其他服务占用。请关闭占用程序后重试。');
    process.exit(1);
  }
  console.log('魔法沙盒 0.1 已在运行　'+url);
}
if(!process.argv.includes('--no-browser')){
  const browser=spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{detached:true,stdio:'ignore',windowsHide:true});
  browser.on('error',()=>console.log('请在 Chrome 或 Edge 中手动打开 '+url));
  browser.unref();
}
