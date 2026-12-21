// The only client-side mapping from user actions to wire operations.
export function createClient(transport) {
  if (transport?.version !== 1 || typeof transport.request !== 'function') {
    throw Error('INCOMPATIBLE_API');
  }
  const call = (method, ...args) => transport.request(method, ...args);
  return {
    signIn: credential => credential === undefined ? call('signIn') : call('signIn', credential),
    resume: ticket => call('resume',ticket),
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
      let activeTicket;
      const reads=new Map();
      function sync() {
        const next=ticket();
        if(next!==activeTicket){activeTicket=next;reads.clear();}
        return next;
      }
      function invoke(op,...args) {return call(op,sync(),...args);}
      function mutate(op,...args) {
        // Never reuse in-flight snapshots across a mutation or a different ticket.
        reads.clear();
        return invoke(op,...args);
      }
      function load(id) {
        const current=sync();
        if(reads.has(id)) return reads.get(id);
        const request=call('getRoster',current,id,true);
        reads.set(id,request);
        const release=()=>{if(reads.get(id)===request) reads.delete(id);};
        request.then(release,release);
        return request;
      }
      return Object.freeze({
        accounts: (id,command) => command?.op==='inline' ? invoke('familyAccounts',id,command) : mutate('familyAccounts',id,command),
        load,
        retire: (id,command) => mutate('retireClass',id,command),
        save: (id,row) => mutate('saveStudent',id,row),
        append: (id,rows) => mutate('importRoster',id,rows),
        revise: (id,change) => mutate('reviseRoster',id,change)
      });
    }
  };
}
