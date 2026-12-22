import {config} from '../config.js?v=0115';
import {createTransport} from '../api/transport.js';
import {createClient} from '../api/client.js?v=0115';
import {mountLookup} from './lookup.js?v=0115';

try {
  const {lookup,change,classes}=createClient(createTransport(config.endpoint));
  mountLookup({document,window,lookup,change,classes});
} catch {
  document.getElementById('feedback').textContent='查詢服務尚未開放，請聯絡老師。';
}
