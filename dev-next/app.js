import {createSession} from './auth/session.js?v=0115';
import {createClient} from './api/client.js?v=0115';
import {mountMarks} from './marks/controller.js?v=0115';
import {mountRoster} from './roster/controller.js?v=0115';

export function mount({transport, document, window, clock = window, direct = false, onLocked, landing=false,fastStartup=false}) {
  const api = createClient(transport,{fastStartup,conditional:fastStartup});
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
  return {enter:session.enter,restore:session.restore};
}
