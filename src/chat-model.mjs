export const CHAT_LIMITS=Object.freeze({rounds:6,message:8000,summary:2000,input:16000,summaryInput:24000});
export function chatUsage(messages=[],summary='',question=''){
 return {rounds:messages.filter(m=>m.role==='user').length,characters:summary.length+question.length+messages.reduce((n,m)=>n+m.content.length,0)};
}
export function validateChatRequest(p,{image=false}={}){
 if(!p||!Array.isArray(p.messages)||!p.messages.length||p.messages.length>12||p.messages.some(m=>!m||!['user','assistant'].includes(m.role)||typeof m.content!=='string'||!m.content.trim()||m.content.length>CHAT_LIMITS.message))throw Error('对话过长或格式无效，请整理上下文或开始新对话');
 const mode=p.mode||'chat',summary=p.summary??'';
 if(!['chat','tasks','summary',...(image?['translate']:[])].includes(mode))throw Error('对话方式无效');
 if(typeof summary!=='string'||summary.length>CHAT_LIMITS.summary||image&&summary)throw Error('摘要需在 2000 字以内');
 const usage=chatUsage(p.messages,summary),limit=mode==='summary'?CHAT_LIMITS.summaryInput:CHAT_LIMITS.input;
 if(usage.characters>limit||usage.rounds>CHAT_LIMITS.rounds)throw Error('对话过长，请整理上下文或开始新对话');
 if(mode==='summary'&&(image||p.attachment))throw Error('整理上下文不接收图片');
 if(mode!=='summary'&&p.messages.at(-1).role!=='user')throw Error('请先输入问题');
 return {mode,summary,messages:p.messages.map(m=>({role:m.role,content:m.content}))};
}
