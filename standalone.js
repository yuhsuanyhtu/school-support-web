import {mount} from './app.js?v=0115';
import {config} from './config.js?v=0115';
import {createTransport} from './api/transport.js';
import {googleSignIn} from './auth/google.js?v=0115';

const url = new URL(window.location.href);
const direct = url.searchParams.get('marks') === '1' ? 'marks' : true;
if (direct) {
  url.searchParams.delete('marks');
  url.searchParams.delete('roster');
  window.history.replaceState(null, '', url);
}
const retry = document.getElementById('login');
const target = document.getElementById('googleLogin');
try {
  if (!/^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(config.clientId)) throw Error();
  const baseTransport = createTransport(config.endpoint);
  const perfEnabled=url.searchParams.get('perf')==='1';
  const counts={};
  let conditionalHits=0,perfGeneration=0;
  const transport=perfEnabled?{version:baseTransport.version,request(method,...args){
    if(['signIn','resume','signInCatalog','resumeCatalog'].includes(method)) {
      for(const key of Object.keys(counts)) delete counts[key];
      conditionalHits=0;
      ++perfGeneration;
    }
    const generation=perfGeneration;
    counts[method]=(counts[method]||0)+1;
    return baseTransport.request(method,...args).then(result=>{
      if(generation===perfGeneration&&method==='getRosterConditional'&&result?.notModified===true) conditionalHits++;
      return result;
    });
  }}:baseTransport;
  // Opt-in Dev-only numeric timings. No ticket, identity, selector values or learner data.
  if(perfEnabled && typeof PerformanceObserver==='function') {
    const report=document.createElement('pre');
    report.id='perfReport';report.hidden=true;report.setAttribute('aria-label','Synthetic performance measurements');
    document.body.prepend(report);
    const latest=name=>performance.getEntriesByName(name).at(-1);
    const diff=(start,end)=>start&&end&&end.startTime>=start.startTime ?
      Math.round((end.startTime-start.startTime)*10)/10:null;
    let framePending=false,observedStart=null,observedReady=null,observedDOM=null;
    const observer=new PerformanceObserver(()=>{
      if(framePending) return;
      framePending=true;
      requestAnimationFrame(()=>{
        framePending=false;
        const start=latest('school-auth-start'),auth=latest('school-auth-confirmed');
        const ready=latest('school-selector-ready'),roster=latest('school-roster-rendered');
        const sw=latest('school-switch-start'),accepted=latest('school-switch-accepted');
        const picker=document.getElementById('classPicker');
        const verified=document.getElementById('env').textContent.startsWith('Dev') &&
          !picker.hidden && !picker.disabled && picker.options.length>1 && picker.getBoundingClientRect().width>0 && ready && start && ready.startTime>=start.startTime;
        report.hidden=!verified;
        if(!verified){report.textContent='';return;}
        // Do not count a mark from an earlier login or class as the new measurement.
        if(observedStart!==start.startTime) {
          observedStart=start.startTime;observedReady={startTime:performance.now()};observedDOM=ready;
        }
        report.textContent=JSON.stringify({replyToSelectorMs:diff(auth,observedReady),credentialToSelectorMs:diff(start,observedReady),
          replyToSelectorDOMMs:diff(auth,observedDOM),
          serverAuthToSnapshotMs:auth?.detail?.serverSnapshotMs??null,
          serverStagesMs:auth?.detail?.serverStagesMs??null,
          credentialVerificationMs:auth?.detail?.credentialVerificationMs??null,
          switchAcceptedMs:sw?.startTime>=start.startTime?diff(sw,accepted):null,
          switchRosterMs:sw?.startTime>=start.startTime?diff(sw,roster):null,
          rpcCounts:{...counts},conditionalHits},null,2);
      });
    });
    observer.observe({type:'mark'});
  }
  const app = mount({transport, document, window, landing:direct, fastStartup:true, onLocked:() => prepare()});
  const prepare = googleSignIn({
    clientId:config.clientId, transport, target, retry,
    enter:credential => app.enter(direct,credential)
  });
  prepare();
} catch {
  retry.hidden = true;
  document.querySelector('#entry p').textContent = '新版教師入口準備中，請先使用原本的私人 Dev 入口。';
}
