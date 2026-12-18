// The only client-side mapping from user actions to wire operations.
export function createClient(transport) {
  if (transport?.version !== 1 || typeof transport.request !== 'function') {
    throw Error('INCOMPATIBLE_API');
  }
  const call = (method, ...args) => transport.request(method, ...args);
  return {
    signIn: credential => credential === undefined ? call('signIn') : call('signIn', credential),
    renew: ticket => call('renew',ticket),
    signOut: ticket => call('signOut', ticket),
    workspace: ticket => call('workspace', ticket),
    classes: () => call('familyClasses'),
    change: (login,password,next) => call('familyChange',login,password,next),
    lookup: (login,password) => call('familyLogin',login,password),
    marks(ticket) {
      return Object.freeze({
        subjects: (id,sitting,revision,items) => call('saveSubjects',ticket(),id,sitting,revision,items),
        report: (id,sitting,view,command) => call('report',ticket(),id,sitting,view,command),
        release: (id,sitting,command) => call('familyRelease',ticket(),id,sitting,command),
        create: (id,details) => call('createAssessment',ticket(),id,details),
        load: (id,sitting) => call('getExam',ticket(),id,sitting,'exam'),
        save: (id,sitting,patch) => call('saveExam',ticket(),id,sitting,patch)
      });
    },
    roster(ticket) {
      const invoke = (op, ...args) => call(op, ticket(), ...args);
      return Object.freeze({
        accounts: (id,command) => invoke('familyAccounts',id,command),
        load: id => invoke('getRoster', id, true),
        save: (id, row) => invoke('saveStudent', id, row),
        append: (id, rows) => invoke('importRoster', id, rows),
        revise: (id, change) => invoke('reviseRoster', id, change)
      });
    }
  };
}
