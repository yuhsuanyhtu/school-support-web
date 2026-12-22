let library;
function loadGoogle() {
  if (!library) library = new Promise((resolve,reject) => {
    const script = document.createElement('script');
    const timer = setTimeout(() => reject(Error('TIMEOUT')), 15000);
    script.src = 'https://accounts.google.com/gsi/client';
    script.onload = () => {clearTimeout(timer); resolve(window.google?.accounts?.id);};
    script.onerror = () => {clearTimeout(timer); reject(Error('GIS'));};
    document.head.append(script);
  });
  return library;
}

export function googleSignIn({clientId, transport, target, retry, enter}) {
  let generation = 0;
  let expiry;
  let first=true;
  async function prepare() {
    let auto=false;
    try {auto=first && !document.cookie.split('; ').includes('schoolManual=1');} catch {}
    first=false;
    const id = ++generation;
    clearTimeout(expiry);
    target.textContent = '準備 Google 登入中…';
    retry.style.display = 'none';
    try {
      const [gis,{nonce}] = await Promise.all([loadGoogle(), transport.request('challenge')]);
      if (id !== generation) return;
      if (!/^[a-f0-9]{64}$/.test(nonce)) throw Error('BAD_CHALLENGE');
      gis.initialize({
        client_id:clientId, nonce, auto_select:auto, ux_mode:'popup',
        // FedCM returning-user button can skip the account chooser after a deliberate click.
        // Do not enable its auto-selection after logout, timeout or a failed automatic attempt.
        use_fedcm_for_button:true, button_auto_select:auto,
        callback: ({credential}) => {
          if (id !== generation || !credential) return;
          ++generation;
          clearTimeout(expiry);
          target.replaceChildren();
          enter(credential);
        }
      });
      target.replaceChildren();
      gis.renderButton(target,{theme:'outline',size:'large',text:'signin_with',locale:'zh_TW'});
      if(auto) {try {gis.prompt();} catch {}}
      expiry = setTimeout(() => {
        ++generation;
        target.textContent = '登入連結已逾時。';
        retry.style.display = '';
      }, 285000);
    } catch {
      if (id !== generation) return;
      target.textContent = '暫時無法連接登入服務。';
      retry.style.display = '';
    }
  }
  retry.textContent = '重新載入登入頁';
  retry.onclick = () => window.location.reload();
  return prepare;
}
