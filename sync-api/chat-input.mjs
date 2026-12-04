const validId=id=>typeof id==='string'&&/^p(?:00[1-9]|0[1-9]\d|[1-9]\d{2}|1[01]\d{2}|1200)$/.test(id);
const validUuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export function validChatInput(value) {
  const question=typeof value?.question==='string'?value.question.trim():'';
  const {requestKey,phraseIds,history}=value||{};
  if(question.length<1||question.length>1000||!validUuid(requestKey))return null;
  if(!Array.isArray(phraseIds)||phraseIds.length>5||!phraseIds.every(validId)||new Set(phraseIds).size!==phraseIds.length)return null;
  if(!Array.isArray(history)||history.length>6||!history.every(item=>item&&['user','assistant'].includes(item.role)&&typeof item.text==='string'&&item.text.trim().length>=1&&item.text.length<=1000))return null;
  return {question,requestKey,phraseIds,history};
}
