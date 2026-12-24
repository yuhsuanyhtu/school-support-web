import {config} from '../config.js?v=01110';
import {createTransport} from '../api/transport.js';
import {createClient} from '../api/client.js?v=01110';
import {mountLookup} from './lookup.js?v=01110';

try {
  const {lookup,change,classes}=createClient(createTransport(config.endpoint));
  mountLookup({document,window,lookup,change,classes});
} catch {
  document.getElementById('feedback').textContent='查詢服務尚未開放，請聯絡老師。';
}
