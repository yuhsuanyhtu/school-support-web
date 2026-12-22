export function createTransport(endpoint, send = fetch) {
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,}\/exec$/.test(endpoint)) {
    throw Error('BAD_ENDPOINT');
  }
  return {
    version: 1,
    async request(method, ...args) {
      const response = await send(endpoint, {
        method:'POST', mode:'cors', redirect:'follow', credentials:'omit', cache:'no-store',
        referrerPolicy:'no-referrer', headers:{'Content-Type':'text/plain;charset=UTF-8'},
        body:JSON.stringify({version:1,method,args}), signal:AbortSignal.timeout(30000)
      });
      if (!response.ok) throw Error('REQUEST_FAILED');
      const message = await response.json();
      if (message?.version !== 1 || message.ok !== true || !Object.hasOwn(message,'result')) {
        throw Error('REQUEST_DENIED');
      }
      return message.result;
    }
  };
}
