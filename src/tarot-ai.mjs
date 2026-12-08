import { uiText } from './locale.mjs';
import {tarotContext} from './tarot-ai-model.mjs';
// A reading owns its result and cancellation; it never changes the chat draft.
export function createTarotAI({document,api,getMaterials,getConfig,onConfigure,onConfig,onFeedback}){
 const win=document.defaultView,node=(tag,cls='',text)=>{const e=document.createElement(tag);e.className=cls;if(text!==undefined)e.textContent=text;return e;},section=node('section','ow-tarot-ai'),toggle=node('button','ow-button ow-tarot-ai-toggle');toggle.type='button';toggle.setAttribute('aria-label',uiText('AI 解读'));const icons={'上次解读':'m15 5-7 7 7 7', '本次解读':'m9 5 7 7-7 7','已复制':'m4 12 5 5L20 6','AI 解读':'M12 3 15 9 21 12 15 15 12 21 9 15 3 12 9 9Z',停止:'M6 6h12v12H6Z',重试:'M20 7v5h-5M20 12a8 8 0 1 0-2 5',重新解读:'M20 7v5h-5M20 12a8 8 0 1 0-2 5',解读本轮:'M12 3 15 9 21 12 15 15 12 21 9 15 3 12 9 9Z',复制:'M8 8h12v12H8ZM16 8V4H4v12h4'};const icon=name=>{const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS('http://www.w3.org/2000/svg','path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');p.setAttribute('d',icons[name]);svg.append(p);return svg;};toggle.append(icon('AI 解读'));
 let reading=null,key='',attempt='',result='',error='',pending=false,saving=false,serial=0,disposed=false;
 let previous='',showPrevious=false,copyTimer=0;
 const connected=()=>getConfig()?.enabled===true;
 const visibleAnswer=()=>showPrevious?previous:result;
 const enabled=()=>getConfig()?.enabled===true&&getConfig()?.autoTarotReading===true;
 function cancel(){serial++;if(pending)void Promise.resolve(api?.cancelTarot?.()).catch(()=>{});pending=false;}
 const button=(text,fn)=>{const b=node('button','ow-button ow-tarot-ai-icon');b.type='button';b.setAttribute('aria-label',text);b.title=text;b.append(icon(text));b.onclick=fn;return b;};
 function paint(){if(disposed)return;toggle.closest('.ow-ritual')?.classList.toggle('ai-enabled',enabled());toggle.disabled=saving;toggle.setAttribute('aria-pressed',String(enabled()));toggle.title=uiText('开启后，本次与后续完成的牌面、正逆位、提问及所选附件会发送给已配置的 AI；可能产生 API 费用。关闭后仍可手动解读本轮。');section.replaceChildren();section.hidden=(!reading&&!error)||(!connected()&&!result&&!error);if(section.hidden)return;
  const bar=node('div','ow-toolbar'),label=node('span','ow-muted',pending?uiText('解读中…'):'');label.setAttribute('role','status');bar.append(label);
  if(pending)bar.append(button(uiText('停止'),()=>{cancel();error='已停止';paint();}));else if(connected()){
   const action=button(result?uiText('重新解读'):error?uiText('重试'):uiText('解读本轮'),()=>void request(true));
   action.title=uiText('将本轮提问、牌面和所选附件发送给已配置的模型');bar.append(action);
  }
  if(previous){
   const history=button(showPrevious?uiText('本次解读'):uiText('上次解读'),()=>{showPrevious=!showPrevious;paint();section.querySelector('[data-history]').focus();});
   history.dataset.history='true';label.textContent=showPrevious?uiText('上次解读'):uiText('本次解读');bar.append(history);
  }
  if(result){
   const copy=button(uiText('复制'),()=>void copyAnswer(copy,false));copy.classList.add('ow-copy-answer');bar.append(copy);
   const more=node('details'),summary=node('summary','ow-text-button',uiText('更多'));
   const record=node('button','ow-text-button',uiText('复制本轮记录'));record.type='button';
   record.onclick=()=>void copyAnswer(record,true);more.append(summary,record);bar.append(more);
  }
  section.append(bar);if(error){const e=node('p','ow-vision-error',error);e.setAttribute('role','alert');section.append(e);}
  if(result)section.append(node('p','ow-tarot-ai-answer',visibleAnswer()));
 }
 async function copyAnswer(control,full){
  let text=visibleAnswer();
  if(full){
   const {cards}=JSON.parse(tarotContext(reading));
   text=['提问：'+(reading.question.trim()||'未填写'),...cards.map(c=>c.position+' · '+c.name+' · '+c.orientation),'',text].join('\n');
  }
  const version=serial;
  try{
   await api.copyText(text);if(!control.isConnected||disposed)return;
   if(full){control.closest('details').open=false;control.closest('details').querySelector('summary').focus();}
   const copy=section.querySelector('.ow-copy-answer')||control;
   copy.replaceChildren(icon('已复制'));copy.setAttribute('aria-label',uiText('已复制'));copy.title=uiText('已复制');
   win.clearTimeout(copyTimer);copyTimer=win.setTimeout(()=>{copy.replaceChildren(icon('复制'));copy.setAttribute('aria-label',uiText('复制'));copy.title=uiText('复制');},1400);
  }catch{if(!disposed&&version===serial){error='复制未成功';paint();}}
 }
 async function request(manual=false){if(disposed||pending||!connected()||(!manual&&!enabled())||!reading)return;const payload=structuredClone(reading),id=++serial;if(manual)payload.oneTime=true;attempt=key;pending=true;error='';paint();try{if(payload.materialIds?.length)payload.materials=await getMaterials();delete payload.materialIds;if(id!==serial||disposed)return;const response=await api.tarot(payload);if(id!==serial||disposed)return;if(typeof response?.text!=='string'||!response.text.trim()||response.text.length>8000)throw Error('解读内容无效，请重试');previous=result;result=response.text;showPrevious=false;onFeedback?.('success');}catch(e){if(id===serial&&!disposed)error=String(e.message||e).replace(/^Error invoking remote method '[^']+': Error: /,'');}finally{if(id===serial&&!disposed){pending=false;paint();}}}
 toggle.onclick=async()=>{if(saving||disposed)return;if(!getConfig()?.enabled){onConfigure?.();return;}saving=true;paint();try{const next=await api.tarotAuto(!enabled());if(disposed)return;onConfig?.(next);if(!enabled()){cancel();error='';}else if(reading&&!attempt)void request();}catch(e){if(!disposed)error=String(e.message||e).replace(/^Error invoking remote method '[^']+': Error: /,'');}finally{saving=false;paint();}};
 return {toggle,section,update(value,{automatic=false}={}){const next=value?JSON.stringify(value):'';if(next!==key){cancel();reading=value?structuredClone(value):null;key=next;attempt='';result='';previous='';showPrevious=false;error='';}paint();if(automatic&&enabled()&&reading&&!attempt)void request();},sync(){if(!connected()){cancel();error='';}paint();},dispose(){win.clearTimeout(copyTimer);cancel();disposed=true;},get busy(){return saving;}};
}
