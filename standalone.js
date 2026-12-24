import {mount} from './app.js?v=01110';
import {config} from './config.js?v=01110';
import {createTransport} from './api/transport.js';
import {googleSignIn} from './auth/google.js?v=01110';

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
  const ssoCounts={oneTapAttempt:0,buttonClick:0,automaticCredential:0,otherCredential:0};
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
      if(generation===perfGeneration&&['getRosterConditional','getRosterComplete'].includes(method)&&result?.notModified===true) conditionalHits++;
      return result;
    });
  }}:baseTransport;
  // Opt-in Dev-only numeric timings. No ticket, identity, selector values or learner data.
  if(perfEnabled && typeof PerformanceObserver==='function') {
    const report=document.createElement('pre');
    report.id='perfReport';report.hidden=true;report.setAttribute('aria-label','Synthetic performance measurements');
    const reset=document.createElement('button');reset.type='button';reset.hidden=true;
    reset.textContent='重置班級目錄快取（不刪除資料）';
    const resetStatus=document.createElement('p'); resetStatus.hidden=true; resetStatus.setAttribute('role','status');
    const fixtures=document.createElement('button');fixtures.type='button';fixtures.hidden=true;
    fixtures.textContent='重置兩個虛構測試班（封存舊測試班）';
    document.body.prepend(resetStatus,fixtures,reset,report);
    fixtures.onclick=async()=>{
      if(fixtures.hidden||fixtures.disabled)return;
      const generation=perfGeneration;fixtures.disabled=true;resetStatus.hidden=false;resetStatus.textContent='正在確認測試班設定…';
      const same=()=>!fixtures.hidden&&generation===perfGeneration;
      try {
        const review=await app.resetPerfFixtures({op:'inspect'});
        if(!same())return;
        if(!Array.isArray(review?.fixtures)||review.fixtures.length!==2||review.resetCount!==62||review.archive!==true)throw Error('FIXTURES_UNCONFIGURED');
        const summary=review.fixtures.map(x=>x.name+'（'+x.students+' 人）').join('、');
        if(!window.confirm('僅重置 '+summary+'。封存舊測試班，建立各 62 位虛構學生的新名冊；真實班級不變。確認執行？')) {
          resetStatus.textContent='已取消重置。';return;
        }
        const result=await app.resetPerfFixtures({op:'commit',revision:review.revision});
        if(result?.reset!==true)throw Error('RESET_FAILED');
        if(same())resetStatus.textContent='兩個虛構測試班已重置；舊測試班保留封存。請重新登入讀取新目錄。';
      } catch {if(same())resetStatus.textContent='重置未確認，請勿立即重試；核對測試班固定 ID、目前授權及資料後再操作。';}
      finally {fixtures.disabled=false;}
    };
    reset.onclick=async()=>{
      if(reset.hidden||reset.disabled)return;
      const generation=perfGeneration;
      reset.disabled=true;resetStatus.hidden=false;resetStatus.textContent='正在重置目錄快取…';
      try {
        const result=await app.resetCatalogCache();
        if(result?.reset!==true)throw Error('RESET_FAILED');
        if(!reset.hidden&&generation===perfGeneration)resetStatus.textContent='目錄快取已重置，下次登入重新讀取班級目錄。資料未變更。';
      } catch {if(!reset.hidden&&generation===perfGeneration)resetStatus.textContent='無法重置，請確認登入及連線。';}
      finally {reset.disabled=false;}
    };
    const latest=name=>performance.getEntriesByName(name).at(-1);
    const diff=(start,end)=>start&&end&&end.startTime>=start.startTime ?
      Math.round((end.startTime-start.startTime)*10)/10:null;
    let framePending=false,observedStart=null,observedReady=null,observedDOM=null,observedRead=null,observedFour=null;
    const observer=new PerformanceObserver(()=>{
      if(framePending) return;
      framePending=true;
      requestAnimationFrame(()=>{
        framePending=false;
        const start=latest('school-auth-start'),auth=latest('school-auth-confirmed');
        const ready=latest('school-selector-ready'),roster=latest('school-roster-rendered');
        const sw=latest('school-switch-start'),accepted=latest('school-switch-accepted');
        const read=latest('school-roster-read-start'),four=latest('school-four-ready');
        const picker=document.getElementById('classPicker');
        const verified=document.getElementById('env').textContent.startsWith('Dev') &&
          !picker.hidden && !picker.disabled && picker.options.length>1 && picker.getBoundingClientRect().width>0 && ready && start && ready.startTime>=start.startTime;
        report.hidden=!verified;reset.hidden=!verified;fixtures.hidden=!verified;
        if(!verified){report.textContent='';resetStatus.hidden=true;resetStatus.textContent='';return;}
        // Do not count a mark from an earlier login or class as the new measurement.
        if(observedStart!==start.startTime) {
          observedStart=start.startTime;observedReady={startTime:performance.now()};observedDOM=ready;
        }
        if(observedRead!==read?.startTime){observedRead=read?.startTime;observedFour=null;}
        if(!observedFour&&read&&four?.startTime>=read.startTime&&!document.getElementById('roster').hidden)observedFour={startTime:performance.now()};
        report.textContent=JSON.stringify({replyToSelectorMs:diff(auth,observedReady),credentialToSelectorMs:diff(start,observedReady),
          replyToSelectorDOMMs:diff(auth,observedDOM),
          serverAuthToSnapshotMs:auth?.detail?.serverSnapshotMs??null,
          serverStagesMs:auth?.detail?.serverStagesMs??null,
          credentialVerificationMs:auth?.detail?.credentialVerificationMs??null,
          switchAcceptedMs:sw?.startTime>=start.startTime?diff(sw,accepted):null,
          switchRosterMs:sw?.startTime>=start.startTime?diff(sw,roster):null,
          readToFirstTwoDOMMs:diff(read,roster),readToFourDOMMs:diff(read,four),readToFourObservedMs:diff(read,observedFour),switchFourObservedMs:sw?.startTime>=start.startTime?diff(sw,observedFour):null,
          rpcCounts:{...counts},conditionalHits,ssoCounts:{...ssoCounts}},null,2);
      });
    });
    observer.observe({type:'mark'});
  }
  const app = mount({transport, document, window, landing:direct, fastStartup:true, completeRoster:true, onLocked:() => prepare()});
  const prepare = googleSignIn({
    clientId:config.clientId, transport, target, retry,
    enter:credential => app.enter(direct,credential),
    onEvent:perfEnabled?name=>{if(Object.hasOwn(ssoCounts,name))ssoCounts[name]++;}:undefined
  });
  window.addEventListener('pagehide',prepare.cancel);
  prepare();
} catch {
  retry.hidden = true;
  document.querySelector('#entry p').textContent = '新版教師入口準備中，請先使用原本的私人 Dev 入口。';
}
