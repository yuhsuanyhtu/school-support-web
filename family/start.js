import {config} from '../config.js?v=ecdad57';
import {createTransport} from '../api/transport.js?v=ecdad57';
import {createClient} from '../api/client.js?v=ecdad57';
import {mountLookup} from './lookup.js?v=ecdad57';

try {
  const {lookup,change}=createClient(createTransport(config.endpoint));
  mountLookup({document,window,lookup,change});
} catch {
  document.getElementById('feedback').textContent='查詢服務尚未開放，請聯絡老師。';
}
