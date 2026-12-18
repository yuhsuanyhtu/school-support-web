import {config} from '../config.js';
import {createTransport} from '../api/transport.js';
import {createClient} from '../api/client.js?v=090';
import {mountLookup} from './lookup.js?v=090';

try {
  const {lookup}=createClient(createTransport(config.endpoint));
  mountLookup({document,window,lookup});
} catch {
  document.getElementById('feedback').textContent='查詢服務尚未開放，請聯絡老師。';
}
