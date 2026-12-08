'use strict';
const {randomUUID}=require('node:crypto');
const LANGUAGES=Object.freeze({'zh-CN':'简体中文',en:'英语',ja:'日语',ko:'韩语',fr:'法语',de:'德语'});
class ImageInbox{
 constructor(){this.items=new Map();}
 list(){return [...this.items.values()].map(({bytes,original,...item})=>({...item,size:bytes.length}));}
 get(id){const item=this.items.get(id);if(!item)throw Error('这张截图已关闭，请重新选择');return item;}
 add({bytes,original,cropRegion,name,noteId,mode,automatic=false}){
  if(!['translate','tasks'].includes(mode)||!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>8*1024*1024)throw Error('请截取小于 8 MB 的区域');
  const existing=[...this.items.values()].find(x=>noteId&&x.noteId===noteId&&x.mode===mode);if(existing)return this.list().find(x=>x.id===existing.id);
  if(this.items.size>=5)throw Error('有五张截图待处理，请先关闭一项');
  if(original&&(!(original instanceof Uint8Array)||original.length>20*1024*1024))throw Error("原图超过 20 MB，请缩小后重试");
  const item={...(cropRegion?{cropRegion}:{}),...(original?{original:new Uint8Array(original)}:{}),id:randomUUID(),name:String(name||'截图.png').slice(0,120),noteId:String(noteId||'').slice(0,100),mode,automatic:automatic===true,createdAt:Date.now(),bytes:new Uint8Array(bytes)};this.items.set(item.id,item);return this.list().find(x=>x.id===item.id);
 }
 remove(id){this.items.delete(id);return true;}
}
module.exports={ImageInbox,LANGUAGES};
