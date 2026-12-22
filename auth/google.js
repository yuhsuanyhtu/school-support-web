let library;
function loadedGoogle() {
  const gis=window.google?.accounts?.id;
  return typeof gis?.initialize==='function' && typeof gis?.renderButton==='function' ? gis : null;
}
function loadGoogle() {
  const ready=loadedGoogle();
  if (ready) return Promise.resolve(ready);
  if (!library) {
    library = new Promise((resolve,reject) => {
      const script = document.createElement('script');
      function finish(error) {
        clearTimeout(timer);
        script.onload=script.onerror=null;
        const gis=loadedGoogle();
        if (!error && gis) resolve(gis);
        else {script.remove?.();reject(Error(error||'GIS'));}
      }
      const timer=setTimeout(()=>finish('TIMEOUT'),15000);
      script.src='https://accounts.google.com/gsi/client';
      script.onload=()=>finish();
      script.onerror=()=>finish('GIS');
      document.head.append(script);
    }).catch(error=>{library=undefined;throw error;});
  }
  return library;
}

export function googleSignIn({clientId, transport, target, retry, enter, onEvent}) {
  let generation=0;
  let expiry;
  let first=true;
  let activeGis=null;
  function count(name) {try {onEvent?.(name);} catch {}}
  function cancel() {
    // Cancel is best-effort in GIS (a selected credential may still arrive).
    // Invalidate our own callback before asking Google to close its prompt.
    ++generation;
    clearTimeout(expiry);
    const gis=activeGis;
    activeGis=null;
    try {gis?.cancel?.();} catch {}
    target.replaceChildren();
  }
  function fallback(message) {
    cancel();
    target.textContent=message;
    retry.style.display='';
  }
  async function prepare() {
    let auto=false;
    try {auto=first && !document.cookie.split('; ').includes('schoolManual=1');} catch {}
    first=false;
    cancel();
    const id=generation;
    target.textContent='準備 Google 登入中…';
    retry.style.display='none';
    try {
      // Start the fresh, single-use server challenge and library load in parallel.
      const [gis,{nonce}]=await Promise.all([loadGoogle(),transport.request('challenge')]);
      if (id!==generation) return;
      if (!/^[a-f0-9]{64}$/.test(nonce)) throw Error('BAD_CHALLENGE');
      activeGis=gis;
      // Reinitialization is reserved for a new one-time server challenge.
      // Both supported GIS surfaces share this configuration.
      gis.initialize({
        client_id:clientId,nonce,auto_select:auto,ux_mode:'popup',
        use_fedcm_for_button:true,button_auto_select:auto,
        callback:({credential,select_by}={})=>{
          if (id!==generation || typeof credential!=='string' || !credential) return;
          count(['auto','fedcm_auto'].includes(select_by)?'automaticCredential':'otherCredential');
          cancel();
          enter(credential);
        }
      });
      target.replaceChildren();
      gis.renderButton(target,{theme:'outline',size:'large',text:'signin_with',locale:'zh_TW',
        click_listener:()=>{if(id===generation)count('buttonClick');}});
      // Install expiry before prompting, even if Google's callback is synchronous.
      expiry=setTimeout(()=>fallback('登入連結已逾時。'),285000);
      if(auto) {count('oneTapAttempt');try {gis.prompt();} catch {}}
    } catch {
      if (id!==generation) return;
      fallback('暫時無法連接登入服務。');
    }
  }
  retry.textContent='重試 Google 登入';
  // No page reload or repeated automatic prompt; a fresh nonce is required.
  retry.onclick=()=>prepare();
  prepare.cancel=()=>{first=false;cancel();};
  return prepare;
}
