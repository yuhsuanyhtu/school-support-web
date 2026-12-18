// The only client-side mapping from user actions to wire operations.
export function createClient(transport) {
  if (transport?.version !== 1 || typeof transport.request !== 'function') {
    throw Error('INCOMPATIBLE_API');
  }
  const call = (method, ...args) => transport.request(method, ...args);
  return {
    signIn: credential => credential === undefined ? call('signIn') : call('signIn', credential),
    signOut: ticket => call('signOut', ticket),
    workspace: ticket => call('workspace', ticket),
    marks(ticket) {
      return Object.freeze({
        create: (id,details) => call('createAssessment',ticket(),id,details),
        load: (id,sitting) => call('getExam',ticket(),id,sitting,'exam'),
        save: (id,sitting,patch) => call('saveExam',ticket(),id,sitting,patch)
      });
    },
    roster(ticket) {
      const invoke = (op, ...args) => call(op, ticket(), ...args);
      return Object.freeze({
        load: id => invoke('getRoster', id, true),
        save: (id, row) => invoke('saveStudent', id, row),
        append: (id, rows) => invoke('importRoster', id, rows),
        revise: (id, change) => invoke('reviseRoster', id, change)
      });
    }
  };
}
