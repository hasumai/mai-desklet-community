import { sourceRegion } from './office-model.mjs';
import { isValidDateKey } from './model.mjs';
export const IMAGE_LANGUAGES=[['zh-CN','简体中文'],['en','英语'],['ja','日语'],['ko','韩语'],['fr','法语'],['de','德语']];
export function parseImageResult(text,mode){
 if(typeof text!=='string'||text.length>24000)throw Error('模型回复格式无效，请重试');
 let value;try{value=JSON.parse(text.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''));}catch{throw Error('模型未返回有效结果，请重试或更换支持识图的模型');}
 if(mode==='translate'){
  if(!value||typeof value.original!=='string'||typeof value.translated!=='string')throw Error('翻译格式无效，请重试');
  if(!value.original.trim()&&!value.translated.trim())throw Error('未识别到文字，可缩小截图范围重试');
  return {original:value.original.slice(0,12000),translated:value.translated.slice(0,12000)};
 }
 if(!Array.isArray(value))throw Error('模型未返回待办列表，请重试');
 return value.slice(0,10).filter(d=>typeof d?.title==='string'&&d.title.trim()).map(d=>{
  const dueDate=isValidDateKey(d.dueDate)?d.dueDate:'';
  const dueTime=typeof d.dueTime==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(d.dueTime)?d.dueTime:'';
  return {...sourceRegion(d.sourceRegion),text:d.title.trim().slice(0,140),dueDate,dueTime,
   inferredDate:!!dueDate&&(d.inferredDate===true||d.inferred===true),inferredTime:!!dueTime&&d.inferredTime===true,
   quote:typeof d.quote==='string'?d.quote.slice(0,500):'',notes:typeof d.notes==='string'?d.notes.slice(0,2000):'',selected:true};
 });
}
