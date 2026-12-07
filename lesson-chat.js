(() => {
  'use strict';
  const cloud=window.TOMENG_CLOUD_SYNC;
  const root=document.createElement('div');root.id='lesson-chat-root';document.body.append(root);
  const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const messages=[];
  let open=false,busy=false,pending='',error='',timer=null,attempt=0;
  function context() {
    const state=window.TomEng?.getState?.()||{};
    const active=state.activeSession;
    const lesson=window.TOMENG_META?.lessons?.find(item=>item.id===(active?.lessonId||state.lastCompletedLessonId));
    return {title:lesson?.scenarioTitle||lesson?.title||'Hỏi về tiếng Anh',phraseIds:(active?.phraseIds||lesson?.phraseIds||[]).slice(0,5)};
  }
  function render() {
    const lesson=context(),signed=!!cloud?.isSignedIn?.();
    const bubbles=messages.map((item,index)=>`<div class="chat-bubble ${item.role}"><b>${item.role==='user'?'Anh':'TomEng AI'}</b><p>${escape(item.text)}</p>${item.example?`<small>Ví dụ: ${escape(item.example)}</small>`:''}${item.action?.type==='save_vocabulary'?`<div class="chat-proposal"><b>Lưu vào Kho từ?</b><strong>${escape(item.action.term)}</strong><small>${escape(item.action.meaning)}</small><small>${escape(item.action.example)}</small>${item.saved?'<span>Đã lưu ✓</span>':`<button type="button" data-chat-action="apply" data-chat-index="${index}">Xác nhận lưu từ</button>`}</div>`:''}${item.action?.type==='bookmark_phrase'?`<div class="chat-proposal"><b>Đánh dấu câu ${escape(item.action.phraseId)}?</b>${item.saved?'<span>Đã lưu ✓</span>':`<button type="button" data-chat-action="apply" data-chat-index="${index}">Xác nhận đánh dấu</button>`}</div>`:''}</div>`).join('');
    const log=`<div class="chat-messages" role="log" aria-live="polite">${bubbles||'<p class="chat-empty">Hỏi về bài học hoặc nhờ AI đề xuất lưu một từ/cụm. Anh xác nhận trước khi TomEng ghi vào Kho từ.</p>'}${busy?'<p class="chat-wait">Đang chờ ChatGPT trên Mac…</p>':''}${error?`<p class="chat-error" role="alert">${escape(error)}</p>`:''}</div>`;
    const form=signed?`<form id="lesson-chat-form"><label for="lesson-chat-question">Câu hỏi của anh</label><textarea id="lesson-chat-question" maxlength="1000" rows="2" placeholder="Ví dụ: Vì sao dùng slower trong câu này?" ${busy||pending?'disabled':''} required></textarea><div class="chat-form-actions">${pending?'<button type="button" data-chat-action="refresh">Kiểm tra trả lời</button><button type="button" data-chat-action="discard">Bỏ qua</button>':''}<button type="submit" ${busy||pending?'disabled':''}>Gửi câu hỏi</button></div></form>`:'<div class="chat-signin"><p>Đăng nhập TomEng Cloud để hỏi AI. Quyền ChatGPT được giữ trên Mac của anh.</p><button type="button" data-chat-action="signin">Đăng nhập</button></div>';
    const panel=`<section class="chat-panel" aria-label="AI ChatGPT về bài học"><header><div><small>TOMENG · CHATGPT</small><h2>Hỏi về bài học</h2><p>${escape(lesson.title)}</p></div><button type="button" data-chat-action="close" aria-label="Đóng AI chat">×</button></header>${log}${form}</section>`;
    root.innerHTML=`<button class="chat-launch" type="button" data-chat-action="toggle" aria-label="Hỏi AI về bài học" aria-expanded="${open}">AI</button>${open?panel:''}`;
    const logElement=root.querySelector('.chat-messages');if(logElement)logElement.scrollTop=logElement.scrollHeight;
  }
  function stopTimer(){if(timer)clearTimeout(timer);timer=null;}
  async function refresh() {
    if(!pending||!open)return;
    try {
      const job=await cloud.requestChat('GET',{id:pending});
      if(!pending||job.id!==pending)return;
      if(job.status==='done'){
        messages.push({role:'assistant',text:job.result?.answer||'Chưa nhận được câu trả lời.',example:job.result?.example||'',action:job.result?.action||{type:'none'}});
        pending='';busy=false;attempt=0;error='';render();return;
      }
      if(job.status==='failed'){error='AI chưa trả lời được. Anh có thể gửi lại câu hỏi.';pending='';busy=false;render();return;}
      if(job.error_code==='needs_login')error='Cần đăng nhập lại gói ChatGPT trên Mac.';
      else if(job.error_code==='plan_limit')error='Gói ChatGPT đang hết hạn mức. Hãy thử lại sau.';
      else error='';
      render();
      if(++attempt<20)timer=setTimeout(refresh,Math.min(12000,1500*attempt));
      else {busy=false;error='Mac có thể đang ngủ. Bấm “Kiểm tra trả lời” khi Mac hoạt động.';render();}
    }catch(e){busy=false;error=e?.message||'Không đọc được câu trả lời.';render();}
  }
  root.addEventListener('click',event=>{
    const action=event.target.closest?.('[data-chat-action]')?.dataset.chatAction;
    if(!action)return;
    if(action==='toggle'||action==='close'){open=action==='toggle'?!open:false;stopTimer();render();if(open&&pending){busy=true;refresh();}return;}
    if(action==='signin'){cloud?.openSignIn?.();return;}
    if(action==='apply'){
      const item=messages[Number(event.target.closest('[data-chat-index]')?.dataset.chatIndex)];
      if(!item||item.role!=='assistant'||item.saved||!['save_vocabulary','bookmark_phrase'].includes(item.action?.type))return;
      const result=window.TomEng?.applyChatAction?.(item.action);
      if(result?.ok){item.saved=true;error='';}else error=result?.message||'Chưa lưu được.';
      render();return;
    }
    if(action==='discard'){stopTimer();pending='';busy=false;error='';render();return;}
    if(action==='refresh'){stopTimer();busy=true;error='';attempt=0;render();refresh();}
  });
  root.addEventListener('submit',async event=>{
    if(event.target.id!=='lesson-chat-form')return;event.preventDefault();
    if(busy||pending)return;
    const input=event.target.querySelector('textarea'),question=input.value.trim();if(!question)return;
    const history=messages.slice(-6).map(({role,text})=>({role,text:text.slice(0,1000)}));
    busy=true;error='';messages.push({role:'user',text:question});render();
    try {const job=await cloud.requestChat('POST',{requestKey:crypto.randomUUID(),question,phraseIds:context().phraseIds,history});pending=job.id;attempt=0;refresh();}
    catch(e){messages.pop();busy=false;error=e?.message||'Chưa gửi được câu hỏi.';render();}
  });
  window.addEventListener('online',()=>{if(open&&pending){busy=true;refresh();}});
  window.addEventListener('tomeng:auth-change',render);
  render();
})();
