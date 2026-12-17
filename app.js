import {createSession} from './auth/session.js';
import {createClient} from './api/client.js';
import {mountRoster} from './roster/controller.js';

export function mount({transport, document, window, clock = window, direct = false, onLocked}) {
  const api = createClient(transport);
  const el = id => document.getElementById(id);
  const session = createSession({
    el, window, clock, api,
    onOpen: () => roster.open(),
    onClose: () => roster.reset(), onLocked
  });
  const roster = mountRoster({
    el, document, window, clock,
    service: api.roster(session.ticket),
    signedIn: () => !!session.ticket(),
    clear: session.clear
  });
  if (direct) session.enter(true);
  return {enter:session.enter};
}
