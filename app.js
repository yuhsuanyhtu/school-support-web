import {createSession} from './auth/session.js?v=01110';
import {createClient} from './api/client.js?v=01110';
import {mountMarks} from './marks/controller.js?v=01110';
import {mountRoster} from './roster/controller.js?v=01110';

export function mount({transport, document, window, clock = window, direct = false, onLocked, landing=false,fastStartup=false,completeRoster=false}) {
  const api = createClient(transport,{fastStartup,conditional:fastStartup,completeRoster});
  const el = id => document.getElementById(id);
  const session = createSession({
    el, window, clock, api, landing,
    onOpen: (direct,snapshot,catalog) => direct==='marks' && !el('openMarks').hidden ? marks.open() : roster.open('@open',snapshot,catalog),
    onClose: () => { marks.reset(); roster.reset(); }, onLocked
  });
  const roster = mountRoster({
    el, document, window, clock,
    service: api.roster(session.ticket),
    signedIn: () => !!session.ticket(),
    clear: session.clear, openMarks: id => marks.open(id)
  });
  const marks = mountMarks({
    el,document,window,clock,api:api.marks(session.ticket),signedIn:()=>!!session.ticket(),
    clear:session.clear,openRoster:id=>roster.open(id)
  });
  if (direct) session.enter(direct);
  function devDiagnostic(call) {
    const ticket=session.ticket();
    if(!ticket||!el('env').textContent.startsWith('Dev'))return Promise.reject(Error('DENIED'));
    return call(ticket);
  }
  return {enter:session.enter,restore:session.restore,
    resetCatalogCache:()=>devDiagnostic(api.resetCatalogCache),
    resetPerfFixtures:command=>devDiagnostic(ticket=>api.resetPerfFixtures(ticket,command))};
}
