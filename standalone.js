import {mount} from './app.js?v=ecdad57';
import {config} from './config.js?v=ecdad57';
import {createTransport} from './api/transport.js?v=ecdad57';
import {googleSignIn} from './auth/google.js?v=ecdad57';

const url = new URL(window.location.href);
const direct = url.searchParams.get('marks') === '1' ? 'marks' : url.searchParams.get('roster') === '1';
if (direct) {
  url.searchParams.delete('marks');
  url.searchParams.delete('roster');
  window.history.replaceState(null, '', url);
}
const retry = document.getElementById('login');
const target = document.getElementById('googleLogin');
try {
  if (!/^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(config.clientId)) throw Error();
  const transport = createTransport(config.endpoint);
  const app = mount({transport, document, window, onLocked:() => prepare()});
  const prepare = googleSignIn({
    clientId:config.clientId, transport, target, retry,
    enter:credential => app.enter(direct,credential)
  });
  window.addEventListener('pageshow', e => {if (e.persisted) prepare();});
  prepare();
} catch {
  retry.hidden = true;
  document.querySelector('#entry p').textContent = '新版教師入口準備中，請先使用原本的私人 Dev 入口。';
}
