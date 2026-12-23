// The only client-side mapping from user actions to wire operations.
export function createClient(transport,{fastStartup=false,conditional=false,completeRoster=false}={}) {
  if (transport?.version !== 1 || typeof transport.request !== 'function') {
    throw Error('INCOMPATIBLE_API');
  }
  const call = (method, ...args) => transport.request(method, ...args);
  return {
    signIn: credential => credential === undefined ? call('signIn') : call(fastStartup?'signInCatalog':'signIn', credential),
    resume: ticket => call(fastStartup?'resumeCatalog':'resume',ticket),
    renew: ticket => call('renew',ticket),
    signOut: ticket => call('signOut', ticket),
    workspace: ticket => call('workspace', ticket),
    resetCatalogCache: ticket => call('resetCatalogCache',ticket),
    resetPerfFixtures: (ticket,command) => call('resetPerfFixtures',ticket,command),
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
      const snapshots=new Map();
      let generation=0;
      function invalidate(){
        ++generation;
        reads.clear();
        snapshots.clear();
      }
      function sync() {
        const next=ticket();
        if(next!==activeTicket){activeTicket=next;invalidate();}
        return next;
      }
      function invoke(op,...args) {return call(op,sync(),...args);}
      function mutate(op,...args) {
        // Never reuse in-flight snapshots across a mutation or a different ticket.
        const expected=sync();
        invalidate();
        const request=call(op,expected,...args);
        const finish=()=>{if(sync()===expected)invalidate();};
        if(conditional) request.then(finish,finish);
        return request;
      }
      function load(id) {
        const current=sync();
        if(!completeRoster&&reads.has(id)) return reads.get(id);
        const epoch=generation;
        const cached=conditional?snapshots.get(id):null;
        const request=conditional ?
          call(completeRoster?'getRosterComplete':'getRosterConditional',current,id,cached?.revision??null).then(result=>{
            if(sync()!==current||generation!==epoch) throw Error('STALE_SESSION');
            if(result?.error){invalidate();return result;}
            const valid=typeof result?.revision==='string'&&/^[A-Za-z0-9_-]{43}=?$/.test(result.revision);
            if(!valid) throw Error('INVALID_SNAPSHOT');
            const {accountSnapshot}=result;
            if(completeRoster&&(!Object.hasOwn(result,'accountSnapshot')||
                accountSnapshot!==null&&(!accountSnapshot||typeof accountSnapshot.term!=='string'||
                !Array.isArray(accountSnapshot.people)))) throw Error('INVALID_ACCOUNTS');
            const freshAccounts=view=>{
              if(!completeRoster)return view;
              if(id!=='@open'&&view.term!==id)throw Error('INVALID_SNAPSHOT');
              if(accountSnapshot!==null){
                if(accountSnapshot.term!==view.term||view.archived||accountSnapshot.people.length!==view.students.length||
                  new Set(view.students.map(r=>r.id)).size!==view.students.length||
                  view.students.some((r,i)=>{const p=accountSnapshot.people[i];return !p||p.id!==r.id||p.seat!==r.seat||
                    typeof p.number!=='string'||typeof p.password!=='string'||typeof p.version!=='string'||typeof p.enabled!=='boolean';}))
                    throw Error('INVALID_ACCOUNTS');
              }
              return {...view,accountSnapshot};
            };
            if(result.notModified===true) {
              if(!cached||result.revision!==cached.revision) throw Error('INVALID_VALIDATOR');
              return freshAccounts(JSON.parse(cached.serialized));
            }
            if(!Array.isArray(result.students)||!Array.isArray(result.classes)) throw Error('INVALID_SNAPSHOT');
            const {revision,accountSnapshot:discarded,...raw}=result;
            // Explicitly whitelist ordinary roster and directory fields. Even an
            // unexpected response must not put an account/password in snapshots.
            const view=completeRoster?{
              term:raw.term,students:raw.students.map(({id,seat,name,version})=>({id,seat,name,version})),
              classes:raw.classes.map(({id,name,status,retiredAt,replacementId,archived,legacy})=>
                ({id,name,status,retiredAt,replacementId,archived,legacy})),...(raw.archived?{archived:true}:{})
            }:raw;
            // Memory only; no bearer, family passwords, or stale-while-revalidate.
            snapshots.set(id,{revision,serialized:JSON.stringify(view)});
            if(snapshots.size>4) snapshots.delete(snapshots.keys().next().value);
            return freshAccounts(view);
          }) : call('getRoster',current,id,true);
        reads.set(id,request);
        const release=()=>{if(reads.get(id)===request) reads.delete(id);};
        request.then(release,release);
        return request;
      }
      return Object.freeze({
        accounts: (id,command) => command?.op==='inline' ? invoke('familyAccounts',id,command) : mutate('familyAccounts',id,command),
        invalidate,
        load,
        retire: (id,command) => mutate('retireClass',id,command),
        save: (id,row) => mutate('saveStudent',id,row),
        append: (id,rows) => mutate('importRoster',id,rows),
        revise: (id,change) => mutate('reviseRoster',id,change),
        reviseFour: (id,change) => mutate('reviseRosterFour',id,change)
      });
    }
  };
}
