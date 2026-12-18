(() => {
  'use strict';
  const PHRASES = window.SPEAK5_PHRASES || [];
  const META = window.TOMENG_META || { categories: [], subcategories: [], lessons: [], patterns: [] };
  const KEY = 'tomeng_notebook_v2';
  const OLD_KEY = 'speak5_data_v1';
  const V3_KEY = 'tomeng_native_v3';
  const PREVIOUS_ENGINE_KEY = 'tomeng_reflex_v3';
  const BACKUP_KEY = 'tomeng_native_v3_migration_backup';
  // MAJOR.MINOR.PATCH: major for breaking changes, minor for features, patch for fixes/content.
  const APP_VERSION = '3.13.1';
  const CONTENT_VERSION = 'native-v3.4';
  const CURRENT_PLAN_VERSION = 'native-v3.4';
  const LEGACY_PLANS = [window.TOMENG_LEGACY_LESSON_PLAN_V3_3,window.TOMENG_LEGACY_LESSON_PLAN_V3_2,window.TOMENG_LEGACY_LESSON_PLAN_V3_1,window.TOMENG_LEGACY_LESSON_PLAN_V3].filter(Boolean);
  const LEGACY_V3_PLAN = window.TOMENG_LEGACY_LESSON_PLAN_V3;
  const byId = new Map(PHRASES.map((p) => [p.id, p]));
  const lessonById = new Map(META.lessons.map((lesson) => [lesson.id, lesson]));
  const subById = new Map(META.subcategories.map((sub) => [sub.id, sub]));
  const categoryStyles = ['coral','olive','yellow','blue','cream','ink','lavender'];
  const $ = (selector, root = document) => root.querySelector(selector);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let migrationBlockedMessage='';
  let persistenceWarning=false;
  let sessionAllocationError='';
  function writeVerified(key,value) { const serialized=typeof value==='string'?value:JSON.stringify(value);localStorage.setItem(key,serialized);if(localStorage.getItem(key)!==serialized)throw new Error(`Không xác minh được dữ liệu đã ghi: ${key}`);return serialized; }
  function writeTransactionally(key,value,previousRaw) {
    const serialized=typeof value==='string'?value:JSON.stringify(value);
    try { writeVerified(key,serialized);return true; }
    catch(error) {
      try { if(previousRaw===null)localStorage.removeItem(key);else writeVerified(key,previousRaw); }
      catch { if(localStorage.getItem(key)!==previousRaw)throw new Error(`${error.message} Không khôi phục được bản lưu trước đó.`); }
      throw error;
    }
  }
  const iconPaths = {
    home:'<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h13V10M9 20v-6h6v6"/>',book:'<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5z"/><path d="M4 17.5V5.5M8 7h8"/>',play:'<path d="m8 5 11 7-11 7z"/>',bookmark:'<path d="M6 3h12v18l-6-4-6 4z"/>',chart:'<path d="M4 20V9m6 11V4m6 16v-7m4 7H2"/>',search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',arrow:'<path d="M5 12h14m-5-5 5 5-5 5"/>',volume:'<path d="M11 5 6 9H3v6h3l5 4zM15 9a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12"/>',check:'<path d="m5 12 4 4L19 6"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',spark:'<path d="m12 3 1.7 6.3L20 11l-6.3 1.7L12 19l-1.7-6.3L4 11l6.3-1.7z"/>',bulb:'<path d="M9 18h6m-5 4h4m-6-7a7 7 0 1 1 8 0c-1.1.7-1.5 1.5-1.5 3h-5c0-1.5-.4-2.3-1.5-3z"/>',lifebuoy:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="m5.6 5.6 4.3 4.3m4.2 4.2 4.3 4.3m0-12.8-4.3 4.3m-4.2 4.2-4.3 4.3"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',mic:'<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5m-4 0h8"/>',stop:'<rect x="6" y="6" width="12" height="12" rx="2"/>'
  };
  const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name] || iconPaths.spark}</svg>`;
  const dateKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  const shiftDate = (key, days) => { const [y,m,d] = key.split('-').map(Number); const date = new Date(y,m-1,d+days,12); return dateKey(date); };
  const daysBetween = (a,b) => { const toUtc = (key) => { const [y,m,d] = key.split('-').map(Number); return Date.UTC(y,m-1,d); }; return Math.round((toUtc(b)-toUtc(a))/86400000); };
  const emptyStore = () => ({ schemaVersion:7, contentVersion:CONTENT_VERSION, saved:[], learned:[], introducedPhraseIds:[], accent:'en-US', track:'mixed', speechRate:1, speakingPracticed:[], selfReportedPractice:[], completions:{}, sessions:[], reviews:{}, contentEdits:{}, customVocabulary:{}, activityDates:[], streak:0, activeSession:null, lastCompletedLessonId:null, migration:null });
  function safeRead(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } }
  function introducedFromEvidence(input) {
    const ids=new Set((input.introducedPhraseIds||[]).filter((id)=>byId.has(id)));
    const add=(record,completion=false)=>{if(!record||record.migrated)return;const source=Array.isArray(record.newPhraseIds)?record.newPhraseIds:completion&&Array.isArray(record.catalogCandidatePhraseIds)?record.catalogCandidatePhraseIds:record.phraseIds;if(Array.isArray(source)&&source.length>0&&source.every((id)=>byId.has(id)))source.forEach((id)=>ids.add(id));};
    Object.values(input.completions||{}).forEach(record=>add(record,true));
    Object.values(input.migration?.archivedCompletions||{}).forEach(record=>add(record,true));
    (Array.isArray(input.sessions)?input.sessions:[]).forEach((session)=>{if(session?.newPhrases===5||session?.applicationPracticed)add(session,false);});
    return PHRASES.map((phrase)=>phrase.id).filter((id)=>ids.has(id));
  }
  function normaliseActiveSessionRoles(session, introducedIds) {
    if(!session||!Array.isArray(session.phraseIds))return session;
    const introduced=new Set(introducedIds),phraseIds=[...new Set(session.phraseIds.filter((id)=>byId.has(id)))];
    const newPhraseIds=phraseIds.filter((id)=>!introduced.has(id)),reusePhraseIds=phraseIds.filter((id)=>introduced.has(id));
    session.phraseIds=phraseIds;session.candidatePhraseIds=newPhraseIds;session.newPhraseIds=newPhraseIds;session.reusePhraseIds=reusePhraseIds;session.reinforcementPhraseIds=reusePhraseIds;
    if(session.scenarioSnapshot){session.scenarioSnapshot.candidatePhraseIds=newPhraseIds;session.scenarioSnapshot.reusePhraseIds=reusePhraseIds;session.scenarioSnapshot.steps=(session.scenarioSnapshot.steps||[]).map(step=>({...step,kind:newPhraseIds.includes(step.phraseId)?'new':'reuse'}));}
    return session;
  }
  function normaliseStore(input) {
    const base = emptyStore();
    const result = { ...base, ...input, schemaVersion:7, contentVersion:CONTENT_VERSION,
      saved:[...new Set((input.saved || []).filter((id) => byId.has(id)))],
      learned:[...new Set((input.learned || []).filter((id) => byId.has(id)))],
      introducedPhraseIds:[...new Set((Array.isArray(input.introducedPhraseIds)?input.introducedPhraseIds:[]).filter((id)=>byId.has(id)))],
      completions:input.completions && typeof input.completions==='object' ? input.completions : {},
      sessions:Array.isArray(input.sessions) ? input.sessions : [],
      reviews:input.reviews && typeof input.reviews==='object' ? input.reviews : {},
      contentEdits:input.contentEdits && typeof input.contentEdits==='object' ? input.contentEdits : {},
      customVocabulary:input.customVocabulary && typeof input.customVocabulary==='object' && !Array.isArray(input.customVocabulary) ? input.customVocabulary : {},
      activityDates:[...new Set(input.activityDates || [])].sort(),
      speakingPracticed:[...new Set((input.speakingPracticed || []).filter((id)=>byId.has(id)))],
      selfReportedPractice:[...new Set((input.selfReportedPractice || []).filter((id)=>byId.has(id)))],
      speechRate:input.speechRate===.8?.8:1,
      track:['everyday','workplace','mixed'].includes(input.track)?input.track:'mixed',
      accent:input.accent || 'en-US'
    };
    result.activityDates=[...new Set([...(input.activityDates||[]),...Object.values(result.completions).map(c=>c?.date),...result.sessions.map(x=>x?.date)].filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d||'')))].sort();
    result.streak=streakForDates(result.activityDates);
    result.introducedPhraseIds=introducedFromEvidence(result);
    normaliseActiveSessionRoles(result.activeSession,result.introducedPhraseIds);
    return result;
  }
  function migrateStore() {
    const currentRaw=localStorage.getItem(V3_KEY),current=safeRead(V3_KEY);
    if (current?.schemaVersion === 7 && current?.contentVersion === CONTENT_VERSION) return normaliseStore(current);
    const sourceVersion=current?.contentVersion;
    const planUpdate=(current?.schemaVersion===6&&sourceVersion==='native-v3.3')||(current?.schemaVersion===5&&sourceVersion==='native-v3.2')||(current?.schemaVersion===4&&['native-v3','native-v3.1'].includes(sourceVersion));
    if (planUpdate) {
      const planMigrationBackupKey=`tomeng_plan_migration_backup_${Date.now()}`,snapshot={createdAt:new Date().toISOString(),contentUpdateFrom:current.contentVersion,store:current};
      try { writeVerified(planMigrationBackupKey,snapshot); } catch { migrationBlockedMessage='Không thể tạo và xác minh bản sao lưu trước khi cập nhật kế hoạch học. Dữ liệu cũ vẫn được giữ nguyên. Hãy giải phóng dung lượng trình duyệt rồi tải lại ứng dụng.';return emptyStore(); }
      const result=normaliseStore(current),previous=LEGACY_PLANS.find((entry)=>entry.version===sourceVersion);
      if(!previous){migrationBlockedMessage=`Không tìm thấy snapshot kế hoạch ${sourceVersion||'cũ'} để đối chiếu dữ liệu. Dữ liệu chưa bị thay đổi.`;return emptyStore();}
      result.selfReportedPractice=[...new Set([...result.selfReportedPractice,...result.speakingPracticed])];result.speakingPracticed=[];
      let oldLessons=new Map((previous?.lessons||[]).map((item)=>[item.id,item]));
      const archivedCompletions={...(result.migration?.archivedCompletions||{})};
      for(const [id,completion] of Object.entries(result.completions)){
        const storedCatalogIds=completion?.catalogCandidatePhraseIds||completion?.phraseIds,oldIds=storedCatalogIds||oldLessons.get(id)?.phraseIds||[],newIds=lessonById.get(id)?.phraseIds||[];
        const ambiguousLegacyPlan=!storedCatalogIds&&lessonById.get(id)?.day>30&&!oldLessons.get(id)?.phraseIds;
        if(ambiguousLegacyPlan||oldIds.length===5&&oldIds.slice().sort().join('|')!==newIds.slice().sort().join('|')){
          archivedCompletions[id]={...completion,catalogCandidatePhraseIds:oldIds,possiblePhraseIdsByPlan:!storedCatalogIds?Object.fromEntries(LEGACY_PLANS.map((plan)=>[plan.version,plan.lessons.find((item)=>item.id===id)?.phraseIds||[]])):undefined,archivedReason:'lesson-plan-changed-or-ambiguous'};delete result.completions[id];
        } else result.completions[id]={...completion,catalogCandidatePhraseIds:oldIds,planVersion:CURRENT_PLAN_VERSION};
      }
      result.sessions=result.sessions.map(session=>{const snapshot=actualSessionSnapshot(session);return {...session,...(snapshot?{phraseIds:[...snapshot],practicedPhraseIds:[...snapshot]}:{}),planVersion:session.planVersion||sourceVersion};});
      const s=result.activeSession,legacy=oldLessons.get(s?.lessonId),reviewLegacy=oldLessons.get(s?.reviewLessonId);
      if(s&&legacy){s.phraseIds=[...(s.phraseIds?.length===5?s.phraseIds:legacy.phraseIds)];s.newPhraseIds=[...(Array.isArray(s.newPhraseIds)?s.newPhraseIds:s.phraseIds)];s.reviewPhraseIds=[...(s.reviewPhraseIds?.length===5?s.reviewPhraseIds:reviewLegacy?.phraseIds||[])];s.planVersion=sourceVersion;s.scenarioSnapshot=s.scenarioSnapshot||legacy;}
      result.migration={...(result.migration||{}),contentPlanUpdatedFrom:current.contentVersion,planMigrationBackupKey,archivedCompletions,migratedAt:new Date().toISOString()};rebuildProgress(result);
      try { writeTransactionally(V3_KEY,result,currentRaw); } catch { migrationBlockedMessage='Đã giữ bản sao lưu nhưng không thể lưu kế hoạch học mới. Dữ liệu cũ chưa bị thay thế. Hãy giải phóng dung lượng trình duyệt rồi tải lại ứng dụng.';return emptyStore(); }
      return result;
    }
    if(current&&Number(current.schemaVersion)>=5){migrationBlockedMessage=`Phiên bản dữ liệu ${current.contentVersion||current.schemaVersion} chưa có migration an toàn. Dữ liệu cũ vẫn được giữ nguyên; không ghi đè tiến độ.`;return emptyStore();}
    const engine = safeRead(PREVIOUS_ENGINE_KEY), v2 = safeRead(KEY), v1 = safeRead(OLD_KEY);
    if (engine || v2 || v1) {
      const backup = { createdAt:new Date().toISOString(), engine, v2, v1 };
      try { writeVerified(BACKUP_KEY,backup); } catch { migrationBlockedMessage='Không thể tạo và xác minh bản sao lưu trước khi chuyển dữ liệu cũ. Dữ liệu nguồn vẫn được giữ nguyên. Hãy giải phóng dung lượng trình duyệt rồi tải lại ứng dụng.';return emptyStore(); }
    }
    const fingerprints=window.TOMENG_V2_FINGERPRINTS||{};
    const newByEnglish=new Map(PHRASES.map(p=>[p.en.trim().toLocaleLowerCase('en-US'),p.id]));
    const unresolved=new Set();
    const remap=(id)=>{
      if(typeof id!=='string')return null;
      if(/^p\d{3}$/.test(id)&&Number(id.slice(1))<=150)return byId.has(id)?id:null;
      const oldEnglish=fingerprints[id];
      if(!oldEnglish){unresolved.add(id);return null;}
      const match=newByEnglish.get(oldEnglish.trim().toLocaleLowerCase('en-US'));
      if(!match)unresolved.add(id);
      return match||null;
    };
    const mapIds=(list)=>[...new Set((Array.isArray(list)?list:[]).map(remap).filter(Boolean))];
    const result=emptyStore();
    result.saved=mapIds([...(engine?.saved||[]),...(v2?.saved||[]),...(v1?.bookmarks||[])]);
    result.learned=mapIds([...(engine?.learned||[]),...(v2?.learned||[]),...(v1?.sessions||[]).flatMap(s=>s.learned||[])]);
    result.accent=engine?.accent||v2?.accent||v1?.accent||'en-US';
    for(const [oldId,review] of Object.entries(engine?.reviews||{})){
      const id=remap(oldId);if(id&&review&&typeof review==='object')result.reviews[id]=review;
    }
    for(const [oldId,edit] of Object.entries(engine?.contentEdits||{})){
      const id=remap(oldId);if(id&&edit&&typeof edit==='object')result.contentEdits[id]=edit;
    }
    const archivedCompletions={};
    for(const [lessonId,completion] of Object.entries(engine?.completions||{})){
      const lesson=lessonById.get(lessonId);
      if(lesson&&completion&&!completion.migrated){if(lesson.day<=30&&completion.date)result.completions[lessonId]={...completion,catalogCandidatePhraseIds:lessonCandidates(lesson),phraseIds:[...lesson.phraseIds],planVersion:CURRENT_PLAN_VERSION};else archivedCompletions[lessonId]={...completion,catalogCandidatePhraseIds:LEGACY_PLANS.at(-1)?.lessons.find((item)=>item.id===lessonId)?.phraseIds||[],phraseIds:LEGACY_PLANS.at(-1)?.lessons.find((item)=>item.id===lessonId)?.phraseIds||[],archivedReason:'legacy-lesson-plan-archived'};}
    }
    result.lastCompletedLessonId=newestCompletedId(result.completions);
    result.activityDates=[...new Set(Object.values(result.completions).map(x=>x.date).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x||'')))].sort();
    result.streak=streakForDates(result.activityDates);
    result.migration={fromPreviousEngine:!!engine,fromV2:!!v2,fromV1:!!v1,migratedAt:new Date().toISOString(),mappedSaved:result.saved.length,mappedLearned:result.learned.length,unresolvedIds:[...unresolved],preservedCompletedLessons:Object.keys(result.completions).length,archivedCompletions};result.introducedPhraseIds=introducedFromEvidence(result);
    try { writeTransactionally(V3_KEY,result,localStorage.getItem(V3_KEY)); } catch { migrationBlockedMessage='Đã tạo bản sao lưu nhưng không thể lưu dữ liệu đã chuyển đổi. Dữ liệu nguồn vẫn được giữ nguyên. Hãy giải phóng dung lượng trình duyệt rồi tải lại ứng dụng.';return emptyStore(); }
    return result;
  }
  function newestCompletedId(completions) { return Object.entries(completions||{}).filter(([,c])=>c&&!c.migrated).sort((a,b)=>String(b[1].completedAt||b[1].date||'').localeCompare(String(a[1].completedAt||a[1].date||''))||((b[1].day||0)-(a[1].day||0))).map(([id])=>id).find(id=>lessonById.has(id))||null; }
  function streakForDates(dates) {
    const set=new Set(dates),today=dateKey();
    let cursor=set.has(today)?today:shiftDate(today,-1),count=0;
    while(set.has(cursor)){count++;cursor=shiftDate(cursor,-1);}
    return count;
  }
  function learningDays() {
    const dates=[...(store.activityDates||[]),...(store.sessions||[]).map(s=>s?.date),...Object.values(store.completions||{}).map(c=>c?.date),...Object.values(store.migration?.archivedCompletions||{}).map(c=>c?.date)];
    const today=dateKey();
    return [...new Set(dates.filter(d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&d<=today&&shiftDate(d,0)===d))].sort();
  }
  function longestStreak(dates) {
    let best=0,run=0,previous='';
    for(const day of dates){run=previous&&shiftDate(previous,1)===day?run+1:1;best=Math.max(best,run);previous=day;}
    return best;
  }
  function rebuildProgress(result) { result.activityDates=[...new Set([...(result.activityDates||[]),...Object.values(result.completions||{}).map(c=>c?.date),...(result.sessions||[]).map(s=>s?.date)].filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d||'')))].sort();result.streak=streakForDates(result.activityDates);result.lastCompletedLessonId=newestCompletedId(result.completions)||result.lastCompletedLessonId||null;result.introducedPhraseIds=introducedFromEvidence(result);normaliseActiveSessionRoles(result.activeSession,result.introducedPhraseIds);return result; }
  let store = migrateStore();
  let lastSyncSnapshot = JSON.parse(JSON.stringify(store));
  let ui = { page:'home', category:META.categories[0]?.id||'all', subcategory:'all', query:'', rescueQuery:'', vocabularyQuery:'', vocabularyScope:'latest', selected:null, lessonId:null, stepIndex:0, revealed:false, listeningId:null, listeningHeard:false, listeningRevealed:false, listeningRequest:0, conversationIndex:0, speakingId:null, transcript:'', speechError:false, rescueIntent:'missed', familyId:null, patternView:false };
  function stampSyncChanges(modifiedAt) {
    const previous=lastSyncSnapshot||{},meta={...(store.syncMeta||{})};
    for(const field of ['saved','learned','speakingPracticed','selfReportedPractice']){
      const before=new Set(Array.isArray(previous[field])?previous[field]:[]),after=new Set(Array.isArray(store[field])?store[field]:[]),bucket={...(meta[field]||{})};
      for(const id of new Set([...before,...after]))if(before.has(id)!==after.has(id))bucket[id]={value:after.has(id),at:modifiedAt};
      meta[field]=bucket;
    }
    for(const field of ['reviews','completions','contentEdits','customVocabulary']){
      const prior=previous[field]||{};
      for(const [id,value] of Object.entries(store[field]||{})){
        if(JSON.stringify(value)!==JSON.stringify(prior[id])&&value&&typeof value==='object')store[field][id]={...value,syncModifiedAt:modifiedAt};
      }
    }
    store.syncMeta=meta;
  }
  function save() { try {
    const modifiedAt=new Date().toISOString();stampSyncChanges(modifiedAt);store.cloudUpdatedAt=modifiedAt;
    const serialized=JSON.stringify(store);localStorage.setItem(V3_KEY,serialized);
    if(localStorage.getItem(V3_KEY)!==serialized)throw new Error('Không xác minh được dữ liệu sau khi lưu.');
    lastSyncSnapshot=JSON.parse(serialized);persistenceWarning=false;
    if(typeof CustomEvent==='function'&&typeof window.dispatchEvent==='function'){try{window.dispatchEvent(new CustomEvent('tomeng:local-save',{detail:{updatedAt:modifiedAt}}));}catch{}}return true;
  } catch { persistenceWarning=true;toast('TIẾN ĐỘ CHƯA LƯU trên thiết bị. Hãy thử lưu lại hoặc tải backup trước khi đóng trang.');return false; } }
  function toast(message) { const el=$('#toast'); if(!el)return; el.textContent=message; el.classList.add('show'); clearTimeout(toast.timer); toast.timer=setTimeout(()=>el.classList.remove('show'),2600); }
  function introducedSet(){return new Set(store.introducedPhraseIds||[]);}
  function allRemainingPhraseIds(track=store.track){const introduced=introducedSet();return PHRASES.filter((phrase)=>!introduced.has(phrase.id)&&(track==='mixed'||(track==='everyday'?['everyday','reflex'].includes(phrase.categoryId):!['everyday','reflex'].includes(phrase.categoryId)))).map((phrase)=>phrase.id);}
  function hasSessionToday(){return Object.values(store.completions).some((completion)=>completion.date===dateKey())||store.sessions.some((session)=>session.date===dateKey());}
  function sourceSteps(){const map=new Map();for(const lesson of META.lessons)for(const step of lesson.steps||[])map.set(step.phraseId,step);return map;}
  const phraseSteps=sourceSteps();
  function snapshotScenario(lesson){return {scenarioId:lesson.scenarioId,scenarioTitle:lesson.scenarioTitle||lesson.title,scenarioGoal:lesson.scenarioGoal||lesson.title,difficulty:lesson.difficulty||'everyday',roleContext:lesson.roleContext||'',scenarioContext:lesson.scenarioContext||'',practicePrompt:lesson.practicePrompt||'',whyThesePhrases:lesson.whyThesePhrases||'',familyId:lesson.familyId||null,primaryCategoryId:lesson.primaryCategoryId,candidatePhraseIds:[...(lesson.candidatePhraseIds||lesson.newPhraseIds||[])],reusePhraseIds:[...(lesson.reusePhraseIds||lesson.reinforcementPhraseIds||[])],steps:(lesson.steps||[]).map((step)=>({...step}))};}
  function lessonCandidates(lesson){return [...new Set((Array.isArray(lesson?.candidatePhraseIds)?lesson.candidatePhraseIds:Array.isArray(lesson?.newPhraseIds)?lesson.newPhraseIds:lesson?.phraseIds||[]).filter((id)=>byId.has(id)))];}
  function lessonForNew() {
    sessionAllocationError='';
    if(hasSessionToday())return null;
    const introduced=introducedSet(),route=lessonsForTrack();
    for(const lesson of route){
      const candidates=lessonCandidates(lesson),remaining=candidates.filter((id)=>!introduced.has(id));
      if(!remaining.length)continue;
      const sameFamily=route.filter((item)=>item.familyId&&item.familyId===lesson.familyId);
      const currentOld=lesson.phraseIds.filter((id)=>introduced.has(id)&&!remaining.includes(id));
      const plannedOld=(lesson.reusePhraseIds||lesson.reinforcementPhraseIds||[]).filter((id)=>introduced.has(id));
      const familyOld=sameFamily.flatMap((item)=>item.phraseIds).filter((id)=>introduced.has(id));
      let oldPool=[...new Set([...currentOld,...plannedOld,...familyOld])].filter((id)=>!remaining.includes(id));
      const currentCandidates=new Set(candidates),familyRemaining=[...new Set(sameFamily.flatMap(lessonCandidates))].filter((id)=>!introduced.has(id)&&!currentCandidates.has(id));
      const maxNew=Math.min(5,remaining.length);
      const adaptivePressure=oldPool.filter((id)=>['again','hard'].includes(store.reviews[id]?.lastRating)||store.reviews[id]?.dueDate<=dateKey()).length;
      let newCount=!oldPool.length?maxNew:Math.min(maxNew,adaptivePressure>=2?2:adaptivePressure===1?4:3);
      let newIds=[],reinforcementIds=[],extraNewIds=[];
      const collectOld=(needed,usedPatterns,pool)=>{
        const chosen=[];
        for(const id of pool){const pattern=byId.get(id)?.patternId;if(!pattern||usedPatterns.has(pattern)||chosen.includes(id))continue;chosen.push(id);usedPatterns.add(pattern);if(chosen.length===needed)break;}
        return chosen;
      };
      while(true){
        newIds=[...remaining.slice(0,Math.min(newCount,maxNew)),...extraNewIds];
        const usedPatterns=new Set(newIds.map((id)=>byId.get(id)?.patternId).filter(Boolean));
        const score=(id)=>Number(store.reviews[id]?.lastRating==='again')*4+Number(store.reviews[id]?.lastRating==='hard')*3+Number(store.reviews[id]?.dueDate<=dateKey())*2;
        oldPool.sort((a,b)=>score(b)-score(a));
        reinforcementIds=collectOld(5-newIds.length,usedPatterns,oldPool);
        if(newIds.length+reinforcementIds.length===5)break;
        if(newCount<maxNew){newCount++;continue;}
        const nextFamilyNew=familyRemaining.find((id)=>!newIds.includes(id)&&!usedPatterns.has(byId.get(id)?.patternId));
        if(nextFamilyNew&&newIds.length<5){extraNewIds.push(nextFamilyNew);newCount++;continue;}
        reinforcementIds=collectOld(5-newIds.length,usedPatterns,oldPool.filter((id)=>!newIds.includes(id)));
        if(newIds.length+reinforcementIds.length===5)break;
        break;
      }
      if(newIds.length+reinforcementIds.length!==5)continue;
      const phraseIds=[...newIds,...reinforcementIds],newSet=new Set(newIds);
      const steps=phraseIds.map((id,index)=>{const source=lesson.steps.find((step)=>step.phraseId===id)||phraseSteps.get(id)||{};return {...source,phraseId:id,turn:index+1,kind:newSet.has(id)?'new':'reuse',cue:source.cue||byId.get(id)?.vi||'',intent:source.intent||byId.get(id)?.focus||byId.get(id)?.pattern||'Tiếp lời'};});
      if(new Set(phraseIds.map((id)=>byId.get(id)?.patternId)).size!==5)continue;
      return {...lesson,phraseIds,candidatePhraseIds:newIds,newPhraseIds:newIds,reusePhraseIds:reinforcementIds,reinforcementPhraseIds:reinforcementIds,newCount:newIds.length,steps};
    }
    // The adaptive SRS allocator can reject a scenario when its preferred REUSE pool
    // is too small or shares patterns. Fall back to the authored scenario family so
    // an unseen phrase cannot be stranded by a pool-selection edge case.
    for(const lesson of route){
      const candidates=lessonCandidates(lesson),family=lesson.familyId?route.filter(item=>item.familyId===lesson.familyId):[lesson];
      if(!candidates.some(id=>!introduced.has(id)))continue;
      const newIds=[],reuseIds=[],usedPatterns=new Set();
      const add=(id,role)=>{const phrase=byId.get(id),pattern=phrase?.patternId;if(!phrase||!pattern||usedPatterns.has(pattern)||newIds.includes(id)||reuseIds.includes(id)||newIds.length+reuseIds.length>=5)return false;usedPatterns.add(pattern);(role==='new'?newIds:reuseIds).push(id);return true;};
      for(const id of [...new Set(family.flatMap(lessonCandidates))])if(!introduced.has(id))add(id,'new');
      const reusePool=[...new Set(family.flatMap(item=>[...(item.phraseIds||[]),...(item.reusePhraseIds||item.reinforcementPhraseIds||[])]))].filter(id=>introduced.has(id));
      for(const id of reusePool)add(id,'reuse');
      if(newIds.length<5){
        const familyIds=[...new Set(family.flatMap(item=>[...(item.phraseIds||[]),...lessonCandidates(item)]))];
        for(const id of familyIds)if(!introduced.has(id))add(id,'new');
      }
      if(newIds.length+reuseIds.length!==5||!newIds.length)continue;
      const phraseIds=[...newIds,...reuseIds],newSet=new Set(newIds),steps=phraseIds.map((id,index)=>{const source=family.flatMap(item=>item.steps||[]).find(step=>step.phraseId===id)||phraseSteps.get(id)||{};return {...source,phraseId:id,turn:index+1,kind:newSet.has(id)?'new':'reuse',cue:source.cue||byId.get(id)?.vi||'',intent:source.intent||byId.get(id)?.focus||byId.get(id)?.pattern||'Tiếp lời'};});
      return {...lesson,phraseIds,candidatePhraseIds:newIds,newPhraseIds:newIds,reusePhraseIds:reuseIds,reinforcementPhraseIds:reuseIds,newCount:newIds.length,steps};
    }
    const unseen=allRemainingPhraseIds();
    if(unseen.length)sessionAllocationError=`Còn ${unseen.length} cụm mới nhưng chưa ghép được thành tình huống hợp lệ trong track này. Hãy chuyển Mixed để thử các nhóm tình huống còn lại.`;
    return null;
  }
    function lessonsForTrack(){return META.lessons.filter(l=>store.track==='mixed'||(store.track==='everyday'?l.primaryCategoryId==='everyday'||l.primaryCategoryId==='reflex':l.primaryCategoryId!=='everyday'&&l.primaryCategoryId!=='reflex'));}
  function validSessionPhraseSnapshot(ids){return Array.isArray(ids)&&ids.length>=1&&ids.length<=7&&new Set(ids).size===ids.length&&ids.every(id=>byId.has(id));}
  function actualSessionSnapshot(session){if(validSessionPhraseSnapshot(session?.practicedPhraseIds))return session.practicedPhraseIds;if(validSessionPhraseSnapshot(session?.phraseIds))return session.phraseIds;return null;}
  function compareRecentEvents(a,b){return String(b.completedAt||b.date||'').localeCompare(String(a.completedAt||a.date||''))||(Number(b.sessionSequence)||0)-(Number(a.sessionSequence)||0)||Number(b.snapshotSource==='session')-Number(a.snapshotSource==='session')||(Number(b.eventOrder)||0)-(Number(a.eventOrder)||0);}
  function mostRecentCompleted() {
    const sessions=(store.sessions||[]).map((item,index)=>{const snapshot=actualSessionSnapshot(item);return {...item,lessonId:item.lessonId,phraseIds:snapshot||[],completedAt:item.completedAt||item.date,sessionSequence:Number(item.sessionSequence)||index+1,eventOrder:index,snapshotSource:'session'};}).filter(item=>item.lessonId&&validSessionPhraseSnapshot(item.phraseIds));
    const allCompletions=[...Object.entries(store.completions||{}),...Object.entries(store.migration?.archivedCompletions||{})];
    const explicitCompletions=allCompletions.map(([id,item],index)=>({ ...item,lessonId:item.lessonId||id,phraseIds:Array.isArray(item.practicedPhraseIds)?item.practicedPhraseIds:[],completedAt:item.completedAt||item.date,sessionSequence:Number(item.sessionSequence)||0,eventOrder:index,snapshotSource:'completion-practice'})).filter(item=>item.lessonId&&validSessionPhraseSnapshot(item.phraseIds));
    const actualSnapshots=[...sessions,...explicitCompletions];
    if(actualSnapshots.length)return actualSnapshots.sort(compareRecentEvents)[0];
    const legacyFallbacks=allCompletions.map(([id,item],index)=>{const snapshot=item.catalogCandidatePhraseIds||item.phraseIds;return {...item,lessonId:item.lessonId||id,phraseIds:Array.isArray(snapshot)?snapshot:[],completedAt:item.completedAt||item.date,eventOrder:index,snapshotSource:'legacy-completion-fallback'};});
    return legacyFallbacks.filter(item=>item.lessonId&&validSessionPhraseSnapshot(item.phraseIds)).sort(compareRecentEvents)[0]||null;
  }
  function ensureSession() {
    if (store.activeSession && lessonById.has(store.activeSession.lessonId) && (store.activeSession.mode==='mastery'||!store.completions[store.activeSession.lessonId])) return store.activeSession;
    if (store.activeSession) store.activeSession=null;
    const lesson = lessonForNew();
    if (!lesson) return null;
    const prev=mostRecentCompleted(),reuse=[...(lesson.reusePhraseIds||lesson.reinforcementPhraseIds||[])],reviewPhraseIds=prev?prev.phraseIds.filter((id)=>!lesson.phraseIds.includes(id)).slice(0,5):[];
    store.activeSession = { lessonId:lesson.id, phraseIds:[...lesson.phraseIds], candidatePhraseIds:[...(lesson.candidatePhraseIds||lesson.newPhraseIds||[])], newPhraseIds:[...(lesson.newPhraseIds||lesson.phraseIds)], reusePhraseIds:reuse, reinforcementPhraseIds:reuse, scenarioSnapshot:snapshotScenario(lesson), scenarioId:lesson.scenarioId, reviewPhraseIds, reviewSnapshotSource:prev?.snapshotSource||null, planVersion:CURRENT_PLAN_VERSION, phase:reviewPhraseIds.length?'review':'learn', reviewLessonId:prev?.lessonId || null, reviewIndex:0, reviewDone:[], learnIndex:0, learnedViewed:[], recallIndex:0, recallRevealed:false, recallDone:[], applicationPracticed:false, startedAt:new Date().toISOString() };
    save(); return store.activeSession;
  }
  function ensureMasterySession(){
    if(store.introducedPhraseIds.length<PHRASES.length||hasSessionToday())return null;
    if(store.activeSession?.mode==='mastery')return store.activeSession;
    const introduced=introducedSet(),today=dateKey(),dueIds=Object.keys(store.reviews).filter((id)=>introduced.has(id)&&store.reviews[id]?.dueDate<=today).sort((a,b)=>Number(store.reviews[b]?.lastRating==='again')-Number(store.reviews[a]?.lastRating==='again')||Number(store.reviews[b]?.lastRating==='hard')-Number(store.reviews[a]?.lastRating==='hard')||String(store.reviews[a]?.dueDate).localeCompare(String(store.reviews[b]?.dueDate)));
    const due=new Set(dueIds),weak=new Set(Object.entries(store.reviews).filter(([id,review])=>introduced.has(id)&&['again','hard'].includes(review?.lastRating)).map(([id])=>id));
    const candidates=META.lessons.filter((lesson)=>lessonCandidates(lesson).every((id)=>introduced.has(id))).map((lesson,index)=>({lesson,index,score:lesson.phraseIds.reduce((sum,id)=>sum+(due.has(id)?8:0)+(weak.has(id)?3:0),0)}));
    if(!candidates.length)return null;
    const lastFamily=store.sessions.slice().sort((a,b)=>String(b.completedAt||b.date||'').localeCompare(String(a.completedAt||a.date||'')))[0]?.scenarioId;
    candidates.sort((a,b)=>b.score-a.score||Number(a.lesson.familyId===lastFamily)-Number(b.lesson.familyId===lastFamily)||((a.index-(store.masteryCursor||0)+META.lessons.length)%META.lessons.length)-((b.index-(store.masteryCursor||0)+META.lessons.length)%META.lessons.length));
    const lesson=candidates[0].lesson,selected=[...lesson.phraseIds],familyIds=new Set(META.lessons.filter((item)=>item.familyId===lesson.familyId).flatMap((item)=>item.phraseIds));
    for(const id of dueIds){if(selected.length>=7)break;if(familyIds.has(id)&&!selected.includes(id))selected.push(id);}
    for(const [id,review] of Object.entries(store.reviews).filter(([id,review])=>weak.has(id)&&familyIds.has(id)).sort((a,b)=>Number(b[1].lastRating==='again')-Number(a[1].lastRating==='again'))){if(selected.length>=7)break;if(introduced.has(id)&&!selected.includes(id))selected.push(id);}
    store.activeSession={mode:'mastery',lessonId:lesson.id,phraseIds:selected,candidatePhraseIds:[],newPhraseIds:[],reusePhraseIds:[...selected],reinforcementPhraseIds:[...selected],scenarioSnapshot:{...snapshotScenario(lesson),scenarioTitle:`Mastery · ${lesson.scenarioTitle||lesson.title}`,scenarioGoal:'Đưa các cụm đã học trở lại một tình huống thực tế; ưu tiên câu đến lịch hoặc còn yếu.',practicePrompt:'Nói lại mạch hội thoại bằng những cụm đã học. Tự đổi chi tiết cho đúng tình huống của bạn.'},scenarioId:lesson.familyId||lesson.scenarioId,planVersion:CURRENT_PLAN_VERSION,phase:'mastery',masteryIndex:0,masteryRevealed:false,masteryDone:[],applicationPracticed:false,startedAt:new Date().toISOString()};save();return store.activeSession;
  }
  function activeLesson() { const session=store.activeSession,base=lessonById.get(session?.lessonId);return base&&session?{...base,...(session.scenarioSnapshot||{}),id:base.id,day:base.day,phraseIds:session.phraseIds||base.phraseIds,steps:session.scenarioSnapshot?.steps||base.steps||[]}:lessonForNew(); }
  function phraseIdsForSession(lesson=activeLesson()) { const s=store.activeSession;return s?.lessonId===lesson?.id&&Array.isArray(s.phraseIds)?s.phraseIds:(lesson?.phraseIds||[]); }
  function phraseList(lesson) { return phraseIdsForSession(lesson).map((id)=>byId.get(id)).filter(Boolean); }
  function nextInterval(record, rating) {
    if (rating==='again') return 1;
    if (rating==='hard') return Math.max(1,Math.round((record.interval || 1)*1.2));
    if (rating==='easy') return Math.min(60,Math.max(3,Math.round((record.interval || 1)*(record.repetitions<2?3:2.5))));
    const seq=[1,3,7,14,30]; return seq[Math.min(record.repetitions || 0,seq.length-1)] || Math.min(60,(record.interval||30)*2);
  }
  function ratePhrase(id, rating) {
    const today=dateKey(); const prior=store.reviews[id] || { repetitions:0, interval:0, ease:2.5, dueDate:today, lastReviewed:null };
    const interval=nextInterval(prior,rating);
    store.reviews[id]={ repetitions:rating==='again'?0:(prior.repetitions||0)+1, interval, ease:Math.max(1.3,Math.min(3.2,(prior.ease||2.5)+(rating==='easy'?.15:rating==='hard'?-.15:rating==='again'?-.25:0))), dueDate:shiftDate(today,interval), lastReviewed:today, lastRating:rating };
  }
  function finishSession() {
    const session=store.activeSession,lesson=activeLesson(); if(!session||!lesson)return;
    const mastery=session.mode==='mastery';
    if(mastery?session.masteryDone?.length!==session.phraseIds.length||!session.applicationPracticed:session.recallDone.length!==5||session.learnedViewed.length!==5||!session.applicationPracticed||(session.reviewLessonId&&session.reviewDone.length!==session.reviewPhraseIds.length))return;
    const today=dateKey();if(hasSessionToday())return;
    const baseLesson=lessonById.get(session.lessonId)||lesson;
    const sessionPhraseIds=[...phraseIdsForSession(lesson)],newPhraseIds=mastery?[]:[...new Set((session.newPhraseIds||[]).filter((id)=>byId.has(id)&&!store.introducedPhraseIds.includes(id)))];
    const resumedLegacySession=!mastery&&session.planVersion!==CURRENT_PLAN_VERSION;
    if(!mastery&&!newPhraseIds.length&&!resumedLegacySession)return;
    const currentPlanSession=session.planVersion===CURRENT_PLAN_VERSION;
    if(!mastery){
      store.introducedPhraseIds=[...new Set([...store.introducedPhraseIds,...newPhraseIds])];
      const allCandidatesIntroduced=lessonCandidates(baseLesson).every((id)=>store.introducedPhraseIds.includes(id));
      const completedAt=new Date().toISOString(),sessionSequence=store.sessions.reduce((max,item,index)=>Math.max(max,Number(item.sessionSequence)||index+1),0)+1,catalogCandidatePhraseIds=lessonCandidates(baseLesson);
      const completion={lessonId:lesson.id,day:lesson.day,catalogCandidatePhraseIds,practicedPhraseIds:sessionPhraseIds,newPhraseIds:catalogCandidatePhraseIds,planVersion:CURRENT_PLAN_VERSION,scenarioId:lesson.scenarioId||lesson.familyId,completedAt,date:today,sessionSequence};
      if(currentPlanSession&&allCandidatesIntroduced)store.completions[lesson.id]=completion;
      else if(!currentPlanSession)store.migration={...(store.migration||{}),archivedCompletions:{...(store.migration?.archivedCompletions||{}),[lesson.id]:{...completion,catalogCandidatePhraseIds,practicedPhraseIds:sessionPhraseIds,newPhraseIds,archivedReason:'completed-preserved-legacy-session'}}};
      session._completionEvent={completedAt,sessionSequence};
    }
    const reusePhraseIds=[...(session.reusePhraseIds||session.reinforcementPhraseIds||[])];
    const completedAt=session._completionEvent?.completedAt||new Date().toISOString(),sessionSequence=session._completionEvent?.sessionSequence||store.sessions.reduce((max,item,index)=>Math.max(max,Number(item.sessionSequence)||index+1),0)+1;
    store.sessions.push({lessonId:lesson.id,date:today,completedAt,sessionSequence,phraseIds:sessionPhraseIds,practicedPhraseIds:sessionPhraseIds,catalogCandidatePhraseIds:lessonCandidates(baseLesson),candidatePhraseIds:[...(session.candidatePhraseIds||[])],newPhraseIds,reusePhraseIds,reinforcementPhraseIds:reusePhraseIds,introducedCount:newPhraseIds.length,scenarioSnapshot:session.scenarioSnapshot||snapshotScenario(lesson),familyId:lesson.familyId||null,planVersion:session.planVersion||CURRENT_PLAN_VERSION,scenarioId:lesson.scenarioId||lesson.familyId,applicationPracticed:true,mastery,reviewed:session.reviewDone?.length||0,newPhrases:newPhraseIds.length});
    store.activityDates=[...new Set([...store.activityDates,today])].sort();
    store.streak=streakForDates(store.activityDates);
    if(!mastery&&currentPlanSession&&store.completions[lesson.id])store.lastCompletedLessonId=lesson.id;else if(mastery)store.masteryCursor=(lesson.day||0)%META.lessons.length;store.activeSession=null;const persisted=save();
    ui.page='home'; if(persisted)toast(mastery?'Mastery drill hoàn tất. Tiến độ 1.200 cụm mới được giữ nguyên.':store.introducedPhraseIds.length===PHRASES.length?'Hoàn tất 1.200 cụm mới. Từ ngày mai: Mastery Mode.':'Tình huống đã hoàn tất. Hẹn gặp lại ở phiên tiếp theo.');else toast('Phiên học đã xong trong bộ nhớ tạm nhưng chưa lưu trên thiết bị. Hãy thử lưu lại hoặc tải backup.');
  }
    function isSaved(id) { return store.saved.includes(id); }
  function catById(id) { return META.categories.find((c)=>c.id===id); }
  function categoryFor(p) { return catById(p.categoryId); }
  function phrasesFor(categoryId='all', subcategoryId='all') { return PHRASES.filter((p)=>(categoryId==='all'||p.categoryId===categoryId)&&(subcategoryId==='all'||p.subCategoryId===subcategoryId)); }
  function shown(p) { return p ? {...p,...(store.contentEdits[p.id]||{})} : p; }
  function textFor(p) { p=shown(p);return [p.en,p.vi,p.topic,p.focus,p.context,p.follow,p.pattern,p.memoryTip,p.categoryId,p.subCategoryId,categoryFor(p)?.name,subById.get(p.subCategoryId)?.name,JSON.stringify(p.tags||[])].join(' ').normalize('NFC').toLocaleLowerCase('vi'); }
  function navButton(page,name,label) { return `<button class="rail-btn ${ui.page===page?'active':''}" data-page="${page}" aria-label="${label}" aria-current="${ui.page===page?'page':'false'}">${icon(name)}<span>${label}</span></button>`; }
  function mobileNav() { const items=[['home','home','Hôm nay'],['library','book','Sổ tay'],['rescue','lifebuoy','Cứu nguy'],['due','clock','Ôn thêm'],['more','spark','Thêm']]; return `<nav class="mobile-nav" aria-label="Điều hướng di động">${items.map(([p,i,l])=>`<button class="${ui.page===p?'active':''}" data-page="${p}">${icon(i)}<span>${l}</span></button>`).join('')}</nav>`; }
  function shell(content) {
    const saveNotice=persistenceWarning?`<section class="save-warning" role="alert"><div><b>Tiến độ chưa lưu trên thiết bị</b><p>Giữ trang đang mở. Hãy giải phóng dung lượng rồi thử lưu lại, hoặc tải backup tạm để bảo toàn tiến độ.</p></div><div class="save-warning-actions"><button class="btn btn-dark" data-action="retry-save">Thử lưu lại</button><button class="btn btn-ghost" data-action="export-pending">Tải backup tạm</button></div></section>`:'';
    return `<aside class="rail"><div class="brand-lockup"><button class="brand-mark" data-page="home" aria-label="TomEng"><img src="logo-tomeng.png" alt=""></button><small class="app-version rail-version" data-app-version="${APP_VERSION}" aria-label="Phiên bản v${APP_VERSION}">v${APP_VERSION}</small></div><nav class="rail-nav" aria-label="Điều hướng chính">${navButton('home','home','Hôm nay')}${navButton('library','book','Sổ tay')}${navButton('grammar','bulb','Mẹo nhanh')}${navButton('rescue','lifebuoy','Cứu nguy')}${navButton('practice','play','Speaking')}${navButton('learned','check','Đã học')}${navButton('vocabulary','book','Kho từ')}${navButton('due','clock','Ôn thêm')}${navButton('saved','bookmark','Đã lưu')}${navButton('progress','chart','Tiến độ')}</nav><div class="rail-bottom"><button class="rail-btn" data-action="backup" aria-label="Sao lưu dữ liệu">${icon('copy')}<span>Sao lưu</span></button></div></aside><main class="main"><header class="topbar"><div class="brand-word" aria-label="TomEng phiên bản v${APP_VERSION}"><span class="brand-name">TomEng</span><small class="app-version mobile-version" data-app-version="${APP_VERSION}" aria-label="Phiên bản v${APP_VERSION}">v${APP_VERSION}</small></div><label class="search">${icon('search')}<input id="global-search" type="search" value="${esc(ui.query)}" placeholder="Tìm câu, tình huống, pattern..." aria-label="Tìm trong sổ tay"></label><div class="top-actions"><span class="date-label">${new Intl.DateTimeFormat('vi-VN',{weekday:'short',day:'2-digit',month:'2-digit'}).format(new Date())}</span><button class="icon-btn sync-trigger" type="button" data-sync-action="open" aria-label="Đồng bộ dữ liệu" title="Đồng bộ dữ liệu"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 18a4.5 4.5 0 0 1 .1-9A6 6 0 0 1 18.5 11 3.5 3.5 0 0 1 18 18H7Z"/><path d="m9 14 3-3 3 3"/></svg></button><button class="icon-btn" data-action="random" aria-label="Câu ngẫu nhiên">${icon('spark')}</button></div></header>${saveNotice}<div class="content">${content}</div></main><aside class="right-panel"><div class="right-brand"><div><b>TomEng</b><small>workplace phrase notebook</small></div><button class="icon-btn" data-action="backup" aria-label="Sao lưu">${icon('copy')}</button></div>${rightPanel()}</aside>${mobileNav()}`;
  }
  function completedSessionCount(){const keys=new Set(store.sessions.map((item)=>`${item.lessonId}|${item.date}`));for(const [id,item] of [...Object.entries(store.completions||{}),...Object.entries(store.migration?.archivedCompletions||{})])if(item&&!item.migrated){const key=`${item.lessonId||id}|${item.date||''}`;if(!keys.has(key))keys.add(key);}return keys.size;}
  function streakCalendar() {
    const today=dateKey(),dates=learningDays(),done=new Set(dates),current=streakForDates(dates),best=longestStreak(dates),todayDone=done.has(today);
    const now=new Date(),start=new Date(now.getFullYear(),now.getMonth(),now.getDate()-now.getDay(),12);
    const days=Array.from({length:7},(_,i)=>{const d=new Date(start);d.setDate(start.getDate()+i);const key=dateKey(d),completed=done.has(key),isToday=key===today;return `<div class="day ${completed?'completed':''} ${isToday?'today':''}" aria-label="${['Chủ nhật','Thứ hai','Thứ ba','Thứ tư','Thứ năm','Thứ sáu','Thứ bảy'][i]} ${d.getDate()}/${d.getMonth()+1}: ${completed?'đã hoàn tất buổi học':isToday?'chưa học hôm nay':'chưa hoàn tất buổi học'}"><b>${['CN','T2','T3','T4','T5','T6','T7'][i]}</b><span>${d.getDate()}</span><i aria-hidden="true">${completed?'✓':''}</i></div>`;}).join('');
    return `<section class="schedule" aria-label="Chuỗi ngày học"><div class="schedule-title"><h3>Nhịp học tuần này</h3><span class="eyebrow">${current} ngày liên tiếp</span></div><div class="streak-summary"><strong>${current}</strong><span>ngày đang giữ chuỗi<small>Kỷ lục ${best} ngày</small></span></div><div class="week">${days}</div><p class="streak-message">${todayDone?'Hôm nay đã hoàn thành. Hẹn anh ngày mai!':current?'Hoàn thành một buổi hôm nay để nối dài chuỗi.':'Hoàn thành một buổi hôm nay để bắt đầu chuỗi mới.'}</p></section>`;
  }
  function rightPanel() { const done=completedSessionCount();return `${streakCalendar()}<section class="notes"><h3>Ghi chú bên lề</h3><div class="note-item"><div></div><div><b>Nhớ theo tình huống</b><p>Hình dung người đang nói với mình, rồi đáp lại bằng cả cụm.</p></div></div><div class="note-item"><div></div><div><b>Đã học mới</b><p>${store.introducedPhraseIds.length} / ${PHRASES.length} cụm · ${done} buổi hoàn tất.</p></div></div><div class="note-tools"><button class="btn btn-ghost" data-action="export">Tải bản sao lưu</button><button class="btn btn-ghost" data-action="refresh">Kiểm tra bản mới</button><label class="btn btn-ghost">Khôi phục<input id="import-file" type="file" accept="application/json" hidden></label></div></section>`; }
  function homePage() {
    const remainingGlobal=PHRASES.length-store.introducedPhraseIds.length,trackRemaining=allRemainingPhraseIds().length,mastery=remainingGlobal===0;
    const session=mastery?ensureMasterySession():ensureSession(),lesson=session?activeLesson():null;
    const allocationError=!session&&!mastery&&!hasSessionToday()&&trackRemaining>0?sessionAllocationError:'';
    const completed=completedSessionCount();
    const archived=Object.keys(store.migration?.archivedCompletions||{}).length;
    const due=Object.values(store.reviews).filter((record)=>record.dueDate<=dateKey()).length,progress=Math.min(100,Math.round(store.introducedPhraseIds.length/PHRASES.length*100));
    const trackLabel=store.track==='everyday'?'Everyday':store.track==='workplace'?'Workplace':'Mixed';
    const mainAction=session?'continue':mastery&&!hasSessionToday()?'continue':mastery||hasSessionToday()?'due':allocationError?'allocation-error':trackRemaining===0?'track-mixed':'due';
    const mainLabel=session?(mastery?'Bắt đầu Mastery drill':`Mở trang ${String(lesson.day).padStart(3,'0')}`):mastery?hasSessionToday()?'Ôn thêm hôm nay đã xong':'Vào Mastery Mode':trackRemaining===0?'Chuyển Mixed để học tiếp':allocationError?'Thử xếp lại tình huống':'Hôm nay đã xong';
    return `<section class="hero"><div><div class="eyebrow">Sổ tay phản xạ · ${PHRASES.length} câu dùng thật</div><h1 class="display">Nói đúng câu,<br><em>đúng lúc.</em></h1><p class="subcopy">Luyện nói ngắn gọn cho Meeting, UI/UX, BA, Developer và những cuộc trò chuyện thường ngày.</p><div class="hero-actions"><button class="btn btn-dark" ${mainAction==='track-mixed'?'data-track="mixed"':mainAction==='due'?'data-page="due"':'data-action="continue"'}>${esc(mainLabel)} ${icon('arrow')}</button><button class="btn" data-page="rescue">Tình huống này nói sao?</button></div><div class="today-status"><span>Đã học mới</span><b>${store.introducedPhraseIds.length} / ${PHRASES.length} cụm</b></div><div class="progress-track wide"><i style="width:${progress}%"></i></div><small class="progress-caption">${completed} buổi đã hoàn tất · còn ${remainingGlobal} cụm chưa được giới thiệu${archived?` · ${archived} bài lịch sử cũ được lưu riêng`:''}</small><p class="step-hint">Chỉ ID mới được giới thiệu trong buổi hoàn tất mới tăng tiến độ; câu ôn, bookmark và xem câu không cộng vào số này. <button class="text-btn" data-page="vocabulary">Ôn từ vừa học →</button></p></div><div class="notebook-stack" aria-hidden="true"><div class="book back"></div><div class="book mid"></div><div class="book front"><div class="edition">TomEng · field notes</div><h3>Useful English<br>for real work.</h3><p>Meeting · Product · Everyday</p><div class="book-no">${lesson?String(lesson.day).padStart(3,'0'):mastery?'✓':''}</div></div></div></section><div class="mobile-streak">${streakCalendar()}</div><section class="track-picker"><button class="filter ${store.track==='everyday'?'active':''}" data-track="everyday">Everyday English</button><button class="filter ${store.track==='workplace'?'active':''}" data-track="workplace">Workplace English</button><button class="filter ${store.track==='mixed'?'active':''}" data-track="mixed">Mixed Learning</button><button class="btn" data-page="listening">Listening Drill</button><button class="btn" data-page="conversation">Hội thoại</button><button class="btn" data-page="practice">Speaking</button></section><div class="section-head"><div><h2>Chọn một ngăn sổ</h2><p>Mỗi ngăn là một bối cảnh giao tiếp khác nhau.</p></div><button class="text-btn" data-page="library">Mở toàn bộ →</button></div><section class="category-grid">${META.categories.map((c,i)=>`<button class="category-card ${categoryStyles[i%categoryStyles.length]}" data-category="${c.id}"><div class="number">${String(i+1).padStart(2,'0')}</div><h3>${esc(c.name)}</h3><p>${esc(c.description)}</p><span class="cat-count">${c.count} câu</span><span class="arrow">${icon('arrow')}</span></button>`).join('')}</section><section class="quick-stats"><button class="quick-stat-link" data-page="learned" aria-label="Xem các cụm đã học"><b>${store.introducedPhraseIds.length}</b><span>cụm đã học · xem lại →</span></button><div><b>${due}</b><span>cụm đến lịch ôn</span></div><div><b>${store.streak}</b><span>ngày liên tiếp</span></div></section>${due?`<section class="due-callout"><span>${due} cụm đến lịch · ôn tự chọn, tối đa 7 mỗi lượt</span><button class="btn btn-ghost" data-page="due">Ôn 3–7 câu →</button></section>`:''}${lesson?`<div class="section-head"><div><h2>${session.mode==='mastery'?'Mastery Mode':`Tình huống ${String(lesson.day).padStart(3,'0')}`}</h2><p>${esc(lesson.scenarioTitle||lesson.title)}</p></div><span>${session.mode==='mastery'?'Luyện gọi lại theo tình huống':session.phase==='review'?'Ôn trước · luyện sau':'Tình huống hôm nay'}</span></div><section class="today-strip scenario-today"><div class="strip-index">${String(lesson.day).padStart(3,'0')}</div><div class="strip-copy"><b>${esc(lesson.scenarioTitle||lesson.title)}</b><span>${esc(lesson.scenarioGoal||lesson.title)} ${session.mode==='mastery'?'Ôn cụm đến lịch và câu còn yếu, rồi vận dụng.':session.phase==='review'?'Ôn '+session.reviewPhraseIds.length+' câu không trùng với tình huống hôm nay, sau đó luyện đủ 5 câu.':'Buổi học có 5 câu: '+(session.newPhraseIds||[]).length+' mới · '+(session.reusePhraseIds||session.reinforcementPhraseIds||[]).length+' đã học. Luyện 5 → Recall 5 → áp dụng.'}</span><small>${esc(lesson.roleContext||'')}</small></div><button class="btn btn-coral" data-action="continue">Tiếp tục ${icon('arrow')}</button></section>`:`<section class="maintenance"><h2>${mastery?'Đã học mới đủ 1.200 cụm.':trackRemaining===0?`Đã học hết cụm mới trong ${trackLabel}.`:allocationError?'Chưa ghép được tình huống':'Hôm nay đã học xong.'}</h2><p>${mastery?hasSessionToday()?'Hôm nay đã hoàn thành phiên Mastery. Cụm mới không bị reset.':'Từ đây luyện lại theo tình huống, ưu tiên cụm đến lịch và cụm còn yếu.':trackRemaining===0?`Còn ${remainingGlobal} cụm mới ở các track khác. Chuyển Mixed để tiếp tục và không học lại cụm đã giới thiệu.`:allocationError?esc(allocationError):'Ngày mai học tình huống mới. Bạn có thể ôn SRS tự chọn hoặc luyện nói.'}</p>${mastery?hasSessionToday()?'<button class="btn btn-coral" data-page="due">Ôn thêm tự chọn</button>':'<button class="btn btn-coral" data-action="continue">Mở Mastery Mode</button>':trackRemaining===0?'<button class="btn btn-coral" data-track="mixed">Chuyển Mixed để học tiếp</button>':allocationError?'<button class="btn btn-coral" data-action="continue">Thử lại</button>':'<button class="btn btn-coral" data-page="due">Ôn thêm</button>'}</section>`}`;
  }
  function phraseCard(source) { const p=shown(source); return `<article class="phrase-card" data-open="${p.id}" tabindex="0"><button class="card-save ${isSaved(p.id)?'on':''}" data-action="save" data-id="${p.id}" aria-label="${isSaved(p.id)?'Bỏ lưu':'Lưu'} câu ${esc(p.en)}">${icon('bookmark')}</button><h3>${esc(p.en)}</h3>${phraseUsageNote(p)}<p>${esc(p.vi)}</p><small>${esc(p.context)}</small></article>`; }
  function libraryPage() {
    if(ui.category==='all'&&!ui.query.trim()){ui.category=META.categories[0]?.id||'all';ui.subcategory='all';}
    let list=phrasesFor(ui.category,ui.subcategory), q=ui.query.trim().normalize('NFC').toLocaleLowerCase('vi'); if(q)list=list.filter((p)=>textFor(p).includes(q));
    const visible=list.slice(0,ui.libraryLimit||60);
    const categories=META.categories;
    const subs=ui.category==='all'?META.subcategories:META.subcategories.filter((s)=>s.categoryId===ui.category);
    const selected=catById(ui.category); const title=ui.query?`Kết quả tìm kiếm`:(selected?.name||'Toàn bộ sổ tay');
    const families=ui.patternView?[...new Map(list.map((p)=>[p.patternId,p])).values()]:null;
    const subcategoryGroups=categories.map((category)=>({category,items:subs.filter((sub)=>sub.categoryId===category.id)})).filter((group)=>group.items.length);
    const subcategorySections=subcategoryGroups.map(({category,items})=>`<section class="subcategory-group" aria-labelledby="subcategory-${category.id}"><h4 id="subcategory-${category.id}">${esc(category.name)}</h4><div class="subcategory-chips">${items.map((sub)=>`<button type="button" class="subcategory-chip ${ui.subcategory===sub.id?'selected':''}" data-subfilter="${sub.id}" aria-pressed="${ui.subcategory===sub.id}">${esc(sub.name)}<span>${sub.count}</span></button>`).join('')}</div></section>`).join('');
    const resultCount=ui.patternView?families.length:list.length;
    return `<header class="page-head"><div class="eyebrow">${PHRASES.length} câu · ${META.lessons.length} trang · ${META.categories.length} chuyên mục</div><h1>${title}</h1><p class="subcopy">Tìm theo tiếng Anh, tiếng Việt, tình huống, mẹo nhớ, tag hoặc khung câu.</p></header><section class="category-filter" aria-labelledby="category-filter-title"><h2 class="filter-section-title" id="category-filter-title">Danh mục</h2><nav class="category-tabs" aria-label="Danh mục chính">${categories.map((category)=>`<button type="button" class="category-tab ${ui.category===category.id?'selected':''}" data-filter="${category.id}" aria-current="${ui.category===category.id?'page':'false'}"><span>${esc(category.name)}</span><small>${category.count}</small></button>`).join('')}</nav></section>${ui.category==='all'?'':`<section class="subcategory-panel" aria-labelledby="subcategory-panel-title"><div class="subcategory-heading"><div><h2 class="filter-section-title" id="subcategory-panel-title">Nhóm nhỏ</h2><p>${ui.category==='all'?'Đang xem nhóm của tất cả danh mục':'Nhóm thuộc '+esc(selected?.name||'danh mục đã chọn')}</p></div><span>${subs.length} nhóm</span></div><button type="button" class="subcategory-reset ${ui.subcategory==='all'?'selected':''}" data-subfilter="all" aria-pressed="${ui.subcategory==='all'}">Tất cả nhóm nhỏ</button><div class="subcategory-groups">${subcategorySections}</div></section>`}<section class="library-results-toolbar" aria-label="Kết quả và chế độ hiển thị"><div class="library-result-count" aria-live="polite"><strong>${resultCount.toLocaleString('vi-VN')}</strong> ${ui.patternView?'khung câu':'cụm từ'}</div><div class="view-mode"><span class="control-label">Hiển thị</span><div class="view-switch" role="group" aria-label="Chế độ xem nội dung"><button type="button" data-view-mode="phrases" aria-pressed="${!ui.patternView}">Câu cụ thể</button><button type="button" data-view-mode="patterns" aria-pressed="${ui.patternView}">Khung câu</button></div></div></section>${ui.patternView?`<section class="pattern-grid">${families.slice(0,ui.libraryLimit||60).map((p)=>`<button class="pattern-card" data-family="${esc(p.patternId)}"><h3>${esc(p.pattern)}</h3><p>${esc(p.memoryTip)}</p><small>${PHRASES.filter((x)=>x.patternId===p.patternId).length} ngữ cảnh · chạm để xem biến thể</small></button>`).join('')}</section>${families.length>(ui.libraryLimit||60)?`<div class="load-more-wrap"><button class="btn" data-action="library-more">Tải thêm 60 · còn ${families.length-(ui.libraryLimit||60)}</button></div>`:''}`:`<section class="phrase-grid">${list.length?visible.map(phraseCard).join(''):'<div class="empty">Không tìm thấy câu phù hợp. Thử tình huống hoặc ý định khác.</div>'}</section>${list.length>(ui.libraryLimit||60)?`<div class="load-more-wrap"><button class="btn" data-action="library-more">Tải thêm 60 · còn ${list.length-(ui.libraryLimit||60)}</button></div>`:''}`}`;
  }
  function morePage(){return `<header class="page-head"><div class="eyebrow">Sổ tay · lối tắt</div><h1>Mục khác.</h1><p class="subcopy">Các công cụ tra cứu và theo dõi học tập.</p></header><section class="category-grid more-grid"><button class="category-card cream" data-page="grammar"><h3>Mẹo nhanh</h3><p>Thì, mạo từ, giới từ và khung câu.</p></button><button class="category-card cream" data-page="learned"><h3>Đã học</h3><p>Xem lại và luyện nói các cụm đã học.</p></button><button class="category-card yellow" data-page="vocabulary"><h3>Kho từ</h3><p>Từ và giới từ đi cùng trong những cụm đã học.</p></button><button class="category-card blue" data-page="saved"><h3>Đã lưu</h3><p>Các câu anh muốn xem lại.</p></button><button class="category-card olive" data-page="progress"><h3>Tiến độ</h3><p>Trang học, lịch ôn và dữ liệu nói.</p></button><button class="category-card yellow" data-page="practice"><h3>Speaking</h3><p>Tự luyện hoặc dùng nhận dạng giọng nói.</p></button><button class="category-card coral" data-page="conversation"><h3>Hội thoại</h3><p>Luyện đáp theo tình huống.</p></button><button class="category-card ink" data-page="listening"><h3>Listening</h3><p>Nghe câu trước khi mở transcript.</p></button></section>`;}
  const grammar=[
    ['Thì dùng nhanh','Việc thường xuyên','I usually check the flow before handoff.','Thói quen hoặc quy trình lặp lại. Dùng động từ thường.','usually · every sprint · on Mondays'],['Thì dùng nhanh','Việc đang diễn ra','I’m reviewing the latest build.','Đang làm lúc này hoặc chỉ tạm thời trong giai đoạn này.','now · this week · at the moment'],['Thì dùng nhanh','Đã xong, kết quả còn liên quan','I’ve shared the notes.','Dùng khi muốn báo kết quả hiện tại; không nói rõ mốc quá khứ.','already · just · yet · so far'],['Thì dùng nhanh','Việc đã kết thúc','We agreed on the scope yesterday.','Việc đã xong ở một thời điểm quá khứ cụ thể.','yesterday · last week · in May'],['Thì dùng nhanh','Quyết định ngay lúc nói','I’ll check and get back to you.','Lời hứa hoặc quyết định vừa đưa ra.','I’ll · I think · probably'],['Thì dùng nhanh','Kế hoạch đã có','We’re going to test the new flow tomorrow.','Ý định đã định trước; hoặc dùng hiện tại tiếp diễn khi lịch đã chốt cụ thể.','plan · tomorrow · scheduled'],['A / an / the','Một thứ chưa xác định','We need a clearer error message.','Danh từ đếm được số ít khi nhắc lần đầu. Chọn theo âm: an hour, a user.','mới nhắc · một thứ bất kỳ'],['A / an / the','Thứ đã xác định','The error appears after sign-in.','Người nghe biết chính xác lỗi nào nhờ ngữ cảnh hoặc đã nhắc trước.','đã nhắc · xác định trong ngữ cảnh'],['A / an / the','Nói chung, thường bỏ mạo từ','We need feedback from users.','Danh từ số nhiều hoặc không đếm được khi nói khái quát thường không cần a/the.','feedback · users nói chung'],['Giới từ','At','The review starts at 2 p.m.','at cho giờ cụ thể hoặc một điểm địa điểm.','at 2 · at the entrance'],['Giới từ','On','Let’s sync on Friday.','on cho thứ/ngày và bề mặt.','on Friday · on the screen'],['Giới từ','In','The note is in the design file.','in cho tháng/năm, khoảng dài hoặc bên trong một không gian/tài liệu.','in June · in the file'],['Giới từ','For / since','We’ve used this flow for two months. / since May.','for + khoảng kéo dài; since + mốc bắt đầu.','for 2 weeks · since Monday'],['Giới từ','By / until','Please send it by Friday. / I’m here until Friday.','by = hạn chót muộn nhất; until = việc tiếp diễn đến mốc đó.','deadline · kéo dài'],['Khung câu','Nhờ lịch sự','Could you take a look at this state?','Could you…? là lời nhờ ngắn, lịch sự và dùng được trong họp.','Could you + động từ…?'],['Khung câu','Đề xuất mềm','Would it make sense to test both options?','Dùng để gợi ý mà không áp đặt; thêm lý do ngay sau đó.','Would it make sense to…?'],['Khung câu','Nêu lý do','Because the scope changed, we need to update the estimate.','because giới thiệu lý do; so giới thiệu kết quả. Không cần ghép cả hai cho cùng một quan hệ.','because X, Y · X, so Y'],['Khung câu','Số lượng nhanh','We have a few options and a little time.','a few + danh từ đếm được; a little + không đếm được.','a few tasks · a little time']
  ];
  function grammarPage() { const q=ui.query.toLowerCase(); return `<header class="page-head"><div class="eyebrow">Tra nhanh · không phải bài ngữ pháp</div><h1>Mẹo nói gọn, dùng được ngay.</h1><p class="subcopy">Chọn cấu trúc trong vài giây: khung câu + dấu hiệu nhận biết + một ví dụ công việc.</p></header>${[...new Set(grammar.map(x=>x[0]))].map((group)=>`<section class="grammar-group"><div class="section-head"><div><h2>${group}</h2><p>Mở ra khi cần tra nhanh</p></div></div><div class="grammar-grid">${grammar.filter(x=>!q||x.join(' ').toLowerCase().includes(q)).filter(x=>x[0]===group).map(x=>`<article class="grammar-card"><h3>${x[1]}</h3><code>${x[2]}</code><p>${x[3]}</p><small>${x[4]}</small></article>`).join('')}</div></section>`).join('')}<section class="backup-box"><h2>Dữ liệu nằm trên thiết bị này</h2><p>Tải JSON để sao lưu bookmark, lịch ôn và tiến độ; nhập chỉ sau khi xem trước nội dung.</p><button class="btn btn-dark" data-action="export">Tải bản sao lưu</button><label class="btn">Khôi phục bản sao lưu<input id="import-file" type="file" accept="application/json" hidden></label></section>`; }
  function listeningPage(){const p=shown(byId.get(ui.listeningId)||PHRASES[150]);return `<header class="page-head"><div class="eyebrow">Listening Drill · nghe trước, xem chữ sau</div><h1>Nghe tình huống, bắt ý chính.</h1><p class="subcopy">Nghe trọn câu, tự nhắc lại, rồi mới mở transcript.</p></header><article class="flash-card"><div class="card-count">${esc(p.topic)}</div><p>${esc(p.context)}</p>${ui.listeningRevealed?`<div class="answer-box"><h3>${esc(p.en)}</h3>${phraseUsageNote(p)}<p>${esc(p.vi)}</p></div>`:''}<div class="practice-actions"><button class="btn" data-action="listening-play">${icon('volume')} ${ui.listeningHeard?'Nghe lại':'Nghe câu mẫu'} ${store.speechRate===.8?'0.8×':'1×'}</button><button class="btn" data-action="listening-reveal" ${ui.listeningHeard?'':'disabled'}>${ui.listeningRevealed?'Đã xem transcript':'Tự kiểm tra'}</button><button class="btn" data-action="listening-next">Câu tiếp theo</button></div></article>`;}
  function conversationPage(){const lesson=store.activeSession?activeLesson():lessonForNew()||lessonsForTrack().find(x=>!store.completions[x.id])||META.lessons[0],base=phraseList(lesson),reinforcement=(store.activeSession?.reinforcementPhraseIds||[]).filter((id)=>!store.activeSession?.phraseIds?.includes(id)).map((id)=>byId.get(id)).filter(Boolean),turns=[...base,...reinforcement],p=shown(turns[ui.conversationIndex%turns.length]);return `<header class="page-head"><div class="eyebrow">Bài áp dụng · ${esc(lesson.scenarioTitle||lesson.title)}</div><h1>Thử xử lý tình huống.</h1><p class="subcopy">${esc(lesson.practicePrompt||lesson.scenarioGoal||'Tự đáp trước, rồi mở câu mẫu để đối chiếu.')}</p></header><article class="flash-card"><div class="card-count">Hội thoại mẫu 2 lượt · câu ${ui.conversationIndex+1}/${turns.length} · ${ui.conversationIndex<base.length?'Cụm mới':'Câu cũ nối mạch'} · ${esc(lesson.roleContext||'')}</div><h2>${esc(p.vi)}</h2><p class="situation">${esc(p.context)}</p>${ui.revealed?`<div class="answer-box"><div class="dialogue-turn"><small>Bạn</small><h3>${esc(p.en)}</h3>${phraseUsageNote(p)}</div><div class="dialogue-turn"><small>Người đối diện</small><p>${esc(p.follow)}</p></div></div>`:''}<div class="practice-actions"><button class="btn" data-action="speak" data-id="${p.id}">${icon('volume')} Nghe câu mẫu</button><button class="btn btn-dark" data-action="reveal">${ui.revealed?'Ẩn gợi ý':'Mở gợi ý sau khi tự đáp'}</button><button class="btn" data-action="conversation-next">${ui.conversationIndex===turns.length-1?'Bắt đầu lại':'Câu tiếp theo'}</button></div></article>`;}
  const intents=[['missed','Không nghe kịp',['p164','p193','p008']],['think','Cần thêm thời gian',['p288','p498','p708']],['pushback','Phản biện lịch sự',['p001','p148','p951']],['cafe','Gọi đồ ở quán',['p161','p457','p667']],['directions','Hỏi đường',['p173','p383','p1013']],['payment','Lỗi thanh toán',['p256','p466','p1096']],['appointment','Đổi lịch hẹn',['p188','p271','p340']],['urgent','Cần giúp gấp',['p194','p404','p445']],['smalltalk','Bắt chuyện',['p151','p361','p571']]];
  function rescueResults(intentId) { const query=ui.rescueQuery.trim().normalize('NFC').toLocaleLowerCase('vi');if(query)return PHRASES.filter(p=>textFor(p).includes(query)).slice(0,8);const intent=intents.find(x=>x[0]===intentId)||intents[0];return intent[2].map(id=>byId.get(id)).filter(Boolean); }
  function rescuePage() { const intent=intents.find(x=>x[0]===ui.rescueIntent)||intents[0], custom=ui.rescueQuery.trim(), list=rescueResults(intent[0]).map(shown); return `<header class="page-head"><div class="eyebrow">Rescue Mode · tra câu nói ngay</div><h1>Tình huống này nói sao?</h1><p class="subcopy">Chọn nhanh một ý định hoặc tìm tình huống bất kỳ trong toàn bộ sổ tay.</p></header><label class="rescue-search">Tìm theo tình huống hoặc điều muốn nói<input id="rescue-search" type="search" value="${esc(ui.rescueQuery)}" placeholder="Ví dụ: khách sạn, xin lỗi, trễ hẹn, lỗi đăng nhập…"></label><div class="intent-grid">${intents.map(x=>`<button class="intent-chip ${!custom&&ui.rescueIntent===x[0]?'active':''}" data-intent="${x[0]}">${x[1]}</button>`).join('')}</div><section class="rescue-list"><div class="section-head"><div><h2>${custom?`Kết quả cho “${esc(custom)}”`:intent[1]}</h2><p>${custom?'Các cụm khớp với từ khóa trong tình huống, bản dịch và câu mẫu.':'Câu có ngữ cảnh, bản dịch, nghe mẫu và ghi chú nhanh.'}</p></div></div>${list.length?list.map((p)=>`<article class="rescue-card"><h3>${esc(p.en)}</h3>${phraseUsageNote(p)}<p>${esc(p.vi)}</p><small>${esc(p.context)}</small><div class="rescue-actions"><button class="mini-action" data-action="speak" data-id="${p.id}" aria-label="Nghe câu">${icon('volume')}</button><button class="btn btn-ghost" data-action="copy" data-id="${p.id}">${icon('copy')} Copy</button><button class="btn btn-ghost" data-open="${p.id}">Ghi chú</button></div></article>`).join(''):'<div class="empty">Chưa tìm thấy cụm phù hợp. Thử từ khóa khác hoặc chọn một tình huống gợi ý.</div>'}</section>`; }
  function savedPage() { const list=store.saved.map(id=>byId.get(id)).filter(Boolean); return `<header class="page-head"><div class="eyebrow">Bộ sưu tập cá nhân</div><h1>Những câu đã đánh dấu</h1><p class="subcopy">Các câu bạn muốn mang theo vào công việc thật.</p></header><section class="phrase-grid">${list.length?list.map(phraseCard).join(''):'<div class="empty">Sổ chưa có câu nào. Chạm dấu trang để lưu câu bạn muốn dùng.</div>'}</section>`; }
  function progressPage() { const done=completedSessionCount(),due=Object.entries(store.reviews).filter(([,r])=>r.dueDate<=dateKey()).length,archived=Object.keys(store.migration?.archivedCompletions||{}).length,introduced=store.introducedPhraseIds.length; return `<header class="page-head"><div class="eyebrow">Dấu vết học tập</div><h1>Tiến độ trong sổ.</h1><p class="subcopy">“Đã học mới” đếm ID có bằng chứng từ phiên hoàn tất; cụm ôn lại, bookmark hoặc chỉ mở xem không cộng vào đây.</p></header><section class="progress-cards"><div class="stat"><b>${introduced}/${PHRASES.length}</b><span>cụm đã học mới</span></div><div class="stat"><b>${PHRASES.length-introduced}</b><span>cụm chưa học mới</span></div><div class="stat"><b>${done}</b><span>buổi đã hoàn tất</span></div><div class="stat"><b>${due}</b><span>câu đến lịch ôn</span></div><div class="stat"><b>${Object.keys(store.reviews).length}</b><span>câu đã tự kiểm tra</span></div><div class="stat"><b>${store.learned.length}</b><span>câu nhớ tốt</span></div><div class="stat"><b>${store.selfReportedPractice.length}</b><span>câu tự đánh dấu đã luyện</span></div><div class="stat"><b>${store.speakingPracticed.length}</b><span>câu có bản nhận dạng · không chấm phát âm</span></div></section>${archived?`<p class="migration-note">${archived} bài từ thứ tự học cũ được lưu trong lịch sử migration. Phrase IDs có bằng chứng hoàn tất vẫn được tính vào “đã học mới”; bài cũ không tự nhận là bài hoàn tất của curriculum hiện tại.</p>`:''}<section class="collection-list">${META.categories.map((c,i)=>{const n=PHRASES.filter(p=>p.categoryId===c.id).length,trackIntroduced=PHRASES.filter(p=>p.categoryId===c.id&&store.introducedPhraseIds.includes(p.id)).length;return `<div class="collection-row"><div class="n">${String(i+1).padStart(2,'0')}</div><div><b>${esc(c.name)}</b><small>${trackIntroduced} / ${n} cụm mới · ${esc(c.description)}</small></div><div>${n}</div></div>`;}).join('')}</section><section class="backup-box"><h2>Sao lưu và khôi phục</h2><p>Xuất tiến độ gồm bookmark, introduction IDs, phiên hoàn tất và lịch SRS. Tệp chỉ lưu trên thiết bị của bạn.</p><button class="btn btn-dark" data-action="export">Tải JSON</button><label class="btn">Chọn tệp để khôi phục<input id="import-file" type="file" accept="application/json" hidden></label>${safeRead(BACKUP_KEY)?'<p>Đã có snapshot trước lần chuyển phiên bản gần nhất.</p><button class="btn" data-action="rollback-migration">Hoàn tác lần chuyển phiên bản</button>':''}</section>`; }
  function duePage() { const due=Object.entries(store.reviews).filter(([,r])=>r.dueDate<=dateKey()).sort((a,b)=>Number(b[1].lastRating==='again')-Number(a[1].lastRating==='again')||Number(b[1].lastRating==='hard')-Number(a[1].lastRating==='hard')||a[1].dueDate.localeCompare(b[1].dueDate)).slice(0,7); return `<header class="page-head"><div class="eyebrow">Spaced repetition · ôn thêm tự chọn</div><h1>Ôn vừa đủ, không ngợp.</h1><p class="subcopy">Chọn 3–7 câu đến lịch mỗi lượt, ưu tiên câu chưa nhớ hoặc cần gợi ý. Phần ôn không chặn bài mới và không dồn nợ vô hạn.</p></header>${due.length?`<section class="due-list">${due.map(([id,r])=>{const p=shown(byId.get(id));return p?`<article class="due-card"><div class="eyebrow">${esc(categoryFor(p)?.name||'')} · ${r.lastRating==='again'?'Cần gặp lại':r.lastRating==='hard'?'Cần gợi ý':'Đến lịch ôn'}</div><h3>${ui.dueRevealed===id?esc(p.en):esc(p.vi)}</h3><p>${esc(p.context)}</p>${ui.dueRevealed===id?`<div class="modal-vi">${esc(p.vi)}</div><div class="practice-actions">${['again','hard','good'].map(x=>`<button class="btn ${x==='good'?'btn-coral':''}" data-due-rating="${x}" data-id="${p.id}">${{again:'Chưa nhớ',hard:'Cần gợi ý',good:'Nhớ ngay' }[x]}</button>`).join('')}</div>`:`<button class="btn btn-dark" data-due-reveal="${id}">Nói thử · hiện đáp án</button>`}</article>`:''}).join('')}</section>`:'<section class="empty">Hôm nay chưa có câu nào đến lịch ôn. Hoàn thành phiên học để tạo lịch lặp lại.</section>'}`; }
  function modal() { const root=$('#modal-root'); if(!ui.selected){root.innerHTML='';return;} const source=byId.get(ui.selected); if(!source)return; const p=shown(source),cat=categoryFor(p), sub=subById.get(p.subCategoryId), siblings=PHRASES.filter(x=>x.patternId===p.patternId); const variations=siblings.filter(x=>x.id!==p.id).slice(0,3).map(source=>{const x=shown(source);return `<li><b>${esc(x.en)}</b><span>${esc(x.vi)}</span></li>`;}).join(''); root.innerHTML=`<div class="modal-overlay" data-action="close-modal"><article class="modal" role="dialog" aria-modal="true" aria-labelledby="phrase-title"><button class="icon-btn modal-close" data-action="close-modal" aria-label="Đóng">${icon('close')}</button><div class="eyebrow">${esc(cat?.name||'')} · ${esc(sub?.name||p.topic)} · trang ${String(p.day).padStart(3,'0')}</div><div class="modal-context"><b>Tình huống:</b><br>${esc(p.context)}</div><h2 id="phrase-title">${esc(p.en)}</h2><div class="modal-vi">${esc(p.vi)}</div><section class="modal-note"><b>Mẹo nói nhanh</b><p>${esc(p.memoryTip)}</p><div class="sentence-frame">${esc(p.pattern)}</div></section><p class="modal-follow"><b>Nói tiếp:</b> ${esc(p.follow)}</p><details class="variations"><summary>Khung câu và biến thể (${siblings.length})</summary><ul>${variations}</ul></details><details class="content-edit"><summary>Rà soát / chỉnh bản nháp trên thiết bị</summary><p>Ghi chú biên tập chỉ áp dụng trên thiết bị này; ID và dữ liệu gốc không đổi.</p><label>Câu tiếng Anh<input id="edit-en" value="${esc(p.en)}"></label><label>Bản dịch tiếng Việt<input id="edit-vi" value="${esc(p.vi)}"></label><label>Dùng khi<textarea id="edit-context">${esc(p.context)}</textarea></label><label>Câu nói tiếp<input id="edit-follow" value="${esc(p.follow)}"></label><button class="btn btn-dark" data-action="save-edit" data-id="${p.id}">Lưu bản nháp</button></details><div class="hero-actions"><button class="btn" data-action="speak" data-id="${p.id}">${icon('volume')} Nghe câu · ${store.speechRate===.8?'0.8×':'1×'}</button><button class="btn" data-action="speed">Đổi tốc độ</button><button class="btn ${isSaved(p.id)?'btn-coral':''}" data-action="save" data-id="${p.id}">${icon('bookmark')} ${isSaved(p.id)?'Đã lưu':'Lưu vào sổ'}</button><button class="btn" data-action="mark-known" data-id="${p.id}">Nhớ ngay</button><button class="btn" data-action="mark-practice" data-id="${p.id}">Cần luyện thêm</button></div></article></div>`; $('.modal-close',root)?.focus(); }
  function speechButton(id) {
    const active=!!window._tomengRecognition&&ui.speakingId===id;
    const stopping=active&&ui.speechStopping;
    const label=stopping?'Đang dừng…':active?'Dừng':ui.speakingId===id&&ui.transcript?'Thử lại':'Thử nói';
    return `<button class="btn ${active?'btn-coral speech-stop':''}" type="button" data-action="mic" data-id="${esc(id)}" aria-label="${active?'Dừng ghi âm':'Thử nói'}" aria-pressed="${active?'true':'false'}" ${stopping?'disabled':''}>${icon(active?'stop':'mic')} ${label}</button>`;
  }
  function reviewScreen(s,lesson) { const prev=lessonById.get(s.reviewLessonId),phrases=(s.reviewPhraseIds||[]).map((id)=>byId.get(id)).filter(Boolean),p=shown(phrases[s.reviewIndex]); if(!p){s.phase='learn';s.learnIndex=0;s.revealed=false;save();return learningScreen(s,lesson);} return `<header class="page-head"><div class="eyebrow">Bước 1 / 4 · Ôn phiên gần nhất ${prev?`· bài ${String(prev.day).padStart(3,'0')}`:''}</div><h1>Nhớ lại trước khi lật.</h1><p class="subcopy">Câu ${s.reviewIndex+1}/${phrases.length} · đọc tình huống bằng tiếng Việt rồi tự nói câu trả lời.</p></header><div class="practice-wrap"><article class="flash-card"><div class="card-count">Ôn lại · ${esc(subById.get(p.subCategoryId)?.name||p.topic)}</div><h2>${esc(p.vi)}</h2><div class="situation"><b>Dùng khi:</b> ${esc(p.context)}</div>${s.revealed?`<div class="answer-box"><h3>${esc(p.en)}</h3>${phraseUsageNote(p)}<p>${esc(p.follow)}</p></div>`:''}</article><div class="practice-actions">${s.revealed?['again','hard','good'].map((r)=>`<button class="btn ${r==='good'?'btn-coral':''}" data-rating="${r}" data-id="${p.id}">${{again:'Chưa nhớ',hard:'Cần gợi ý',good:'Nhớ ngay'}[r]}</button>`).join('')+`<button class="btn" data-action="speak" data-id="${p.id}">${icon('volume')} Nghe mẫu</button>${speechButton(p.id)}`:`${speechButton(p.id)}<button class="btn btn-dark" data-action="reveal">Lật đáp án</button>`}</div><p class="step-hint">Nút đánh giá sẽ lên lịch ôn phù hợp; phiên khởi động có tối đa 5 câu, và không ôn trùng câu sẽ luyện lại trong tình huống hôm nay.</p>${speechFeedback(p.id)}</div>`; }
  function learningScreen(s,lesson) { const phrases=phraseList(lesson),p=shown(phrases[s.learnIndex]); if(!p){s.phase='quick';s.recallIndex=0;s.recallRevealed=false;save();return quickScreen(s,lesson);} const role=(lesson.steps||[]).find((step)=>step.phraseId===p.id); return `<header class="page-head"><div class="eyebrow">Bước 2 / 4 · Luyện 5 câu: ${s.newPhraseIds?.length||0} mới · ${s.reinforcementPhraseIds?.length||0} ôn lại</div><h1>${esc(lesson.scenarioTitle||lesson.title)}</h1><p class="subcopy">Câu ${s.learnIndex+1}/${phrases.length} · ${esc(role?.intent||'Xử lý một lượt trong tình huống')} · đọc bối cảnh, tự nói rồi mở khung câu.</p></header><div class="practice-wrap"><article class="flash-card"><div class="card-count">${esc(categoryFor(p)?.name||'')} · ${esc(subById.get(p.subCategoryId)?.name||p.topic)} · ${(s.newPhraseIds||[]).includes(p.id)?'Mới':'Đã học · Luyện lại'}${role?` · ${esc(role.intent)}`:''}</div><h2>${esc(p.vi)}</h2><div class="situation"><b>Dùng khi:</b> ${esc(p.context)}</div>${s.revealed?`<div class="answer-box"><h3>${esc(p.en)}</h3>${phraseUsageNote(p)}<p>${esc(p.follow)}</p><div class="sentence-frame">${esc(p.pattern)}</div><small>${esc(p.memoryTip)}</small></div>`:''}</article><div class="practice-actions">${!s.revealed?`${speechButton(p.id)}<button class="btn btn-dark" data-action="reveal">Mở ghi chú</button>`:`<button class="btn" data-action="speak" data-id="${p.id}">${icon('volume')} Nghe mẫu</button>${speechButton(p.id)}<button class="btn" data-action="practice-mark" data-id="${p.id}" data-mark="practice">Cần luyện thêm</button><button class="btn btn-coral" data-action="practice-mark" data-id="${p.id}" data-mark="ready">Đã tự luyện · tiếp theo ${icon('arrow')}</button>`}</div>${speechFeedback(p.id)}</div>`; }
  function scenarioApplicationScreen(s,lesson){const steps=s.mode==='mastery'?s.phraseIds.map((id,index)=>({...phraseSteps.get(id),turn:index+1,phraseId:id,intent:phraseSteps.get(id)?.intent||'Gọi lại câu đã học',cue:phraseSteps.get(id)?.cue||byId.get(id)?.context||''})):(lesson.steps||[]),support=(s.reinforcementPhraseIds||[]).filter((id)=>!s.phraseIds.includes(id)).map((id)=>byId.get(id)).filter(Boolean);return `<header class="page-head"><div class="eyebrow">${s.mode==='mastery'?'Mastery Mode · vận dụng':'Bước 4 / 4 · Áp dụng tình huống'}</div><h1>${esc(lesson.scenarioTitle||lesson.title)}</h1><p class="subcopy">${esc(lesson.scenarioGoal||'Thử dùng các cụm trong một mạch hội thoại.')}</p></header><section class="scenario-application"><div class="scenario-role"><b>Vai của bạn</b><p>${esc(lesson.roleContext||'')}</p><small>${esc(lesson.scenarioContext||'')}</small></div><div class="scenario-task"><span class="eyebrow">Nhiệm vụ nói</span><p>${esc(lesson.practicePrompt||'Hãy xử lý tình huống bằng các cụm trong bài; có thể đổi chi tiết cho đúng hoàn cảnh của bạn.')}</p><small class="step-hint">Phiên này có 5 câu: ${s.mode==='mastery'?0:(s.newPhraseIds||[]).length} mới · ${s.mode==='mastery'?s.phraseIds.length:(s.reinforcementPhraseIds||[]).length} đã học${s.mode==='mastery'?' · không thêm ID mới':''}.</small></div><ol class="scenario-steps">${steps.map((step,index)=>`<li><span>${String(index+1).padStart(2,'0')}</span><div><b>${esc(step?.intent||'Tiếp lời')}</b><small>${step?.kind==='new'?'Mới':'Đã học · Luyện lại'}</small><p>${esc(step?.cue||'Dùng câu này để tiếp tục tình huống.')}</p></div></li>`).join('')}</ol>${support.length?`<div class="scenario-support"><b>Câu cũ để nối mạch (không tính là câu mới)</b><ul>${support.map((phrase)=>`<li><span>${esc(phrase.vi)}</span><small>${esc(phrase.en)}</small></li>`).join('')}</ul></div>`:''}<p class="step-hint">Nói thành tiếng theo vai của bạn. Câu hỗ trợ đã học có thể dùng lại; phần này không làm tăng số cụm mới.</p><div class="practice-actions"><button class="btn" data-page="conversation">Luyện từng câu</button><button class="btn btn-coral" data-action="scenario-complete">Tôi đã thử xử lý tình huống ${icon('arrow')}</button></div></section>`;}
  function quickScreen(s,lesson) { const phrases=phraseList(lesson),p=shown(phrases[s.recallIndex]); if(!p)return scenarioApplicationScreen(s,lesson); return `<header class="page-head"><div class="eyebrow">Bước 3 / 4 · Recall nhanh</div><h1>Đóng sổ, nhớ lại.</h1><p class="subcopy">Câu ${s.recallIndex+1}/5 · nói câu tiếng Anh trước khi mở đáp án.</p></header><div class="practice-wrap"><article class="flash-card"><div class="card-count">Tình huống thật · ${esc(lesson.scenarioTitle||lesson.title)}</div><h2>${esc(p.vi)}</h2><div class="situation">${esc(p.context)}</div>${s.recallRevealed?`<div class="answer-box"><h3>${esc(p.en)}</h3>${phraseUsageNote(p)}<p>${esc(p.follow)}</p></div>`:''}</article><div class="practice-actions">${s.recallRevealed?['again','hard','good'].map((r)=>`<button class="btn ${r==='good'?'btn-coral':''}" data-new-rating="${r}" data-id="${p.id}">${{again:'Chưa nhớ',hard:'Cần gợi ý',good:'Nhớ ngay'}[r]}</button>`).join('')+`<button class="btn" data-action="speak" data-id="${p.id}">${icon('volume')} Nghe mẫu</button>${speechButton(p.id)}`:`${speechButton(p.id)}<button class="btn btn-dark" data-action="quick-reveal">Hiện câu mẫu</button>`}</div>${speechFeedback(p.id)}</div>`; }
  function masteryScreen(s,lesson){const phrases=phraseList(lesson),p=shown(phrases[s.masteryIndex]);if(!p){s.phase='mastery-apply';save();return scenarioApplicationScreen(s,lesson);}return `<header class="page-head"><div class="eyebrow">Mastery Mode · câu ${s.masteryIndex+1}/${phrases.length}</div><h1>Gọi lại câu đã học.</h1><p class="subcopy">Không có cụm mới. Tự nói trước, rồi đánh giá mức nhớ để cập nhật lịch ôn.</p></header><div class="practice-wrap"><article class="flash-card"><div class="card-count">${esc(lesson.scenarioTitle||lesson.title)} · ${esc(subById.get(p.subCategoryId)?.name||p.topic)}</div><h2>${esc(p.vi)}</h2><div class="situation">${esc(p.context)}</div>${s.masteryRevealed?`<div class="answer-box"><h3>${esc(p.en)}</h3>${phraseUsageNote(p)}<p>${esc(p.follow)}</p></div>`:''}</article><div class="practice-actions">${s.masteryRevealed?['again','hard','good'].map((rating)=>`<button class="btn ${rating==='good'?'btn-coral':''}" data-mastery-rating="${rating}" data-id="${p.id}">${{again:'Chưa nhớ',hard:'Cần gợi ý',good:'Nhớ ngay'}[rating]}</button>`).join(''):`<button class="btn btn-dark" data-action="mastery-reveal">Tôi đã thử nhớ · hiện câu</button>`}</div></div>`;}
  /* COMPONENTS · Đã học — ôn chủ động các cụm đã được giới thiệu */
  function learnedGroups() {
    const today=dateKey(),ids=[...store.introducedPhraseIds].reverse().filter(id=>byId.has(id));
    const weak=id=>{const r=store.reviews[id];return !store.learned.includes(id)||(r&&(r.lastRating==='again'||r.lastRating==='hard'||r.dueDate<=today));};
    return {all:ids,weak:ids.filter(weak),good:ids.filter(id=>store.learned.includes(id)&&!weak(id))};
  }
  function vocabularyPage() {
    const introduced = new Set(store.introducedPhraseIds.filter(id => byId.has(id)));
    const latest = [...(store.sessions || [])].reverse().find(session => Array.isArray(session.newPhraseIds) && session.newPhraseIds.some(id => introduced.has(id)));
    const latestIds = (latest?.newPhraseIds || []).filter(id => introduced.has(id));
    const scope = ui.vocabularyScope === 'all' || !latestIds.length ? 'all' : 'latest';
    const ids = scope === 'latest' ? latestIds : [...introduced];
    const query = String(ui.vocabularyQuery || '').trim().toLocaleLowerCase();
    const entries = (window.TOMENG_VOCABULARY?.collect(PHRASES, ids) || []).filter(entry => !query || [entry.expression, entry.example, entry.meaning].some(value => value.toLocaleLowerCase().includes(query)));
    const custom = Object.values(store.customVocabulary || {}).filter(entry => entry && typeof entry.expression==='string' && (!query || [entry.expression,entry.example,entry.meaning].some(value => String(value||'').toLocaleLowerCase().includes(query))));
    const card = entry => `<article class="vocabulary-card"><div class="eyebrow">${entry.source==='ai'?'Anh đã lưu qua AI':esc(entry.id)}${entry.phraseIds?.length > 1 ? ` · ${entry.phraseIds.length} câu` : ''}</div><h2>${esc(entry.expression)}</h2><p class="vocabulary-example">${esc(entry.example)}</p><p class="vocabulary-meaning">${esc(entry.meaning)}</p>${byId.has(entry.phraseId||entry.id)?`<button class="text-btn" data-open="${esc(entry.phraseId||entry.id)}">Xem cụm trong bài →</button>`:''}</article>`;
    return `<header class="page-head"><div class="eyebrow">Ôn từ theo cụm đã học</div><h1>Kho từ của anh.</h1><p class="subcopy">Từ và giới từ đi liền được lấy từ câu mẫu, ví dụ “impact on”. Anh cũng có thể nhờ AI đề xuất mục từ rồi bấm Lưu trong chat.</p></header><section class="vocabulary-controls"><div class="filter-row"><button class="filter ${scope === 'latest' ? 'active' : ''}" data-vocabulary-scope="latest" ${latestIds.length ? '' : 'disabled'}>Buổi gần nhất · ${latestIds.length}</button><button class="filter ${scope === 'all' ? 'active' : ''}" data-vocabulary-scope="all">Tất cả đã học · ${introduced.size}</button></div><label class="vocabulary-search">${icon('search')}<input id="vocabulary-search" type="search" value="${esc(ui.vocabularyQuery)}" placeholder="Tìm từ hoặc câu mẫu" aria-label="Tìm trong từ đã học"></label></section>${custom.length?`<div class="section-head"><h2>Đã lưu thêm · ${custom.length}</h2></div><section class="vocabulary-grid">${custom.map(card).join('')}</section>`:''}<div class="section-head"><h2>${scope==='latest'?'Từ của buổi gần nhất':'Từ trong cụm đã học'}</h2></div>${entries.length ? `<section class="vocabulary-grid">${entries.map(card).join('')}</section>` : `<section class="empty">${introduced.size ? 'Không tìm thấy từ phù hợp.' : 'Hoàn tất một buổi học để kho từ xuất hiện ở đây.'}</section>`}`;
  }
  function learnedPage() {
    const groups=learnedGroups(),filter=groups[ui.learnedFilter]?ui.learnedFilter:'all',list=groups[filter],limit=ui.learnedLimit||60,reveal=!!ui.learnedReveal;
    const chip=(key,label)=>`<button class="filter ${filter===key?'active':''}" data-learned-filter="${key}">${label} · ${groups[key].length}</button>`;
    const card=id=>{const p=shown(byId.get(id)),r=store.reviews[id];const state=store.learned.includes(id)&&!(r&&(r.lastRating==='again'||r.lastRating==='hard'))?'Nhớ tốt':r?.lastRating==='again'?'Chưa nhớ':r?.lastRating==='hard'?'Cần gợi ý':'Cần ôn';
      return `<article class="learned-card"><div class="eyebrow">${esc(categoryFor(p)?.name||'')} · ${esc(state)}${r?.dueDate?` · lịch ôn ${esc(r.dueDate)}`:''}</div>${reveal?`<h3>${esc(p.en)}</h3><p class="learned-vi">${esc(p.vi)}</p>`:`<h3 class="learned-prompt">${esc(p.vi)}</h3>`}<p class="learned-context">${esc(p.context)}</p>${reveal&&p.pattern&&p.pattern!==p.en?`<div class="sentence-frame">${esc(p.pattern)}</div>`:''}<div class="learned-actions"><button class="btn btn-dark" data-learned-practice="${p.id}">${icon('play')} Nói thử</button><button class="mini-action" data-action="speak" data-id="${p.id}" aria-label="Nghe câu mẫu">${icon('volume')}</button><button class="btn btn-ghost" data-open="${p.id}">Ghi chú</button></div></article>`;};
    return `<header class="page-head"><div class="eyebrow">Ôn chủ động · cụm đã học</div><h1>Các cụm anh đã học.</h1><p class="subcopy">Nhìn tình huống và nghĩa tiếng Việt, tự nói câu tiếng Anh trước rồi mới mở. Nói bằng khung câu với nội dung của mình là đạt — không cần thuộc từng chữ.</p></header>`
      +(groups.all.length?`<section class="learned-toolbar"><div class="filter-row">${chip('all','Tất cả')}${chip('weak','Cần ôn')}${chip('good','Nhớ tốt')}</div><div class="learned-tools"><button class="btn" data-action="learned-reveal" aria-pressed="${reveal}">${reveal?'Ẩn tiếng Anh':'Hiện tiếng Anh'}</button>${list.length?`<button class="btn btn-coral" data-action="learned-random">Luyện ngẫu nhiên ${icon('arrow')}</button>`:''}</div></section><section class="learned-grid">${list.length?list.slice(0,limit).map(card).join(''):`<div class="empty">${filter==='weak'?'Không còn cụm nào cần ôn. Tuyệt — thử luyện ngẫu nhiên nhóm “Tất cả”.':'Chưa có cụm nào trong nhóm này.'}</div>`}</section>${list.length>limit?`<button class="btn learned-more" data-action="learned-more">Xem thêm ${Math.min(60,list.length-limit)} cụm</button>`:''}`
      :`<section class="empty">Chưa có cụm nào được học. Hoàn tất một buổi học để cụm xuất hiện ở đây.</section>`);
  }
  function startLearnedPractice(id,pool) { ui.practicePool=pool;ui.speakingId=id;ui.revealed=false;ui.transcript='';ui.speechError=false;ui.page='practice';ui.selected=null;render();window.scrollTo({top:0,behavior:'smooth'}); }
  function practicePage() { if(!ui.speakingId){ui.speakingId=PHRASES[Math.floor(Math.random()*PHRASES.length)]?.id;} const p=shown(byId.get(ui.speakingId)||PHRASES[0]),pool=ui.practicePool; return `<header class="page-head"><div class="eyebrow">${pool?'Ôn chủ động · '+pool.length+' cụm đã học':'Speaking Practice · nói trước khi xem'}</div><h1>Thử đáp lại bằng tiếng Anh.</h1><p class="subcopy">Tự luyện không chấm sai paraphrase. Micro chỉ là tiện ích tùy chọn; bản nhận dạng có thể không chính xác.</p></header><div class="practice-wrap"><article class="flash-card"><div class="card-count">${esc(categoryFor(p)?.name||'')} · ${esc(subById.get(p.subCategoryId)?.name||p.topic)}</div><h2>${esc(p.vi)}</h2><div class="situation"><b>Tình huống:</b> ${esc(p.context)}</div>${ui.revealed?`<div class="answer-box"><h3>${esc(p.en)}</h3>${phraseUsageNote(p)}<p>${esc(p.follow)}</p><div class="sentence-frame">${esc(p.pattern)}</div><small>${esc(p.memoryTip)}</small><p class="transcript-note">Các cách diễn đạt hợp lý khác vẫn có thể đúng; đây là câu mẫu tham khảo.</p></div>`:''}</article><div class="practice-actions">${speechButton(p.id)}<button class="btn btn-dark" data-action="reveal">${ui.revealed?'Ẩn câu mẫu':'Xem câu mẫu'}</button><button class="btn" data-action="practice-random">Câu khác ${icon('arrow')}</button>${pool?'<button class="btn btn-ghost" data-page="learned">Về danh sách đã học</button>':''}<button class="btn" data-action="speak" data-id="${p.id}">${icon('volume')} Nghe</button></div>${speechFeedback(p.id)}</div>`; }
  function patternPage() { const family=PHRASES.filter(p=>p.patternId===ui.familyId); const base=family[0]; return `<div class="modal-overlay" data-action="close-family"><article class="modal" role="dialog" aria-modal="true" aria-labelledby="pattern-title"><button class="icon-btn modal-close" data-action="close-family" aria-label="Đóng">${icon('close')}</button><div class="eyebrow">Khung câu · ${family.length} tình huống</div><h2 id="pattern-title">${esc(base?.pattern||'')}</h2><p>${esc(base?.memoryTip||'')}</p><ul class="family-list">${family.map(p=>`<li><b>${esc(p.en)}</b><span>${esc(p.vi)}</span><small>${esc(p.context)}</small><button class="text-btn" data-open="${p.id}">Ghi chú câu →</button></li>`).join('')}</ul></article></div>`; }
  function render() { if(migrationBlockedMessage){$('#app').innerHTML=`<main class="migration-blocked maintenance" role="alert"><h2>Chưa thể cập nhật sổ tay</h2><p>${esc(migrationBlockedMessage)}</p><button class="btn btn-dark" onclick="location.reload()">Thử lại</button></main>`;return;}const focusId=['global-search','rescue-search','vocabulary-search'].includes(document.activeElement?.id)?document.activeElement.id:null; let content=homePage(); if(ui.page==='library')content=libraryPage();if(ui.page==='more')content=morePage();if(ui.page==='grammar')content=grammarPage();if(ui.page==='rescue')content=rescuePage();if(ui.page==='practice')content=practicePage();if(ui.page==='listening')content=listeningPage();if(ui.page==='conversation')content=conversationPage();if(ui.page==='saved')content=savedPage();if(ui.page==='learned')content=learnedPage();if(ui.page==='vocabulary')content=vocabularyPage();if(ui.page==='progress')content=progressPage();if(ui.page==='due')content=duePage();if(ui.page==='learn'){const s=store.activeSession?.mode==='mastery'?store.activeSession:ensureSession(),l=activeLesson();content=!s?`<section class="maintenance"><h2>${store.introducedPhraseIds.length===PHRASES.length?'Đã học mới đủ 1.200 cụm.':'Hôm nay đã học xong.'}</h2><p>${store.introducedPhraseIds.length===PHRASES.length?'Mở Mastery Mode vào ngày tiếp theo để tiếp tục luyện theo tình huống.':'Ngày mai học tình huống mới; hôm nay bạn có thể ôn SRS tự chọn.'}</p><button class="btn btn-coral" data-page="due">Ôn thêm</button></section>`:s.mode==='mastery'?s.phase==='mastery'?masteryScreen(s,l):scenarioApplicationScreen(s,l):s.phase==='review'?reviewScreen(s,l):s.phase==='learn'?learningScreen(s,l):quickScreen(s,l);} $('#app').innerHTML=shell(content); modal(); if(ui.familyId){const root=$('#modal-root');root.innerHTML=patternPage();$('.modal-close',root)?.focus();} if(focusId){const search=$(`#${focusId}`);search?.focus();try{search?.setSelectionRange(search.value.length,search.value.length);}catch{}} }
  function go(page) { if(page!=='practice')ui.practicePool=null;else if(ui.page!=='practice')ui.practicePool=null; ui.page=page;ui.selected=null;ui.familyId=null;render();window.scrollTo({top:0,behavior:'smooth'}); }
  let activeSpeechUtterance=null,speechAttempt=0;
  function speechErrorMessage(code) {
    if(code==='not-allowed')return 'Safari chưa cho phép phát giọng đọc. Hãy chạm Nghe mẫu lần nữa.';
    if(code==='audio-busy'||code==='audio-hardware')return `Âm thanh đang không khả dụng (${code}). Hãy kiểm tra loa và thử lại.`;
    if(code==='voice-unavailable'||code==='language-unavailable')return `Không có giọng tiếng Anh khả dụng (${code}). Hãy thử cài giọng English trong cài đặt iPhone.`;
    if(code==='network')return 'Giọng đọc cần mạng nhưng kết nối đã gián đoạn. Hãy thử lại.';
    return `Không phát được giọng đọc (${code||'unknown'}). Hãy thử lại.`;
  }
  function speak(id,onend) {
    const p=shown(byId.get(id));
    if(!p||!('speechSynthesis'in window)||typeof SpeechSynthesisUtterance==='undefined'){toast('Thiết bị chưa hỗ trợ đọc câu.');return false;}
    const synthesis=window.speechSynthesis;
    const voices=synthesis.getVoices?.()||[];
    const enUS=voices.find(v=>v.lang?.toLowerCase()==='en-us');
    const english=enUS||voices.find(v=>v.lang?.toLowerCase().startsWith('en'));
    const localEnglish=voices.find(v=>v.localService===true&&v.lang?.toLowerCase()==='en-us');
    const isIOS=/iPhone|iPad|iPod/.test(navigator.userAgent||'');
    const primaryVoice=isIOS?(localEnglish||null):(english||null);
    const fallbackVoice=primaryVoice?null:(english||null);
    const request=++speechAttempt;
    if(synthesis.speaking||synthesis.pending)synthesis.cancel();
    if(synthesis.paused)synthesis.resume?.();
    let triedFallback=false;
    const play=(voice)=>{
      const u=new SpeechSynthesisUtterance(p.en);
      if(voice)u.voice=voice;
      u.lang='en-US';u.rate=store.speechRate||1;
      let failed=false;
      u.onend=()=>{if(request!==speechAttempt||failed)return;activeSpeechUtterance=null;onend?.();};
      u.onerror=(event)=>{
        if(request!==speechAttempt)return;
        failed=true;
        const code=String(event?.error||'unknown');
        if(code==='canceled'||code==='interrupted'){activeSpeechUtterance=null;return;}
        if(!triedFallback&&fallbackVoice!==primaryVoice&&['voice-unavailable','language-unavailable','synthesis-failed'].includes(code)){
          triedFallback=true;
          try{play(fallbackVoice);return;}catch{}
        }
        activeSpeechUtterance=null;toast(speechErrorMessage(code));
      };
      activeSpeechUtterance=u;
      synthesis.speak(u);
    };
    try{play(primaryVoice);return true;}catch{activeSpeechUtterance=null;toast('Không mở được giọng đọc trên thiết bị này.');return false;}
  }
  function toggleSave(id) { store.saved=isSaved(id)?store.saved.filter(x=>x!==id):[...store.saved,id];if(save())toast(isSaved(id)?'Đã bỏ khỏi sổ.':'Đã lưu vào sổ tay.');render(); }
  function applyChatAction(action) {
    if(!action||typeof action!=='object')return {ok:false,message:'Đề xuất không hợp lệ.'};
    if(action.type==='save_vocabulary'){
      const expression=String(action.term||'').trim().replace(/\s+/g,' '),meaning=String(action.meaning||'').trim(),example=String(action.example||'').trim();
      if(!expression||expression.length>80||!meaning||meaning.length>200||example.length>350)return {ok:false,message:'Mục từ không hợp lệ.'};
      const key=expression.toLocaleLowerCase(),before=store.customVocabulary;
      store.customVocabulary={...before,[key]:{expression,meaning,example,phraseId:byId.has(action.phraseId)?action.phraseId:'',source:'ai'}};
      if(!save()){store.customVocabulary=before;return {ok:false,message:'Chưa lưu được trên thiết bị. Hãy kiểm tra bộ nhớ.'};}
      render();return {ok:true,message:`Đã lưu “${expression}” vào Kho từ.`};
    }
    if(action.type==='bookmark_phrase'&&byId.has(action.phraseId)){
      const id=action.phraseId;if(store.saved.includes(id))return {ok:true,message:'Câu này đã có trong Đã lưu.'};
      store.saved=[...store.saved,id];if(!save()){store.saved=store.saved.filter(item=>item!==id);return {ok:false,message:'Chưa lưu được trên thiết bị.'};}
      render();return {ok:true,message:'Đã đánh dấu câu vào Đã lưu.'};
    }
    return {ok:false,message:'TomEng chưa hỗ trợ thao tác này.'};
  }
  function advanceReview(p,rating) { const s=store.activeSession, expected=s?.reviewPhraseIds?.[s?.reviewIndex];if(!s||s.phase!=='review'||!s.revealed||p.id!==expected)return;ratePhrase(p.id,rating);s.reviewDone.push(p.id);s.reviewIndex++;s.revealed=false;if(s.reviewIndex>=s.reviewPhraseIds.length){s.phase='learn';s.learnIndex=0;}save();render(); }
  function advanceNew(p,mark) { const s=store.activeSession,lesson=activeLesson();if(!s||s.phase!=='learn'||!s.revealed||p.id!==phraseIdsForSession(lesson)[s.learnIndex])return;if(!s.learnedViewed.includes(p.id))s.learnedViewed.push(p.id);if(mark==='ready')store.selfReportedPractice=[...new Set([...store.selfReportedPractice,p.id])];s.learnIndex++;s.revealed=false;ui.speakingId=null;ui.transcript='';if(s.learnIndex>=5){s.phase='quick';s.recallIndex=0;}save();render(); }
  function advanceRecall(p,rating) { const s=store.activeSession,lesson=activeLesson();if(!s||s.phase!=='quick'||!s.recallRevealed||p.id!==phraseIdsForSession(lesson)[s.recallIndex])return;ratePhrase(p.id,rating);if(rating==='good')store.learned=[...new Set([...store.learned,p.id])];else store.learned=store.learned.filter((x)=>x!==p.id);s.recallDone.push(p.id);s.recallIndex++;s.recallRevealed=false;if(s.recallIndex===5)s.phase='apply';ui.speakingId=null;ui.transcript='';save();render(); }
  function advanceMastery(p,rating){const s=store.activeSession;if(!s||s.mode!=='mastery'||s.phase!=='mastery'||!s.masteryRevealed||p.id!==s.phraseIds[s.masteryIndex])return;ratePhrase(p.id,rating);if(rating==='good')store.learned=[...new Set([...store.learned,p.id])];else store.learned=store.learned.filter((id)=>id!==p.id);s.masteryDone.push(p.id);s.masteryIndex++;s.masteryRevealed=false;if(s.masteryIndex>=s.phraseIds.length)s.phase='mastery-apply';save();render();}
  function phraseUsageNote(p) {
    const en=p.en.trim(),lower=en.toLowerCase(),focus=String(p.focus||'').trim();
    let form='Mẫu câu giao tiếp theo tình huống',why='Xem người nói đang nhờ, hỏi, kể hay đề xuất; đổi chi tiết để dùng cho việc của mình.';
    if(/^could (you|i|we)\b/i.test(en)){form='Lời nhờ hoặc đề xuất lịch sự: could + chủ ngữ + động từ nguyên mẫu';why='Could làm câu hỏi mềm hơn can; đây là cách nhờ vả, không phải thì quá khứ.';}
    else if(/^would (you|i|we)\b|^i'd\b/i.test(en)){form='Lời đề nghị lịch sự với would + động từ nguyên mẫu';why='Would làm lời đề nghị nhẹ và lịch sự; không nhất thiết nói về tương lai.';}
    else if(/^can (you|i|we)\b/i.test(en)){form='Câu hỏi với can + chủ ngữ + động từ nguyên mẫu';why='Can hỏi khả năng hoặc xin phép ngay trong tình huống hiện tại.';}
    else if(/^let('s| me)\b/i.test(en)){form='Lời đề xuất hoặc xin lượt nói với let';why='Let’s rủ cùng làm; let me xin phép mình thực hiện.';}
    else if(/^i've\b/i.test(en)){form='Hiện tại hoàn thành: have/has + quá khứ phân từ';why='Nhấn vào việc đã xảy ra và còn liên quan đến hiện tại.';}
    else if(/^i('ll| will)\b|^we('ll| will)\b/i.test(en)){form='Will + động từ nguyên mẫu';why='Dùng khi quyết định, hứa hoặc nói bước tiếp theo.';}
    else if(/\b(yesterday|last night|last week|ago)\b/i.test(en)||/\b(i|we|you|they|he|she) (went|got|had|did|said|missed|sent|called|tried|found|thought|was|were)\b/i.test(en)){form='Quá khứ đơn';why='Dùng để kể việc đã xong tại một thời điểm trước hiện tại.';}
    else if(/\b(am|is|are) \w+ing\b/i.test(en)){form='Hiện tại tiếp diễn: am/is/are + V-ing';why='Nhấn vào việc đang diễn ra hoặc đang được sắp xếp.';}
    else if(/\b(should|might|may|must|need to)\b/i.test(en)){form='Động từ tình thái hoặc cách nói nhu cầu + động từ';why='Thể hiện lời khuyên, khả năng hoặc mức độ cần thiết; giữ động từ chính ở dạng gốc sau modal.';}
    else if(/^i think\b|^i believe\b/i.test(en)){form='Hiện tại đơn để nêu ý kiến';why='I think/I believe mở đầu một quan điểm, rồi nói điều mình nghĩ; có thể thay bằng I feel để mềm hơn.';}
    else if(/^i('m| am) \w+ing\b/i.test(en)){form='Hiện tại tiếp diễn: am + V-ing';why='Dùng khi đang làm hoặc đang cân nhắc việc này, ngay lúc nói.';}
    else if(/^i('m| am)\b/i.test(en)){form='Hiện tại đơn với be: I am + trạng thái';why='Dùng để nói cảm nhận hoặc trạng thái hiện tại của mình.';}
    else if(/^we('ve| have) \w+\b/i.test(en)){form='Cấu trúc we have + phần thông tin phía sau';why='Have có thể chỉ sở hữu hoặc kết quả đã có; xem động từ theo sau để hiểu ý trong bối cảnh.';}
    else if(/^we('re| are)\b/i.test(en)){form='Hiện tại với be: we are + trạng thái';why='Nói tình trạng của cả nhóm ở thời điểm hiện tại.';}
    else if(/^do(es)? (you|we|they|it|this)\b/i.test(en)){form='Câu hỏi hiện tại đơn với do/does';why='Dùng để hỏi thông tin, thói quen hoặc sự phù hợp ở hiện tại; động từ chính giữ dạng gốc sau does.';}
    else if(/^(is|are|am)\b/i.test(en)){form='Câu hỏi với be ở hiện tại';why='Đảo be lên đầu để hỏi về trạng thái hoặc sự phù hợp lúc này.';}
    else if(/^(what|who|which|where|when|how|why)\b/i.test(en)){form='Câu hỏi thông tin với từ để hỏi';why='Từ đầu câu cho biết cần hỏi điều gì; giữ khung hỏi rồi đổi chi tiết cần biết.';}
    else if(/^please\b/i.test(en)){form='Lời nhờ trực tiếp có please';why='Please làm yêu cầu lịch sự hơn; dùng động từ nguyên mẫu để nói hành động cần làm.';}
    else if(/^i (want|need|agree|see|know|understand|prefer|hope|feel|believe|think)\b/i.test(en)){form='Hiện tại đơn để nói nhu cầu hoặc quan điểm';why='Dùng khi nói điều mình muốn, hiểu hoặc nghĩ ngay lúc trao đổi.';}
    else if(/^we (want|need|agree|see|know|have|prefer|hope|think|can|should)\b/i.test(en)){form='Hiện tại đơn hoặc động từ tình thái cho cả nhóm';why='We đặt trọng tâm vào hành động hoặc quan điểm chung của nhóm.';}
    else if(/^(this|that|the|it)\b/i.test(en)){form='Câu nhận xét về một đối tượng cụ thể';why='This/that/it trỏ về điều vừa nói; thay đối tượng khi áp dụng vào việc khác.';}
    if(/\bslower\b/i.test(en))why+=' Slower là dạng so sánh hơn của slow, bổ nghĩa cho speak: nói chậm hơn hiện tại. A little làm yêu cầu nhẹ đi.';
    else if(/\b(a little|a bit)\b/i.test(en))why+=' A little/a bit làm mức độ nhỏ hơn, giúp câu bớt gắt.';
    const apply=focus&&focus.length<45?`Giữ khung câu, đổi phần “${focus}” theo việc anh cần nói.`:'Giữ cách mở câu, đổi đối tượng hoặc thời điểm cho tình huống thật.';
    return `<div class="usage-note"><b>Vì sao nói vậy?</b><p><strong>${esc(form)}.</strong> ${esc(why)}</p><small>${esc(apply)}</small></div>`;
  }
  function speechMatch(expected, spoken, meaning) {
    const tokenize=speechTokens;
    const target=tokenize(expected),actual=tokenize(spoken);
    if(!target.length||!actual.length)return {score:0,missing:target,extra:actual,issues:[],tips:['Chưa có đủ chữ để đối chiếu. Hãy thử nói lại gần micro hơn.']};
    const table=Array.from({length:target.length+1},()=>Array(actual.length+1).fill(0));
    for(let i=target.length-1;i>=0;i--)for(let j=actual.length-1;j>=0;j--)table[i][j]=target[i]===actual[j]?1+table[i+1][j+1]:Math.max(table[i+1][j],table[i][j+1]);
    const events=[];let i=0,j=0;
    while(i<target.length&&j<actual.length){
      if(target[i]===actual[j]){i++;j++;}
      else if(table[i+1][j]>=table[i][j+1]){events.push({t:'m',w:target[i],i});i++;}
      else{events.push({t:'e',w:actual[j],j});j++;}
    }
    for(;i<target.length;i++)events.push({t:'m',w:target[i],i});
    for(;j<actual.length;j++)events.push({t:'e',w:actual[j],j});
    const moved=[],movedAt=new Set();
    for(let n=events.length-1;n>=0;n--){
      if(events[n].t!=='m'||movedAt.has(n))continue;
      const at=events.findIndex((ev,k)=>ev.t==='e'&&ev.w===events[n].w&&!movedAt.has(k));
      if(at>=0){moved.push(events[n].w);movedAt.add(n);movedAt.add(at);}
    }
    const live=events.filter((_,k)=>!movedAt.has(k));
    const missing=live.filter(ev=>ev.t==='m').map(ev=>ev.w),extra=live.filter(ev=>ev.t==='e').map(ev=>ev.w);
    const score=Math.round(200*table[0][0]/(target.length+actual.length));
    const articles=new Set(['a','an','the']);
    const missingArticles=missing.filter(word=>articles.has(word));
    const articleOnly=missingArticles.length>0&&missing.length===missingArticles.length&&extra.length===0&&moved.length===0&&target.filter(word=>!articles.has(word)).join(' ')===actual.filter(word=>!articles.has(word)).join(' ');
    const missingBe=missing.find(word=>['am','is','are','was','were'].includes(word));
    const beOnly=!!missingBe&&missing.length===1&&extra.length===0&&moved.length===0;
    const tips=[];
    const targetNegation=target.includes('not'),actualNegation=actual.includes('not');
    if(targetNegation!==actualNegation)tips.push('Kiểm tra từ phủ định “not”: thêm hoặc bỏ từ này có thể đổi nghĩa câu.');
    const modal=new Set(['can','could','would','should','will','may','might','must']);
    for(let k=0;k<actual.length-1;k++)if(modal.has(actual[k])&&actual[k+1]==='you'&&/ing$/.test(actual[k+2]||'')) {tips.push('Sau '+actual[k]+' you, dùng động từ nguyên mẫu'+(modal.has(target[0])&&target[1]==='you'?' như “'+target[2]+'”':'')+', không dùng dạng -ing.');break;}
    if(target.includes('slower')&&actual.includes('slowly'))tips.push('“Slower” nghĩa là chậm hơn mức hiện tại; “slowly” chỉ cách nói chậm, không có ý so sánh.');
    if(articleOnly&&missingArticles.length===1){
      if(missingArticles[0]==='the')tips.push('Kiểm tra “the”: câu mẫu đang chỉ một phần/vật cụ thể đã xác định. Âm “the” rất nhẹ, máy cũng có thể bỏ sót khi nhận dạng.');
      else tips.push('Kiểm tra “'+missingArticles[0]+'”: câu mẫu dùng mạo từ trước danh từ số ít. Bỏ mạo từ thường làm câu kém tự nhiên hoặc sai cấu trúc.');
    }
    if(beOnly)tips.push('Thiếu “'+missingBe+'” trong bản nhận dạng. Kiểm tra lại động từ be để câu có đủ cấu trúc và đúng thời điểm.');
    if(moved.length)tips.push('Đủ các từ “'+moved.slice(0,4).join(', ')+'” nhưng thứ tự khác câu mẫu; thử nói lại theo đúng nhịp câu.');
    if(score===100)tips.push('Các từ và thứ tự khớp câu mẫu. Thử đổi một chi tiết để dùng trong tình huống khác.');
    const targetText=target.join(' '),actualText=actual.join(' ');
    const sameAction=target[1]==='you'&&actual[1]==='you'&&target[2]===actual[2]&&target[2]!==undefined;
    let meaningTitle='Chưa thể kết luận đúng ý',meaningDetail='Các từ khác câu mẫu; hãy đối chiếu tình huống và bản dịch trước khi quyết định câu của anh có phù hợp.';
    if(score===100){meaningTitle='Đúng ý câu mẫu';meaningDetail='Bản nhận dạng giữ nguyên nội dung câu mẫu. Anh có thể đổi chi tiết để nói trong tình huống thật.';}
    else if(targetNegation!==actualNegation){meaningTitle='Có thể đổi nghĩa câu';meaningDetail='Câu anh nói và câu mẫu khác nhau ở phủ định. Hãy kiểm tra lại “not” trước khi dùng.';}
    else if(articleOnly){meaningTitle='Giữ đúng ý, cần kiểm tra mạo từ';
      if(targetText.includes('the last part')&&missingArticles.includes('the'))meaningDetail='Ý “tôi bỏ lỡ phần cuối” vẫn rõ. Trong “the last part”, “part” là danh từ đếm được số ít và “the” chỉ đúng phần cuối của điều vừa nghe; bỏ “the” khiến cụm “last part” thiếu từ xác định và kém tự nhiên. Nếu anh đã nói “the”, có thể máy nhận dạng bỏ sót âm này.';
      else meaningDetail='Các từ nội dung và thứ tự đều khớp; khác biệt nằm ở mạo từ “'+missingArticles.join(', ')+'”. Câu mẫu dùng mạo từ để xác định danh từ; bỏ đi có thể khiến câu kém tự nhiên hoặc sai cấu trúc. Nếu anh đã nói, hãy thử kiểm tra lại bản nhận dạng.';
    }
    else if(beOnly){meaningTitle='Gần đúng ý, thiếu động từ be';meaningDetail='Các từ nội dung còn lại khớp, nhưng câu mẫu có “'+missingBe+'” để nối chủ ngữ với phần mô tả hoặc diễn tả thì. Nếu anh đã đọc từ này, máy có thể nhận dạng thiếu; nếu chưa, hãy thêm vào câu.';}
    else if(/\bkey point\b/.test(targetText)&&/\bmain content\b/.test(actualText)&&sameAction){meaningTitle='Gần đúng mục đích, lệch trọng tâm';meaningDetail='Anh đã nhờ người kia nhắc lại. “Main content” là nội dung chính nói chung; “key point” là một ý trọng tâm cụ thể. Trong tình huống này, “Could you repeat the main point?” hoặc câu mẫu sẽ tự nhiên và sát ý hơn.';}
    else if(/\bkey point\b/.test(targetText)&&/\bmain (point|idea)\b/.test(actualText)&&sameAction){meaningTitle='Gần đúng ý';meaningDetail='Anh vẫn nhờ nhắc lại ý chính. “Main point” hoặc “main idea” gần nghĩa “key point”; khác chữ không có nghĩa là nói sai.';}
    else if(sameAction){meaningTitle='Đúng hành động, cần xem chi tiết';meaningDetail='Phần mở lời và động từ “'+target[2]+'” khớp. Phần nội dung còn khác; hãy kiểm tra xem đối tượng hoặc mức độ anh nói có đúng tình huống không.';}
    return {score,missing,extra,moved,issues:speechGapIssues(live,target,meaning),tips:tips.slice(0,3),meaningTitle,meaningDetail};
  }
  /* HELPERS · giải thích từng chỗ thiếu / thừa / đổi từ so với câu mẫu (dùng chung cho mọi cụm) */
  function speechGapIssues(live, target, meaning) {
    const setOf=text=>new Set(text.split(' '));
    const MODAL={can:'khả năng hoặc xin phép thông thường',could:'lời nhờ/đề xuất mềm và lịch sự hơn can',would:'lời đề nghị hoặc giả định lịch sự',should:'lời khuyên hoặc điều nên làm',will:'quyết định hoặc dự định chắc chắn',shall:'lời đề nghị trang trọng',may:'khả năng thấp hoặc xin phép lịch sự',might:'khả năng thấp, không chắc',must:'điều bắt buộc hoặc kết luận chắc chắn'};
    const PREP={in:'trong một khoảng thời gian hoặc không gian',on:'vào ngày, trên bề mặt hoặc về một chủ đề',at:'tại một thời điểm hoặc điểm cụ thể',for:'cho ai, để làm gì hoặc trong bao lâu',of:'thuộc về hoặc một phần của',with:'cùng ai hoặc bằng cái gì',about:'về chủ đề nào',from:'từ đâu hoặc từ ai',by:'bằng cách nào hoặc trước thời hạn nào',into:'đi vào hoặc chuyển thành',over:'qua, trên hoặc xử lý lại',after:'sau khi',before:'trước khi',through:'xuyên qua hoặc thông qua',between:'giữa hai đối tượng',during:'trong suốt',without:'không có',within:'trong phạm vi',around:'khoảng hoặc xung quanh',under:'dưới hoặc trong điều kiện'};
    const CONJ={and:'nối thêm một ý',but:'đối lập hai ý',so:'chỉ kết quả hoặc mục đích',because:'nêu lý do',if:'đặt điều kiện',or:'đưa ra lựa chọn',then:'chỉ bước tiếp theo',than:'so sánh hơn',that:'mở mệnh đề hoặc chỉ định',while:'hai việc diễn ra cùng lúc'};
    const SOFT={just:'làm lời nói nhẹ đi (“chỉ là…”, “chỉ để…”) hoặc nhấn việc vừa mới xảy ra',really:'nhấn mạnh mức độ',actually:'đính chính hoặc nói điều thực sự',maybe:'cho thấy mức chắc chắn thấp',probably:'cho thấy khả năng khá cao nhưng chưa chắc',also:'thêm một ý nữa',still:'cho thấy việc vẫn tiếp diễn',already:'cho thấy việc đã xong sớm hơn dự kiến',only:'giới hạn phạm vi',even:'nhấn mạnh điều bất ngờ',quite:'mức độ khá, vừa phải',little:'giảm nhẹ mức độ',bit:'giảm nhẹ mức độ'};
    const DET=setOf('the a an this that these those my your our their his her its');
    const PRON=setOf('i you we they he she it me him us them');
    const WH=setOf('what where when why how who which whose');
    const AUX=setOf('do does did have has had');
    const BE=setOf('am is are was were be been being');
    const PARTICLE=setOf('up out off back down away over');
    const FILLER=setOf('um uh er ah hmm erm');
    const NEG=setOf('not no never');
    const strip=w=>w.replace(/(ing|ed|es|s|er|ly)$/,'');
    const dist=(a,b)=>{const t=Array.from({length:a.length+1},(_,k)=>[k,...Array(b.length).fill(0)]);for(let y=1;y<=b.length;y++)t[0][y]=y;for(let x=1;x<=a.length;x++)for(let y=1;y<=b.length;y++)t[x][y]=Math.min(t[x-1][y]+1,t[x][y-1]+1,t[x-1][y-1]+(a[x-1]===b[y-1]?0:1));return t[a.length][b.length];};
    const snippet=idx=>{const from=Math.max(0,idx-2),to=Math.min(target.length,idx+3);return target.slice(from,to).map((w,k)=>from+k===idx?'['+w+']':w).join(' ');};
    const why=meaning?' Ý của câu mẫu: “'+meaning+'”.':'';
    function missingNote(ev) {
      const w=ev.w,prev=target[ev.i-1]||'',next=target[ev.i+1]||'';
      if(w==='to'){
        if(DET.has(next)||PRON.has(next)||/^(everyone|someone|anyone|them|team|client|manager)$/.test(next))return 'Giới từ “to” nối hành động với người hoặc đích đến ('+(prev?prev+' ':'')+'to '+next+'). Thiếu “to”, câu mất đối tượng nhận hành động và nghe thiếu cấu trúc.';
        let note='“to” đứng trước động từ nguyên mẫu'+(next?' “'+next+'”':'')+' (to + V) và mang nghĩa “để/nhằm/việc”. Thiếu “to”, '+(prev&&next?'“'+prev+'” và “'+next+'” bị dính nhau':'cấu trúc bị đứt')+', câu sai ngữ pháp hoặc đổi nghĩa.';
        if(prev==='just'&&next)note+=' Ví dụ: “just to '+next+'” = “chỉ để '+next+'” (nói nhẹ, nêu mục đích); “just '+next+'” nghe như lời bảo “cứ '+next+' đi”.';
        else if(/^(going|want|need|have|has|had|used|able|try|trying|like|love|hope|plan|wait|ready)$/.test(prev))note+=' “'+prev+' to” là cụm đi cùng nhau, không tách “to” ra được.';
        return note;
      }
      if(w==='going'&&next==='to')return '“be going to + động từ” diễn tả dự định hoặc việc sắp làm. Thiếu “going to”, câu mất nghĩa tương lai/dự định và còn thiếu động từ chính.';
      if(w==='a'||w==='an')return 'Mạo từ “'+w+'” đứng trước danh từ đếm được số ít chưa xác định. Thiếu mạo từ làm cụm kém tự nhiên hoặc sai cấu trúc.';
      if(w==='the')return '“the” chỉ một đối tượng người nói và người nghe đều biết là cái nào. Thiếu “the” thì đối tượng thành chung chung. Âm “the” rất nhẹ nên máy cũng hay bỏ sót.';
      if(NEG.has(w))return 'Phủ định “'+w+'” đổi nghĩa ngược lại. Thiếu nó, câu thành khẳng định, ý hoàn toàn khác.';
      if(BE.has(w))return '“'+w+'” nối chủ ngữ với phần mô tả và cho biết thì'+(/ing$/.test(next)?' (be + V-ing: hành động đang diễn ra)':'')+'. Thiếu động từ be, câu không đủ cấu trúc.';
      if(AUX.has(w))return '“'+w+'” là trợ động từ giúp tạo câu hỏi, phủ định hoặc thì hoàn thành. Thiếu nó, câu mất cấu trúc hoặc mất thì (“đã làm xong”).';
      if(MODAL[w])return '“'+w+'” biểu thị '+MODAL[w]+'. Thiếu hoặc đổi modal làm đổi mức lịch sự và độ chắc chắn.';
      if(PRON.has(w)||/^(my|your|our|their|his|her|its)$/.test(w))return 'Thiếu “'+w+'”: tiếng Anh cần chủ ngữ hoặc từ sở hữu rõ để biết ai làm, của ai. Thiếu hoặc đổi ngôi sẽ đổi người thực hiện hay người sở hữu.';
      if(WH.has(w))return 'Từ hỏi “'+w+'” xác định thông tin đang hỏi. Thiếu hoặc đổi sẽ hỏi sang điều khác hoặc câu mất tính câu hỏi.';
      if(CONJ[w])return '“'+w+'” dùng để '+CONJ[w]+'. Thiếu nó, hai phần câu bị dính nhau và mối quan hệ giữa chúng không rõ.';
      if(SOFT[w])return '“'+w+'” '+SOFT[w]+'. Thiếu nó, câu vẫn còn ý chính nhưng giọng điệu đổi.'+(w==='just'?' Với “just”, người nói thường đang xin phép, nói nhẹ nhàng hoặc xác nhận nhanh.':'');
      if(PREP[w])return 'Giới từ “'+w+'” cho biết '+PREP[w]+'. Thiếu nó, cụm bị đứt quãng, câu kém tự nhiên hoặc đổi nghĩa.';
      if(PARTICLE.has(w)&&prev)return '“'+w+'” đi với “'+prev+'” tạo nghĩa riêng (“'+prev+' '+w+'”). Thiếu hoặc đổi tiểu từ sẽ thành nghĩa khác.';
      if(/^(this|that|these|those)$/.test(w))return '“'+w+'” chỉ đúng đối tượng đang nói tới. Thiếu nó, người nghe không biết nói về cái nào.';
      if(prev&&(DET.has(prev)||/^(little|bit|more|very|so)$/.test(prev)))return '“'+w+'” là từ chính sau “'+prev+'”: nó nói rõ đối tượng hoặc mức độ đang bàn tới. Thiếu thì cụm “'+prev+'…” bị hụt và câu mất ý cụ thể.'+why;
      if(prev==='to')return '“'+w+'” là động từ nguyên mẫu sau “to”: nó nói rõ hành động. Thiếu thì “to” đứng lơ lửng và câu mất ý chính.'+why;
      if(prev&&(MODAL[prev]||PRON.has(prev)||AUX.has(prev)||BE.has(prev)))return '“'+w+'” là từ chính đứng sau “'+prev+'” (thường là hành động hoặc nội dung chính). Thiếu thì câu có chủ ngữ nhưng hụt ý chính.'+why;
      return '“'+w+'” là từ mang nghĩa chính trong cụm này; thiếu thì câu mất đúng ý đó.'+why;
    }
    function extraNote(ev) {
      const w=ev.w;
      if(FILLER.has(w))return '“'+w+'” là từ đệm. Nói chuyện thật thì không sao, nhưng không thuộc câu mẫu; bỏ đi để câu gọn.';
      return 'Câu mẫu không có “'+w+'”. Thêm từ này có thể đổi ý, hoặc chỉ là máy nghe thừa. Nếu anh chủ ý thêm, hãy đối chiếu lại nghĩa câu mẫu.'+why;
    }
    function substitutionNote(want, said) {
      if(strip(want)===strip(said)||strip(want)===said||strip(said)===want)return 'Khác dạng từ: câu mẫu dùng “'+want+'”, bản nhận dạng là “'+said+'”. Đổi dạng từ là đổi ngữ pháp (số ít/nhiều, thì, -ing, so sánh hay trạng từ) và có thể đổi nghĩa.';
      if(PREP[want]&&PREP[said])return 'Giới từ khác nhau: “'+want+'” '+PREP[want]+'; “'+said+'” '+PREP[said]+'. Dùng sai giới từ thường làm cụm không tự nhiên hoặc đổi nghĩa.';
      if(MODAL[want]&&MODAL[said])return 'Khác sắc thái: “'+want+'” '+MODAL[want]+'; “'+said+'” '+MODAL[said]+'.';
      if(DET.has(want)&&DET.has(said))return 'Khác từ xác định: “'+want+'” và “'+said+'” chỉ đối tượng khác nhau (xác định/chưa xác định, của ai, cái nào).';
      if(PRON.has(want)&&PRON.has(said))return 'Đổi chủ thể hoặc đối tượng: “'+want+'” khác “'+said+'”, nên người làm hoặc người nhận hành động đổi theo.';
      if(BE.has(want)&&BE.has(said))return '“'+want+'” và “'+said+'” khác ngôi hoặc thì. Chọn dạng be đúng với chủ ngữ và thời điểm.';
      if(WH.has(want)&&WH.has(said))return 'Từ hỏi khác nhau: “'+want+'” và “'+said+'” hỏi hai loại thông tin khác nhau.';
      if(CONJ[want]&&CONJ[said])return 'Từ nối khác nhau: “'+want+'” '+CONJ[want]+'; “'+said+'” '+CONJ[said]+'.';
      if(want.length>=3&&said.length>=3&&dist(want,said)<=2)return 'Có thể đọc nhầm âm hoặc máy nghe nhầm “'+want+'” thành “'+said+'”. Hai từ khác nghĩa; hãy nghe mẫu rồi đọc chậm, tách rõ âm đầu và âm cuối.'+why;
      return 'Câu mẫu dùng “'+want+'” thay vì “'+said+'”. Hai từ khác nghĩa nên ý câu đổi.'+why;
    }
    const issues=[];
    for(let k=0;k<live.length&&issues.length<6;k++){
      const ev=live[k],nx=live[k+1];
      if(nx&&nx.t!==ev.t){
        const m=ev.t==='m'?ev:nx,e=ev.t==='e'?ev:nx;
        issues.push({kind:'swap',index:m.i,label:'Nói “'+e.w+'”, câu mẫu là “'+m.w+'”',context:'Trong câu mẫu: “'+snippet(m.i)+'”',detail:substitutionNote(m.w,e.w)});k++;continue;
      }
      if(ev.t==='m')issues.push({kind:'missing',index:ev.i,label:'Thiếu “'+ev.w+'”',context:'Trong câu mẫu: “'+snippet(ev.i)+'”',detail:missingNote(ev)});
      else issues.push({kind:'extra',label:'Thừa “'+ev.w+'”',context:'',detail:extraNote(ev)});
    }
    return issues;
  }
  /* HELPERS · tách từ dùng chung cho so khớp lời nói */
  function speechTokens(text) {
    return String(text||'').toLowerCase().replace(/[’‘]/g,"'").replace(/…/g,' ')
      .replace(/\bgonna\b/g,'going to').replace(/\bwanna\b/g,'want to').replace(/\blemme\b/g,'let me').replace(/\blet's\b/g,'let us')
      .replace(/\b(what|that|there|here|where|how|who|it|he|she)'s\b/g,'$1 is')
      .replace(/\b(i|you|we|they|he|she|it)'(m|re|ve|ll|d|s)\b/g,(_,subject,ending)=>subject+' '+({m:'am',re:'are',ve:'have',ll:'will',d:'would',s:'is'}[ending]))
      .replace(/\b(can't|cannot|don't|doesn't|didn't|won't|wouldn't|couldn't|shouldn't|isn't|aren't|wasn't|weren't)\b/g,word=>({"can't":'can not','cannot':'can not',"don't":'do not',"doesn't":'does not',"didn't":'did not',"won't":'will not',"wouldn't":'would not',"couldn't":'could not',"shouldn't":'should not',"isn't":'is not',"aren't":'are not',"wasn't":'was not',"weren't":'were not'}[word]))
      .match(/[a-z0-9]+/g)||[];
  }
  /* HELPERS · nhận định giao tiếp: câu anh nói có dùng được cho tình huống của cụm này không */
  function speechVerdict(phrase, spoken, siblingPatterns) {
    const target=speechTokens(phrase.en),said=speechTokens(spoken);
    const pattern=String(phrase.pattern||phrase.en);
    let frameTexts=pattern.split(/\s\/\s/).map(x=>x.trim());
    if(!/…|\.\.\./.test(pattern)){
      /* Cụm legacy chưa có khung: tách phần đại từ/đối tượng thành chỗ trống, và lấy vế mở đầu trước dấu phẩy làm khung */
      const en=String(phrase.en||'').trim(),derived=[];
      const slotted=en.replace(/\b(about|with|on|for|to|clarify|revisit|repeat|check|review|discuss|fix|send|share|explain|move|handle|update|see|do)\s+(it|this|that|them)\b/i,'$1 …');
      if(slotted!==en)derived.push(slotted);
      const lead=en.split(',')[0];if(lead!==en&&lead.trim().split(/\s+/).length>=2)derived.push(lead.trim()+' …');
      frameTexts=[...derived,...frameTexts];
    }
    const hasSlot=frameTexts.some(t=>/…|\.\.\./.test(t));
    const frames=frameTexts.map(alt=>({text:alt,tokens:speechTokens(alt.replace(/\.\.\./g,'…'))})).filter(f=>f.tokens.length);
    const subseq=(needle,hay)=>{const at=[];let k=0;for(let n=0;n<hay.length&&k<needle.length;n++)if(hay[n]===needle[k]){at.push(n);k++;}return k===needle.length?at:null;};
    const lcs=(a,b)=>{const t=Array.from({length:a.length+1},()=>Array(b.length+1).fill(0));for(let x=a.length-1;x>=0;x--)for(let y=b.length-1;y>=0;y--)t[x][y]=a[x]===b[y]?1+t[x+1][y+1]:Math.max(t[x+1][y],t[x][y+1]);return t[0][0];};
    const startsNear=(frame,hay,at)=>frame.text.trim().startsWith('…')||at[0]<=2;
    const frameHit=(frame,hay)=>{if(frame.tokens.length<2&&hay.length>frame.tokens.length+3)return null;const at=subseq(frame.tokens,hay);return at&&startsNear(frame,hay,at)?at:null;};
    // Khung chính của cụm (dùng frame khớp câu mẫu nhất)
    const main=frames.map(f=>({f,cov:lcs(f.tokens,target)/f.tokens.length,len:f.tokens.length})).sort((a,b)=>b.cov-a.cov||(/…/.test(b.f.text)-/…/.test(a.f.text))||b.len-a.len)[0]?.f||{text:phrase.en,tokens:target};
    const frameIdx=new Set(subseq(main.tokens,target)||target.map((_,n)=>n));
    const contentWords=list=>list.filter(w=>!SPEECH_STOP.has(w));
    const slotTarget=contentWords(target.filter((_,n)=>!frameIdx.has(n)));
    const negT=target.some(w=>w==='not'||w==='never'||w==='no'),negS=said.some(w=>w==='not'||w==='never'||w==='no');
    const targetText=target.join(' '),saidText=said.join(' ');
    const fnOf=text=>SPEECH_FUNCTIONS.find(g=>g.re.test(text));
    const fnT=fnOf(targetText),fnS=fnOf(saidText);
    const tip=String(phrase.memoryTip||'').trim();
    const missingFrame=(soft)=>{const lost=[];let k=0;for(const w of main.tokens){const at=said.indexOf(w,k);if(at<0)lost.push(w);else k=at+1;}return lost.length&&lost.length<main.tokens.length?(soft?' Muốn sát câu mẫu hơn thì dùng “'+lost.slice(0,4).join(', ')+'”.':' Cần sửa: thêm “'+lost.slice(0,4).join(', ')+'” (xem lý do bên dưới).'):'';};
    const base={frame:main.text,frameIdx:[...frameIdx],tip};
    const politeness=()=>{const soft=/^(could|would|may)$/;const t0=target.find(w=>/^(could|would|can|will|may)$/.test(w)),s0=said.find(w=>/^(could|would|can|will|may)$/.test(w));return t0&&s0&&soft.test(t0)&&!soft.test(s0)?' Câu mẫu dùng “'+t0+'” nên lịch sự hơn; “'+s0+'” vẫn dùng được nhưng hơi thẳng, hợp với đồng nghiệp thân.':'';};
    if(!said.length)return {...base,tier:'fix',tone:'fix',title:'Chưa nghe được câu nói',detail:'Hãy thử nói lại gần micro hơn.'};
    if(targetText===saidText)return {...base,tier:'exact',tone:'ok',title:'Chuẩn câu mẫu',detail:'Giờ thử đổi phần nội dung theo việc thật của anh — đó mới là lúc câu này thành của mình.'};
    if(negT!==negS)return {...base,tier:'risk',tone:'fix',title:'Có thể đổi nghĩa ngược lại',detail:'Câu mẫu '+(negT?'có':'không có')+' phủ định, câu anh nói thì '+(negS?'có':'không')+'. Người nghe sẽ hiểu ngược ý — cần sửa trước khi dùng.'};
    // 1. Đúng khung của chính cụm này, nội dung là của anh
    for(const f of frames){const at=frameHit(f,said);if(!at)continue;
      const rest=contentWords(said.filter((_,n)=>!at.includes(n)));
      if(/…/.test(f.text)&&!rest.length)return {...base,tier:'frame-empty',tone:'near',title:'Đúng khung, còn thiếu nội dung',detail:'Anh đã nói đúng khung “'+f.text+'” nhưng chưa nói vào chỗ “…” — người nghe chưa biết anh đang nói về việc gì. Thêm đối tượng cụ thể của anh vào.'};
      const own=rest.filter(w=>!slotTarget.includes(w));
      return {...base,tier:'frame',tone:'ok',title:own.length?'Dùng được — đúng khung, nội dung của anh':'Dùng được — đúng khung câu',detail:own.length?'Anh giữ khung “'+f.text+'” và tự thay nội dung (“'+own.slice(0,4).join(' ')+'”). Đây đúng là cách dùng thật: khung giữ cho câu tự nhiên, nội dung là việc của anh. Chỉ cần nội dung đúng tình huống.':'Khung “'+f.text+'” đã đủ; khác biệt nhỏ nằm ở phần nội dung, không ảnh hưởng cách dùng.'};
    }
    // 2. Khung khác nhưng cùng tình huống (cụm cùng ngăn)
    for(const text of siblingPatterns||[]){
      if(text===pattern)continue;
      for(const alt of text.split(/\s\/\s/)){const f={text:alt.trim(),tokens:speechTokens(alt.replace(/\.\.\./g,'…'))};if(f.tokens.length<2)continue;const at=frameHit(f,said);
        if(at)return {...base,tier:'alt',tone:'ok',title:'Dùng được — cách nói khác cùng tình huống',detail:'Câu anh dùng khung “'+f.text+'”, cũng là một cách nói tự nhiên trong tình huống này. Câu mẫu dùng “'+main.text+'”; biết thêm khung này để có nhiều lựa chọn khi nói.'+politeness()};
      }
    }
    // 3. Cùng chức năng giao tiếp (nhờ, xác nhận, đề xuất…)
    const sharesContent=contentWords(target).some(w=>said.includes(w));
    if(fnT&&fnS&&fnT.id===fnS.id&&(!fnT.generic||sharesContent)){
      const keep=slotTarget.filter(w=>said.includes(w)).length;
      return {...base,tier:'function',tone:'near',title:'Gần ý — người nghe vẫn hiểu anh muốn '+fnT.goal,detail:'Câu anh nói cùng mục đích với câu mẫu ('+fnT.goal+')'+(slotTarget.length&&keep<slotTarget.length?', nhưng thiếu ý cụ thể “'+slotTarget.filter(w=>!said.includes(w)).slice(0,4).join(' ')+'”':'')+'. Dùng được trong giao tiếp; để tự nhiên hơn, thử khung “'+main.text+'”.'+missingFrame(true)+politeness()};
    }
    // 4. Gần khung (thiếu vài từ khung)
    const cov=lcs(main.tokens,said)/Math.max(1,main.tokens.length);
    if(cov>=0.6)return {...base,tier:'partial',tone:'near',title:'Gần đúng khung, cần sửa vài từ',detail:'Anh đã có phần lớn khung “'+main.text+'”. Các từ khung bên dưới là phần làm câu đúng ngữ pháp và đúng ý — sửa chúng là câu dùng được ngay.'+missingFrame()};
    return {...base,tier:'fix',tone:'fix',title:'Chưa đúng ý cụm này',detail:'Cụm này dùng để: '+(phrase.vi?'“'+phrase.vi+'”':'nói đúng tình huống')+'. Khung cần nhớ là “'+main.text+'”'+(fnT?' ('+fnT.goal+')':'')+'. Nghe mẫu, nói khung trước, rồi mới thêm nội dung của anh.'};
  }
  const SPEECH_STOP=new Set('a an the to of in on at for with about from by and or but so is am are was were be been do does did have has had i you we they he she it me us them my your our their this that these those can could would will should may might must please just really very little bit some any there here what how why when where who which if then than as not no let make get go take give keep put first before after up out more also'.split(' '));
  const SPEECH_FUNCTIONS=[
    {id:'slower',goal:'nhờ nói chậm lại',re:/\b(slower|slow down|more slowly)\b/},
    {id:'repeat',goal:'nhờ nhắc lại',re:/\b(repeat|say (that|it) again|come again|pardon|one more time|missed (the|that|what|last))\b/},
    {id:'confirm',goal:'xác nhận lại thông tin',re:/\b(confirm|is that (correct|right)|did you mean|so you mean|make sure i (understand|got))\b/},
    {id:'clarify',goal:'hỏi rõ ý',re:/\b(clarify|what (exactly )?do you mean|explain|elaborate|not sure i (understand|follow)|simpler terms|more details)\b/},
    {id:'concern',goal:'nêu băn khoăn',re:/\b(concerned|worried|not sure about|have (a|some) concerns?|risk)\b/},
    {id:'agree',goal:'đồng ý / ghi nhận ý kiến',re:/\b(i agree|see your point|makes sense|good point|sounds good|fair point|exactly)\b/},
    {id:'disagree',goal:'không đồng ý nhẹ nhàng',re:/\b(do not agree|disagree|not convinced|see it differently|not sure that)\b/},
    {id:'revisit',goal:'để bàn lại sau',re:/\b(revisit|come back to|later|another time|park (this|that))\b/},
    {id:'reschedule',goal:'đổi lịch',re:/\b(reschedule|postpone|push (it|this|the \w+) back|move (it|this|the \w+|our \w+) to)\b/},
    {id:'opinion',goal:'hỏi ý kiến',re:/\b(what do you think|how do you feel|any thoughts|your thoughts|what is your (take|view))\b/},
    {id:'suggest',generic:true,goal:'đề xuất',re:/\b(how about|what about|why do not we|let us|maybe we (can|could|should)|we (should|could) (try|start|consider))\b/},
    {id:'help',generic:true,goal:'nhờ giúp',re:/\b(help me|give me a hand|would you mind|could you (please )?(check|send|share|look)|can you (please )?(check|send|share|look))\b/},
    {id:'thanks',goal:'cảm ơn',re:/\b(thank|thanks|appreciate)\b/},
    {id:'sorry',goal:'xin lỗi',re:/\b(sorry|apologi[sz]e)\b/}
  ];
  function speechComparison(id) {
    const phrase=shown(byId.get(id))||{};
    const expected=phrase.en||'';
    const result=speechMatch(expected,ui.transcript,phrase.vi||'');
    const siblings=[...new Set(PHRASES.filter(x=>x.subCategoryId===phrase.subCategoryId).map(x=>x.pattern).filter(Boolean))];
    const verdict=speechVerdict(phrase,ui.transcript,siblings);
    const okTier=['exact','frame','alt'].includes(verdict.tier);
    const frameSet=new Set(verdict.frameIdx);
    const isSlot=x=>x.kind!=='extra'?(x.index!=null&&!frameSet.has(x.index)):(okTier&&!/từ đệm/.test(x.detail));
    const fix=okTier?result.issues.filter(x=>!isSlot(x)&&x.kind!=='extra'):result.issues.filter(x=>!isSlot(x));
    const changed=result.issues.filter(x=>isSlot(x));
    const list=(items,cls,title,note)=>items.length?`<div class="speech-gaps ${cls}"><b>${title}</b><ol>${items.map(x=>`<li><strong>${esc(x.label)}</strong>${x.context?` <span>${esc(x.context)}</span>`:''}<p>${esc(cls==='is-slot'?'Phần nội dung, đổi được theo việc thật của anh. Chỉ cần đúng tình huống.':x.detail)}</p></li>`).join('')}</ol>${note?`<small>${note}</small>`:''}</div>`:'';
    return `<div class="speech-match"><div class="speech-verdict tone-${verdict.tone}"><b>${esc(verdict.title)}</b><p>${esc(verdict.detail)}</p><small>Khung câu của cụm này: “${esc(verdict.frame)}”${verdict.tip?` · ${esc(verdict.tip)}`:''}</small></div>`
      +list(fix,'is-fix',okTier?'Chỉnh nhỏ để tự nhiên hơn':'Cần sửa trong khung câu','Nếu anh chắc đã nói từ đó, có thể máy nhận dạng sót (nhất là các từ nhẹ như to, the, a); hãy thử nói rõ và chậm hơn.')
      +list(changed,'is-slot','Anh đã tự đổi nội dung','')
      +`<details class="speech-literal"><summary>Khớp chữ với câu mẫu: <strong>${result.score}%</strong></summary><div class="speech-match-track" role="progressbar" aria-valuenow="${result.score}" aria-valuemin="0" aria-valuemax="100" aria-label="Mức khớp chữ với câu mẫu"><span style="width:${result.score}%"></span></div><p>Câu mẫu: “${esc(expected)}”</p>${result.tips.length?`<ul>${result.tips.map(tip=>`<li>${esc(tip)}</li>`).join('')}</ul>`:''}<small>% chỉ đo độ giống chữ, không phải điểm giao tiếp. Mục tiêu là nói được ý bằng khung câu tự nhiên, không phải thuộc lòng từng chữ.</small></details></div>`;
  }
  function aiAnalysisPanel(id) {
    const a=ui.aiAnalysis;
    if(!a||a.phraseId!==id)return '';
    if(a.error)return `<div class="speech-ai-result is-error" role="status">${esc(a.error)} <button class="btn" data-action="analysis-retry" data-id="${esc(id)}">Thử lại</button></div>`;
    if(a.status!=='done'){
      const waiting=a.errorCode==='needs_login'?'Cần đăng nhập lại gói ChatGPT trên Mac để tiếp tục.':a.errorCode==='plan_limit'?'Gói ChatGPT đang hết hạn mức; job sẽ thử lại sau.':a.status==='running'?'Đang phân tích câu anh nói…':'Đang chờ worker trên Mac…';
      return `<div class="speech-ai-result" role="status"><b>${waiting}</b><p>Tiến độ học vẫn dùng được. Nếu Mac ngủ, kết quả sẽ có khi Mac hoạt động lại.</p><button class="btn" data-action="analysis-refresh" data-id="${esc(id)}">Kiểm tra kết quả</button></div>`;
    }
    const v=a.result||{},labels={usable:'Dùng được trong tình huống',near:'Gần đúng, cần chỉnh',needs_fix:'Cần sửa trước khi dùng',uncertain:'Chưa đủ căn cứ'};
    const issues=Array.isArray(v.grammarIssues)?v.grammarIssues:[];
    return `<div class="speech-ai-result" role="status"><div class="speech-ai-heading"><b>ChatGPT · ${esc(labels[v.verdict]||labels.uncertain)}</b><small>Gợi ý theo bản nhận dạng, không chấm phát âm</small></div><p><b>Ý anh nói:</b> ${esc(v.intent)}</p><p><b>Đúng ngữ cảnh?</b> ${esc(v.contextFit)}</p>${issues.length?`<div><b>Chỗ cần sửa</b><ul>${issues.map(x=>`<li><b>${esc(x.spoken)}</b> → ${esc(x.correction)}. ${esc(x.why)}</li>`).join('')}</ul></div>`:''}<p><b>Độ tự nhiên:</b> ${esc(v.naturalness)}</p>${v.revisedSentence?`<p><b>Câu sửa giữ ý anh:</b> ${esc(v.revisedSentence)}</p>`:''}${v.alternative?`<p><b>Cách nói khác:</b> ${esc(v.alternative)}</p>`:''}${v.uncertainty?`<small>${esc(v.uncertainty)}</small>`:''}</div>`;
  }
  async function refreshAiAnalysis(id) {
    const a=ui.aiAnalysis;
    if(!a||a.phraseId!==id||!a.jobId)return;
    try{
      const job=await window.TOMENG_CLOUD_SYNC.requestSpeaking('GET',{id:a.jobId});
      if(ui.aiAnalysis!==a)return;
      a.status=job.status;a.errorCode=job.error_code;a.error=job.status==='failed'?'Phân tích chưa hoàn tất. Anh có thể thử lại; tiến độ học không thay đổi.':'';
      if(job.status==='done')a.result=job.result;
      render();
      if(['pending','running'].includes(job.status)&&a.polls++<24)a.timer=setTimeout(()=>refreshAiAnalysis(id),5000);
    }catch(error){if(ui.aiAnalysis===a){a.error=error?.message||'Chưa đọc được kết quả.';render();}}
  }
  async function submitAiAnalysis(id) {
    const text=String($('#speech-transcript-edit')?.value||ui.transcript||'').trim();
    if(!text||text.length>600){toast('Câu nói cần từ 1 đến 600 ký tự.');return;}
    if(!window.TOMENG_CLOUD_SYNC?.requestSpeaking){toast('Dịch vụ phân tích chưa sẵn sàng.');return;}
    ui.transcript=text;
    const a={phraseId:id,transcript:text,status:'pending',polls:0,jobId:null,result:null,error:'',errorCode:null};
    ui.aiAnalysis=a;render();
    try{
      const requestKey=window.crypto?.randomUUID?.();
      if(!requestKey)throw new Error('Trình duyệt chưa hỗ trợ tạo mã yêu cầu an toàn.');
      const job=await window.TOMENG_CLOUD_SYNC.requestSpeaking('POST',{phraseId:id,transcript:text,requestKey});
      if(ui.aiAnalysis!==a)return;
      a.jobId=job.id;a.status=job.status;render();
      a.timer=setTimeout(()=>refreshAiAnalysis(id),1000);
    }catch(error){if(ui.aiAnalysis===a){a.error=error?.message||'Chưa gửi được yêu cầu phân tích.';render();}}
  }
  function speechFeedback(id) {
    if(ui.speakingId!==id)return '';
    const active=!!window._tomengRecognition;
    const content=ui.speechError
      ? `<p>${esc(ui.transcript||'Chưa nhận được câu nói. Anh có thể thử lại.')}</p>`
      : active
        ? `<b>${ui.speechStopping?'Đang chốt kết quả…':'Đang nghe…'}</b><p>${ui.speechInterim?'Đang nhận: “'+esc(ui.speechInterim)+'”':'Hãy nói câu tiếng Anh.'}</p><small>Nhấn Dừng khi đọc xong. Chỉ lượt nói cuối cùng được dùng để so khớp.</small>`
        : ui.transcript
          ? `<b>Máy nghe anh nói</b><p>“${esc(ui.transcript)}”</p><label class="speech-transcript-label">Sửa bản nhận dạng nếu máy nghe sai<textarea id="speech-transcript-edit" rows="2" maxlength="600">${esc(ui.aiAnalysis?.phraseId===id?ui.aiAnalysis.transcript:ui.transcript)}</textarea></label><button class="btn btn-dark" data-action="analysis-submit" data-id="${esc(id)}" ${ui.aiAnalysis&&!ui.aiAnalysis.error&&ui.aiAnalysis.status!=='done'?'disabled':''}>Phân tích bằng ChatGPT</button>${aiAnalysisPanel(id)}${speechComparison(id)}`
          : '';
    return content?`<div class="speech-feedback${ui.speechError?' is-error':''}" role="status" aria-live="polite">${content}</div>`:'';
  }
  function stopSpeech(id) {
    const rec=window._tomengRecognition;
    if(!rec||ui.speakingId!==id||ui.speechStopping)return;
    ui.speechStopping=true;render();
    try{rec.stop();if(window._tomengRecognition===rec){rec._tomengStopTimer=setTimeout(()=>{if(window._tomengRecognition===rec){try{rec.abort?.();}catch{}rec.onend?.();}},2500);rec._tomengStopTimer.unref?.();}}
    catch{try{rec.abort?.();}catch{}rec.onend?.();}
  }
  function startSpeech(id) {
    if(!byId.has(id))return;
    if(window._tomengRecognition&&ui.speakingId===id){stopSpeech(id);return;}
    const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
    ui.aiAnalysis=null;ui.speakingId=id;ui.transcript='';ui.speechFinal='';ui.speechInterim='';ui.speechStopping=false;ui.speechError=false;
    if(!Speech){ui.speechError=true;ui.transcript='Trình duyệt chưa hỗ trợ nhận dạng giọng nói.';render();return;}
    const previous=window._tomengRecognition;
    window._tomengRecognition=null;
    if(previous){clearTimeout(previous._tomengIdleTimer);clearTimeout(previous._tomengStopTimer);try{previous.abort?.();}catch{}}
    if('speechSynthesis'in window){try{window.speechSynthesis.cancel();}catch{}}
    const rec=new Speech();rec.lang='en-US';rec.interimResults=true;rec.continuous=false;rec.maxAlternatives=1;
    const clearTimers=()=>{clearTimeout(rec._tomengIdleTimer);clearTimeout(rec._tomengStopTimer);};
    const armIdleTimer=()=>{clearTimeout(rec._tomengIdleTimer);rec._tomengIdleTimer=setTimeout(()=>{if(window._tomengRecognition!==rec||ui.speechStopping)return;try{rec.abort?.();}catch{}rec.onend?.();},15000);rec._tomengIdleTimer.unref?.();};
    rec.onresult=event=>{
      if(window._tomengRecognition!==rec)return;
      /* Chỉ giữ lượt nói cuối: bỏ các đoạn trước (kể cả đọc sai) để không cộng dồn vào kết quả. */
      let lastText='',lastIsFinal=true;
      for(let n=event.results.length-1;n>=0;n--){
        const result=event.results[n],part=String(result?.[0]?.transcript||'').trim();
        if(part){lastText=part;lastIsFinal=!!result.isFinal;break;}
      }
      ui.speechFinal=lastText;ui.speechInterim=lastIsFinal?'':lastText;armIdleTimer();render();
    };
    rec.onerror=event=>{
      if(window._tomengRecognition!==rec)return;
      if(ui.speechFinal&&event.error!=='not-allowed'&&event.error!=='service-not-allowed'){rec.onend();return;}
      clearTimers();window._tomengRecognition=null;ui.speechStopping=false;ui.speechError=true;
      ui.transcript=event.error==='not-allowed'?'Micro chưa được cấp quyền. Hãy bật quyền micro rồi thử lại.':event.error==='no-speech'?'Chưa nghe được câu nói. Hãy thử lại gần micro hơn.':`Không nhận được câu nói (${event.error||'unknown'}). Hãy thử lại.`;
      ui.speechInterim='';try{rec.abort?.();}catch{}render();
    };
    rec.onend=()=>{
      if(window._tomengRecognition!==rec)return;
      clearTimers();
      window._tomengRecognition=null;ui.speechStopping=false;
      ui.transcript=String(ui.speechFinal||'').trim();ui.speechInterim='';
      if(ui.transcript){
        store.speakingPracticed=[...new Set([...store.speakingPracticed,id])];
        const session=store.activeSession;
        if(ui.page==='learn'&&session?.phase==='review'&&session.reviewPhraseIds?.[session.reviewIndex]===id)session.revealed=true;
        else if(ui.page==='learn'&&session?.phase==='learn'&&phraseIdsForSession(activeLesson())[session.learnIndex]===id)session.revealed=true;
        else if(ui.page==='learn'&&session?.phase==='quick'&&phraseIdsForSession(activeLesson())[session.recallIndex]===id)session.recallRevealed=true;
        else if(ui.page==='practice')ui.revealed=true;
        save();
      }else{ui.speechError=true;ui.transcript='Chưa nhận được câu nói. Hãy thử lại và kiểm tra quyền micro của Safari.';}
      render();
    };
    window._tomengRecognition=rec;
    try{rec.start();armIdleTimer();}catch{clearTimers();window._tomengRecognition=null;ui.speechError=true;ui.transcript='Không mở được micro. Hãy kiểm tra quyền micro rồi thử lại.';}
    render();
  }
  function migrateImportedStore(data) {
    const result=emptyStore(),fingerprints=window.TOMENG_V2_FINGERPRINTS||{};
    const newByEnglish=new Map(PHRASES.map(p=>[p.en.trim().toLocaleLowerCase('en-US'),p.id]));
    const unresolved=[];
    const mapId=id=>{
      if(typeof id!=='string')return null;
      if(/^p\d{3}$/.test(id)&&Number(id.slice(1))<=150)return byId.has(id)?id:null;
      const en=fingerprints[id],mapped=en&&newByEnglish.get(en.trim().toLocaleLowerCase('en-US'));
      if(!mapped)unresolved.push(id);
      return mapped||null;
    };
    result.saved=[...new Set((data.saved||[]).map(mapId).filter(Boolean))];
    result.learned=[...new Set((data.learned||[]).map(mapId).filter(Boolean))];
    result.speakingPracticed=[];result.selfReportedPractice=[...new Set([...(data.selfReportedPractice||[]),...(data.speakingPracticed||[])].map(mapId).filter(Boolean))];
    for(const [id,review] of Object.entries(data.reviews||{})){const mapped=mapId(id);if(mapped)result.reviews[mapped]=review;}
    for(const [id,edit] of Object.entries(data.contentEdits||{})){const mapped=mapId(id);if(mapped)result.contentEdits[mapped]=edit;}
    const archivedCompletions={};for(const [id,completion] of Object.entries(data.completions||{})){const lesson=lessonById.get(id),legacyLesson=LEGACY_V3_PLAN?.lessons.find(item=>item.id===id);if(lesson&&completion&&!completion.migrated){if(lesson.day<=30&&completion.date)result.completions[id]={...completion,catalogCandidatePhraseIds:lessonCandidates(lesson),phraseIds:lesson.phraseIds,planVersion:CURRENT_PLAN_VERSION};else archivedCompletions[id]={...completion,catalogCandidatePhraseIds:(legacyLesson?.phraseIds||[]).map(mapId).filter(Boolean),phraseIds:(legacyLesson?.phraseIds||[]).map(mapId).filter(Boolean),archivedReason:'v2-import-plan-archived'};}}
    result.sessions=(Array.isArray(data.sessions)?data.sessions:[]).map(session=>{const snapshot=Array.isArray(session.practicedPhraseIds)&&session.practicedPhraseIds.length?session.practicedPhraseIds:session.phraseIds,ids=Array.isArray(snapshot)?snapshot.map(mapId).filter(Boolean):null;return {...session,...(ids?.length?{phraseIds:ids,practicedPhraseIds:ids}:{}),...(Array.isArray(session.newPhraseIds)?{newPhraseIds:session.newPhraseIds.map(mapId).filter(Boolean)}:{}),planVersion:session.planVersion||'v2-fingerprints'};});
    const v2Plan=new Map((LEGACY_V3_PLAN?.lessons||[]).map(item=>[item.id,item])),session=data.activeSession,sessionLesson=v2Plan.get(session?.lessonId),reviewLesson=v2Plan.get(session?.reviewLessonId);
    if(session&&sessionLesson){result.activeSession={...session,phraseIds:(session.phraseIds||sessionLesson.phraseIds).map(mapId).filter(Boolean),reviewPhraseIds:(session.reviewPhraseIds||reviewLesson?.phraseIds||[]).map(mapId).filter(Boolean),learnedViewed:(session.learnedViewed||[]).map(mapId).filter(Boolean),reviewDone:(session.reviewDone||[]).map(mapId).filter(Boolean),recallDone:(session.recallDone||[]).map(mapId).filter(Boolean),planVersion:'native-v2-import'};}
    result.track=['everyday','workplace','mixed'].includes(data.track)?data.track:'mixed';result.speechRate=data.speechRate===.8?.8:1;
    result.activityDates=[...new Set([...Object.values(result.completions).map(x=>x.date),...result.sessions.map(x=>x?.date)].filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x||'')))].sort();
    result.streak=streakForDates(result.activityDates);
    result.lastCompletedLessonId=newestCompletedId(result.completions);
    result.accent=data.accent||'en-US';
    result.migration={fromImport:true,sourceContentVersion:'v2-fingerprints',unresolvedIds:[...new Set(unresolved)],migratedAt:new Date().toISOString(),archivedCompletions};result.introducedPhraseIds=introducedFromEvidence(result);
    return result;
  }
  function migrateNativeImportedStore(data,sourceVersion) {
    const plan=LEGACY_PLANS.find(item=>item.version===sourceVersion);
    if(!plan)throw new Error(`Không nhận diện được lesson plan của backup ${sourceVersion}. Dữ liệu hiện tại chưa bị thay đổi.`);
    const oldLessons=new Map(plan.lessons.map(lesson=>[lesson.id,lesson])),result=normaliseStore(data),archivedCompletions={...(result.migration?.archivedCompletions||{})};
    result.selfReportedPractice=[...new Set([...result.selfReportedPractice,...result.speakingPracticed])];result.speakingPracticed=[];
    for(const [id,completion] of Object.entries(result.completions)){
      const oldIds=completion?.catalogCandidatePhraseIds||completion?.phraseIds||oldLessons.get(id)?.phraseIds||[],newIds=lessonById.get(id)?.phraseIds||[];
      if(oldIds.length!==5||oldIds.slice().sort().join('|')!==newIds.slice().sort().join('|')){archivedCompletions[id]={...completion,catalogCandidatePhraseIds:oldIds,archivedReason:'imported-lesson-plan-changed',sourcePlan:sourceVersion};delete result.completions[id];}
      else result.completions[id]={...completion,catalogCandidatePhraseIds:oldIds,planVersion:CURRENT_PLAN_VERSION};
    }
    result.sessions=result.sessions.map(session=>{const snapshot=actualSessionSnapshot(session);return {...session,...(snapshot?{phraseIds:[...snapshot],practicedPhraseIds:[...snapshot]}:{}),planVersion:session.planVersion||sourceVersion};});
    const session=result.activeSession,legacy=oldLessons.get(session?.lessonId);
    if(session&&legacy){session.phraseIds=[...(session.phraseIds?.length===5?session.phraseIds:legacy.phraseIds)];session.newPhraseIds=[...(Array.isArray(session.newPhraseIds)?session.newPhraseIds:session.phraseIds)];session.reviewPhraseIds=[...(session.reviewPhraseIds?.length===5?session.reviewPhraseIds:oldLessons.get(session.reviewLessonId)?.phraseIds||[])];session.planVersion=sourceVersion;session.scenarioSnapshot=session.scenarioSnapshot||legacy;}
    result.migration={...(result.migration||{}),fromImport:true,sourceContentVersion:sourceVersion,archivedCompletions,migratedAt:new Date().toISOString()};
    rebuildProgress(result);
    return result;
  }
  function exportData() { const payload={app:'TomEng',schemaVersion:7,contentVersion:CONTENT_VERSION,exportedAt:new Date().toISOString(),data:store};const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`tomeng-backup-${dateKey()}.json`;a.click();URL.revokeObjectURL(a.href);toast(persistenceWarning?'Đã tải backup tạm. Tiến độ vẫn chưa lưu trên thiết bị.':'Đã tải bản sao lưu.'); }
  function rollbackMigration() { const planSnapshot=safeRead(store.migration?.planMigrationBackupKey),snapshot=safeRead(BACKUP_KEY);if(!planSnapshot&&!snapshot){toast('Không tìm thấy snapshot migration.');return;}if(!window.confirm('TomEng sẽ lưu trạng thái hiện tại rồi khôi phục snapshot trước migration. Tiếp tục?'))return;try{localStorage.setItem(`tomeng_before_rollback_${Date.now()}`,JSON.stringify({createdAt:new Date().toISOString(),v3:safeRead(V3_KEY)}));if(planSnapshot?.store){localStorage.setItem(V3_KEY,JSON.stringify(planSnapshot.store));window.location.reload();return;}for(const [field,key] of [['engine',PREVIOUS_ENGINE_KEY],['v2',KEY],['v1',OLD_KEY]])if(Object.prototype.hasOwnProperty.call(snapshot,field)){if(snapshot[field])localStorage.setItem(key,JSON.stringify(snapshot[field]));else localStorage.removeItem(key);}localStorage.removeItem(V3_KEY);window.location.reload();}catch{toast('Không thể hoàn tác vì bộ nhớ trình duyệt không cho phép ghi. Hãy tải bản sao lưu JSON trước.');} }
  async function refreshApp() {
    if(!navigator.serviceWorker){window.location.reload();return;}
    const registration=await navigator.serviceWorker.getRegistration();
    if(!registration){window.location.reload();return;}
    let changed=false;
    navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!changed){changed=true;window.location.reload();}},{once:true});
    await registration.update();
    if(registration.waiting)registration.waiting.postMessage({type:'SKIP_WAITING'});
    setTimeout(()=>{if(!changed)window.location.reload();},1500);
  }
  function importFile(file) {
    const reader=new FileReader();
    reader.onload=()=>{
      try{
        const payload=JSON.parse(reader.result),data=payload.data||payload;
        if(payload.app&&payload.app!=='TomEng')throw new Error('Tệp không phải bản sao lưu TomEng.');
        if(!data||!Array.isArray(data.saved)||!Array.isArray(data.learned)||!data.completions||!data.reviews)throw new Error('Thiếu trường dữ liệu bắt buộc.');
        if(![...data.saved,...data.learned].every(id=>typeof id==='string'))throw new Error('Danh sách bookmark hoặc learned bị lỗi.');
        if(!Object.entries(data.completions).every(([id,r])=>lessonById.has(id)&&r&&Number.isInteger(r.day)&&r.day>=1&&r.day<=META.lessons.length))throw new Error('Dữ liệu trang học không hợp lệ.');
        if(!Object.entries(data.reviews).every(([id,r])=>typeof id==='string'&&r&&/^\d{4}-\d{2}-\d{2}$/.test(r.dueDate)&&Number.isFinite(r.interval)&&r.interval>=0))throw new Error('Lịch ôn không hợp lệ.');
        if(data.activeSession&&(!lessonById.has(data.activeSession.lessonId)||!['review','learn','quick','apply'].includes(data.activeSession.phase)))throw new Error('Phiên học đang lưu không hợp lệ.');
        const schema=Number(payload.schemaVersion??data.schemaVersion),version=payload.contentVersion||data.contentVersion;
        if(payload.schemaVersion!==undefined&&data.schemaVersion!==undefined&&Number(payload.schemaVersion)!==Number(data.schemaVersion))throw new Error('Schema ở đầu tệp và dữ liệu backup không khớp.');
        if(payload.contentVersion&&data.contentVersion&&payload.contentVersion!==data.contentVersion)throw new Error('Version ở đầu tệp và dữ liệu backup không khớp.');
        let imported,sourceLabel;
        if(schema===7&&version===CONTENT_VERSION){imported=normaliseStore(data);sourceLabel='V3.4';}
        else if(schema===6&&version==='native-v3.3'){imported=migrateNativeImportedStore(data,version);sourceLabel='V3.3';}
        else if(schema===5&&version==='native-v3.2'){imported=migrateNativeImportedStore(data,version);sourceLabel='V3.2';}
        else if(schema===4&&['native-v3','native-v3.1'].includes(version)){imported=migrateNativeImportedStore(data,version);sourceLabel=version;}
        else if(schema<=3){imported=migrateImportedStore(data);sourceLabel='V2';}
        else throw new Error(`Backup schema ${schema} / ${version||'không rõ version'} chưa được hỗ trợ. Dữ liệu hiện tại chưa bị thay đổi.`);
        const preview=`Sẽ khôi phục ${data.saved.length} bookmark, ${Object.keys(imported.completions).length} trang được giữ đúng nội dung, ${Object.keys(imported.migration?.archivedCompletions||{}).length} trang cũ lưu trong archive và ${Object.keys(imported.reviews).length} lịch ôn từ backup ${sourceLabel}. Dữ liệu hiện tại được sao lưu trước. Tiếp tục?`;
        if(!window.confirm(preview))return;
        const beforeKey=`tomeng_before_import_${Date.now()}`,before=JSON.stringify(store),previousRaw=localStorage.getItem(V3_KEY);
        writeVerified(beforeKey,before);
        writeVerified(`tomeng_import_original_${Date.now()}`,JSON.stringify(payload));
        writeTransactionally(V3_KEY,imported,previousRaw);
        store=imported;toast('Đã khôi phục dữ liệu.');render();
      }catch(e){toast(e.message||'Tệp không hợp lệ, chưa thay đổi dữ liệu.');}
    };
    reader.readAsText(file);
  }

  document.addEventListener('click',(event)=>{
    if(migrationBlockedMessage)return;
    const target=event.target.closest('[data-page],[data-action],[data-track],[data-category],[data-filter],[data-subfilter],[data-view-mode],[data-open],[data-rating],[data-new-rating],[data-mastery-rating],[data-intent],[data-family],[data-mark],[data-due-reveal],[data-due-rating],[data-learned-filter],[data-learned-practice],[data-vocabulary-scope]');if(!target)return;
    if(target.dataset.page)return go(target.dataset.page);
    if(target.dataset.track){const s=store.activeSession,untouched=s&&s.mode!=='mastery'&&s.reviewIndex===0&&s.learnIndex===0&&s.recallIndex===0&&!s.reviewDone?.length&&!s.learnedViewed?.length&&!s.recallDone?.length;store.track=target.dataset.track;if(untouched){store.activeSession=null;ensureSession();}else if(s)toast('Giữ nguyên phiên đang học; track mới áp dụng khi mở trang tiếp theo.');save();return render();}
    if(target.dataset.category){ui.libraryLimit=60;ui.query='';ui.category=target.dataset.category;ui.subcategory='all';return go('library');}
    if(target.dataset.filter){ui.libraryLimit=60;ui.query='';ui.category=target.dataset.filter;ui.subcategory='all';return render();}
    if(target.dataset.subfilter){ui.libraryLimit=60;ui.subcategory=target.dataset.subfilter;return render();}
    if(target.dataset.viewMode){ui.libraryLimit=60;ui.patternView=target.dataset.viewMode==='patterns';return render();}
    if(target.dataset.open){ui.modalReturnFocus=target;ui.selected=target.dataset.open;modal();return;}
    if(target.dataset.family){ui.modalReturnFocus=target;ui.familyId=target.dataset.family;render();return;}
    if(target.dataset.intent){ui.rescueIntent=target.dataset.intent;return render();}
    if(target.dataset.rating){const p=byId.get(target.dataset.id);if(p)advanceReview(p,target.dataset.rating);return;}
    if(target.dataset.newRating){const p=byId.get(target.dataset.id);if(p)advanceRecall(p,target.dataset.newRating);return;}
    if(target.dataset.masteryRating){const p=byId.get(target.dataset.id);if(p)advanceMastery(p,target.dataset.masteryRating);return;}
    if(target.dataset.learnedFilter){ui.learnedFilter=target.dataset.learnedFilter;ui.learnedLimit=60;return render();}if(target.dataset.vocabularyScope){ui.vocabularyScope=target.dataset.vocabularyScope;return render();}
    if(target.dataset.learnedPractice){const g=learnedGroups();return startLearnedPractice(target.dataset.learnedPractice,g[ui.learnedFilter]||g.all);}
    if(target.dataset.dueReveal){ui.dueRevealed=target.dataset.dueReveal;return render();}
    if(target.dataset.dueRating){ratePhrase(target.dataset.id,target.dataset.dueRating);ui.dueRevealed=null;save();return render();}
    if(target.dataset.mark){const s=store.activeSession,p=byId.get(target.dataset.id);if(s&&p){advanceNew(p,target.dataset.mark);return;}}
    const action=target.dataset.action;
    if(action==='continue'){if(store.activeSession){go('learn');}else if(store.introducedPhraseIds.length===PHRASES.length){if(ensureMasterySession())go('learn');else go('due');}else{const next=ensureSession();if(next)go('learn');else if(sessionAllocationError)toast(sessionAllocationError);else go('due');}}
    if(action==='random'){ui.modalReturnFocus=target;ui.selected=PHRASES[Math.floor(Math.random()*PHRASES.length)]?.id;modal();}
    if(action==='save'){event.stopPropagation();toggleSave(target.dataset.id);}
    if(action==='retry-save'){if(save())toast('Tiến độ đã được lưu trên thiết bị.');return render();}
    if(action==='export-pending'){exportData();return;}
    if(action==='save-edit'){const id=target.dataset.id;store.contentEdits[id]={en:$('#edit-en')?.value?.trim()||byId.get(id).en,vi:$('#edit-vi')?.value?.trim()||byId.get(id).vi,context:$('#edit-context')?.value?.trim()||byId.get(id).context,follow:$('#edit-follow')?.value?.trim()||byId.get(id).follow};if(save())toast('Đã lưu bản nháp biên tập trên thiết bị.');modal();}
    if(action==='speak')speak(target.dataset.id);
    if(action==='listening-play'){const p=byId.get(ui.listeningId)||PHRASES[150];ui.listeningId=p.id;ui.listeningHeard=false;ui.listeningRevealed=false;const request=++ui.listeningRequest;if(!speak(p.id,()=>{if(request===ui.listeningRequest&&ui.page==='listening'){ui.listeningHeard=true;render();}}))return;return render();}
    if(action==='listening-reveal'&&ui.listeningHeard){ui.listeningRevealed=true;return render();}
    if(action==='listening-next'){ui.listeningRequest++;if('speechSynthesis'in window)speechSynthesis.cancel();const i=PHRASES.findIndex(p=>p.id===ui.listeningId);ui.listeningId=PHRASES[(i+1)%PHRASES.length].id;ui.listeningHeard=false;ui.listeningRevealed=false;return render();}
    if(action==='conversation-next'){const lesson=store.activeSession?activeLesson():lessonForNew()||lessonsForTrack().find(x=>!store.completions[x.id])||META.lessons[0];ui.conversationIndex=(ui.conversationIndex+1)%lesson.phraseIds.length;ui.revealed=false;return render();}
    if(action==='scenario-complete'){const s=store.activeSession;if((s?.phase==='apply'&&s.recallDone?.length===5)||(s?.phase==='mastery-apply'&&s.masteryDone?.length===s.phraseIds.length)){s.applicationPracticed=true;finishSession();return render();}}
    if(action==='library-more'){ui.libraryLimit=(ui.libraryLimit||60)+60;return render();}
    if(action==='mark-known'||action==='mark-practice'){const id=target.dataset.id;if(byId.has(id)){const good=action==='mark-known';ratePhrase(id,good?'good':'again');store.learned=good?[...new Set([...store.learned,id])]:store.learned.filter(x=>x!==id);if(save())toast(good?'Đã ghi nhận nhớ câu.':'Đã đưa câu vào lịch ôn ngày mai.');}}
    if(action==='speed'){store.speechRate=store.speechRate===.8?1:.8;if(save())toast(`Tốc độ đọc ${store.speechRate}×`);modal();}
    if(action==='reveal'){if(ui.page==='learn'&&store.activeSession)store.activeSession.revealed=!store.activeSession.revealed;else ui.revealed=!ui.revealed;save();render();}
    if(action==='quick-reveal'){store.activeSession.recallRevealed=true;save();render();}
    if(action==='mastery-reveal'){if(store.activeSession?.mode==='mastery'&&store.activeSession.phase==='mastery')store.activeSession.masteryRevealed=true;save();render();}
    if(action==='learned-reveal'){ui.learnedReveal=!ui.learnedReveal;return render();}
    if(action==='learned-more'){ui.learnedLimit=(ui.learnedLimit||60)+60;return render();}
    if(action==='learned-random'){const g=learnedGroups(),list=g[ui.learnedFilter]||g.all;if(list.length)return startLearnedPractice(list[Math.floor(Math.random()*list.length)],list);return;}
    if(action==='practice-random'){const src=ui.practicePool?.length?ui.practicePool.filter(id=>id!==ui.speakingId):PHRASES.map(p=>p.id);ui.speakingId=src.length?src[Math.floor(Math.random()*src.length)]:ui.speakingId;ui.revealed=false;ui.transcript='';render();}
    if(action==='mic')startSpeech(target.dataset.id);
    if(action==='analysis-submit'||action==='analysis-retry')submitAiAnalysis(target.dataset.id);
    if(action==='analysis-refresh')refreshAiAnalysis(target.dataset.id);
    if(action==='export'||action==='backup')exportData();
    if(action==='refresh')refreshApp().catch(()=>toast('Chưa kiểm tra được bản mới. Thử lại khi có mạng.'));
    if(action==='rollback-migration')rollbackMigration();
    if(action==='copy'){const p=shown(byId.get(target.dataset.id));navigator.clipboard?.writeText(p?.en||'').then(()=>toast('Đã copy câu tiếng Anh.')).catch(()=>toast('Trình duyệt chưa cho phép copy.'));}
    if(action==='close-modal'&&(target===event.target||target.tagName==='BUTTON')){ui.selected=null;modal();ui.modalReturnFocus?.focus?.();ui.modalReturnFocus=null;}
    if(action==='close-family'&&(target===event.target||target.tagName==='BUTTON')){ui.familyId=null;render();ui.modalReturnFocus?.focus?.();ui.modalReturnFocus=null;}
  });
  document.addEventListener('input',(event)=>{if(migrationBlockedMessage)return;if(event.target.id==='global-search'){ui.libraryLimit=60;ui.query=event.target.value;ui.page='library';ui.category=ui.query.trim()?'all':(META.categories[0]?.id||'all');ui.subcategory='all';clearTimeout(ui.searchTimer);ui.searchTimer=setTimeout(render,100);}if(event.target.id==='rescue-search'){ui.rescueQuery=event.target.value;render();}if(event.target.id==='vocabulary-search'){ui.vocabularyQuery=event.target.value;render();}});
  document.addEventListener('change',(event)=>{if(!migrationBlockedMessage&&event.target.id==='import-file'&&event.target.files?.[0])importFile(event.target.files[0]);});
  document.addEventListener('keydown',(event)=>{if(event.key==='Escape'){if(ui.selected){ui.selected=null;modal();ui.modalReturnFocus?.focus?.();ui.modalReturnFocus=null;}else if(ui.familyId){ui.familyId=null;render();ui.modalReturnFocus?.focus?.();ui.modalReturnFocus=null;}}if(event.key==='Tab'&&(ui.selected||ui.familyId)){const root=$('#modal-root'),focusable=[...(root?.querySelectorAll?.('button,input,textarea,summary')||[])].filter(el=>!el.disabled&&el.getClientRects?.().length);if(focusable.length){const first=focusable[0],last=focusable[focusable.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}}const card=event.target.closest?.('.phrase-card');if(card&&(event.key==='Enter'||event.key===' ')){event.preventDefault();ui.modalReturnFocus=card;ui.selected=card.dataset.open;modal();}});
  window.addEventListener('beforeunload',(event)=>{if(persistenceWarning){event.preventDefault();event.returnValue='';}});
  function applyCloudState(input) {
    if(!input||typeof input!=='object'||Number(input.schemaVersion)!==7)return false;
    const previousRaw=localStorage.getItem(V3_KEY);
    try {
      const backupKey='tomeng_cloud_pre_sync_backup_v1';
      writeVerified(backupKey,JSON.stringify({app:'TomEng',schemaVersion:7,contentVersion:CONTENT_VERSION,createdAt:new Date().toISOString(),data:store}));
      const normalized=normaliseStore(input);
      writeTransactionally(V3_KEY,normalized,previousRaw);
      store=normalized;lastSyncSnapshot=JSON.parse(JSON.stringify(store));render();return true;
    } catch(error) { console.warn('Cloud state was not applied:',error?.message||'local persistence unavailable');return false; }
  }
  window.TomEng={version:3,appVersion:APP_VERSION,storageKey:V3_KEY,phraseCount:PHRASES.length,getState:()=>JSON.parse(JSON.stringify(store)),applyCloudState,applyChatAction,getPersistenceState:()=>persistenceWarning?'unsaved':'saved',getNextInterval:nextInterval,getDateKey:dateKey,shiftDate};
  render();
})();
