import {createServer} from 'node:http';
import {createReadStream, statSync} from 'node:fs';
import {extname, resolve, sep} from 'node:path';
import {pathToFileURL} from 'node:url';

const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
  '.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff',
  '.ttf':'font/ttf','.csv':'text/csv; charset=utf-8','.xml':'application/xml; charset=utf-8','.zip':'application/zip'};
export function preview({prefix = '/active-inference-research-landscape/', directory = 'dist'} = {}) {
  const root = resolve(directory);
  const send = (response,file,code) => {
    response.writeHead(code,{'Content-Type':types[extname(file)] ?? 'text/plain; charset=utf-8','Cache-Control':'no-store'});
    createReadStream(file).on('error',()=>response.destroy()).pipe(response);
  };
  return createServer((request,response) => {
    try {
      const url = new URL(request.url,'http://localhost');
      if (url.pathname === '/' && prefix !== '/') {
        response.writeHead(302,{Location:prefix}).end();
        return;
      }
      if (!url.pathname.startsWith(prefix)) {
        send(response,resolve(root,'404.html'),404);
        return;
      }
      const relative = decodeURIComponent(url.pathname.slice(prefix.length));
      let file = resolve(root,relative);
      if (file !== root && !file.startsWith(root+sep)) {
        response.writeHead(403).end();
        return;
      }
      if (statSync(file).isDirectory()) {
        if (!url.pathname.endsWith('/')) {
          response.writeHead(301,{Location:url.pathname+'/'+url.search}).end();
          return;
        }
        file = resolve(file,'index.html');
        statSync(file);
      }
      send(response,file,200);
    } catch {
      send(response,resolve(root,'404.html'),404);
    }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const prefix = process.env.PREVIEW_PREFIX ?? '/active-inference-research-landscape/';
  const server = preview({prefix});
  server.listen(Number(process.env.PORT ?? 4173),'127.0.0.1',()=>{
    console.log(`http://127.0.0.1:${server.address().port}${prefix}`);
  });
}
