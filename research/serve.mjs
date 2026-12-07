import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';

const root=path.dirname(fileURLToPath(import.meta.url));
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.json':'application/json','.png':'image/png',
  '.txt':'text/plain; charset=utf-8','.mp4':'video/mp4','.vtt':'text/vtt; charset=utf-8'};
export function serve(port=4176,startPage='index.html') {
  const server=http.createServer((req,res)=>{
    try{
      const uri=new URL(req.url,'http://localhost');
      const name=decodeURIComponent(uri.pathname).replace(/^\/+/, '');
      if(!name&&startPage.includes('/')){
        res.writeHead(302,{Location:'/'+startPage});res.end();return;
      }
      const file=path.resolve(root,name||startPage),type=types[path.extname(file)];
      if(!file.startsWith(root+path.sep)||!type)throw Error();
      const info=fs.statSync(file);
      if(!info.isFile())throw Error();
      const headers={'Content-Type':type,'Cache-Control':'no-store','Content-Length':info.size};
      if(name==='showcase/index.html'&&['gameplay.mp4','gameplay.vtt'].every(media=>fs.existsSync(path.join(root,'showcase/media',media)))){
        const page=fs.readFileSync(file,'utf8').replace(/<template id="showcase-video">([\s\S]*?)<\/template>/,'$1');
        res.writeHead(200,{...headers,'Content-Length':Buffer.byteLength(page)});
        res.end(req.method==='HEAD'?undefined:page);return;
      }
      if(type==='video/mp4'){
        headers['Accept-Ranges']='bytes';
        if(req.headers.range){
          const range=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
          const start=range?.[1]?Number(range[1]):Math.max(0,info.size-Number(range?.[2]));
          const end=range?.[1]&&range[2]?Math.min(Number(range[2]),info.size-1):info.size-1;
          if(!range||start>end||!Number.isFinite(start)){
            res.writeHead(416,{'Content-Range':`bytes */${info.size}`});res.end();return;
          }
          headers['Content-Range']=`bytes ${start}-${end}/${info.size}`;
          headers['Content-Length']=end-start+1;
          res.writeHead(206,headers);
          if(req.method==='HEAD')res.end();else fs.createReadStream(file,{start,end}).pipe(res);
          return;
        }
      }
      res.writeHead(200,headers);
      if(req.method==='HEAD')res.end();else fs.createReadStream(file).pipe(res);
    }catch{res.writeHead(404);res.end()}
  });
  return new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>resolve(server))});
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  await serve(4176,process.argv.includes('--game')?'fire-training/menu.html':'index.html');
  console.log('打开 http://127.0.0.1:4176/  ，在此窗口按 Ctrl+C 关闭。');
}
