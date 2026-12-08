'use strict';
class ProviderError extends Error{}
function endpoint(value){
 let u;try{u=new URL(value);}catch{throw new ProviderError('请填写 HTTPS API 地址');}
 if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw new ProviderError('请填写 HTTPS API 地址');
 u.pathname=u.pathname.replace(/\/+$/,'').replace(/\/chat\/completions$/,'')+'/chat/completions';return u.href;
}
class ProviderTools{
 constructor({getConfig,decrypt,fetchImpl=fetch}){this.getConfig=getConfig;this.decrypt=decrypt;this.fetch=fetchImpl;this.pending=null;}
 credentials(p){
  if(!p||typeof p.endpoint!=='string'||p.endpoint.length>2048)throw new ProviderError('请填写 HTTPS API 地址');
  const url=endpoint(p.endpoint),saved=this.getConfig();
  if(p.key!==undefined&&(typeof p.key!=='string'||p.key.length>4096))throw new ProviderError('密钥格式无效');
  let key=(p.key||'').trim();
  if(!key&&saved.key&&saved.endpoint&&endpoint(saved.endpoint)===url){try{key=this.decrypt(saved.key);}catch{throw new ProviderError('无法读取已保存密钥，请重新填写');}}
  if(!key)throw new ProviderError('请填写当前服务的 API 密钥');
  if(/[\r\n]/.test(key))throw new ProviderError('密钥格式无效');return {url,key};
 }
 async run(kind,p){
  if(this.pending)throw new ProviderError('正在检查，请稍候');
  const {url,key}=this.credentials(p),model=String(p.model||'').trim();
  if(kind==='test'&&(!model||model.length>120))throw new ProviderError('请先选择或填写模型');
  const controller=new AbortController();this.pending=controller;const start=Date.now(),timer=setTimeout(()=>controller.abort(),30000);
  try{
   const target=new URL(kind==='models'?url.replace(/\/chat\/completions$/,'/models'):url);
   if(kind==='models'&&target.origin==='https://api.siliconflow.cn'&&target.pathname==='/v1/models')target.searchParams.set('sub_type','chat');
   const response=await this.fetch(target.href,{method:kind==='models'?'GET':'POST',headers:{Authorization:'Bearer '+key,...(kind==='test'?{'Content-Type':'application/json'}:{})},...(kind==='test'?{body:JSON.stringify({model,messages:[{role:'system',content:'Reply briefly.'},{role:'user',content:'Reply with OK.'}],max_tokens:32,stream:false})}:{}),signal:controller.signal,redirect:'error'});
   if(!response.ok){await response.body?.cancel();const hints={401:'密钥无效或已过期',403:'当前密钥没有访问权限',404:kind==='models'?'服务不提供此模型列表，可手动填写模型':'地址或模型不存在',429:'请求过于频繁或额度不足'};throw new ProviderError((hints[response.status]||'服务暂不可用，请稍后重试')+`（${response.status}）`);}
   let bytes=0,text='';const decoder=new TextDecoder();for await(const chunk of response.body){bytes+=chunk.length;if(bytes>1024*1024){controller.abort();throw new ProviderError('返回内容过大');}text+=decoder.decode(chunk,{stream:true});}text+=decoder.decode();
   let data;try{data=JSON.parse(text);}catch{throw new ProviderError('服务返回格式不正确，请检查 API 地址');}
   if(controller.signal.aborted)throw new ProviderError('检查已取消或超时');
   if(kind==='models'){
    if(!Array.isArray(data.data))throw new ProviderError('服务未返回兼容的模型列表，可手动填写模型');
    const models=[...new Set(data.data.map(m=>m?.id).filter(id=>typeof id==='string'&&id.trim()&&id.length<=120&&!/[\x00-\x1f]/.test(id)))].sort();
    if(models.length>2000)throw new ProviderError('模型列表过大，请使用更具体的服务地址');
    return {models,elapsedMs:Date.now()-start};
   }
   const message=data.choices?.[0]?.message,answer=message?.content,reasoning=message?.reasoning_content;
   const responseKind=typeof answer==='string'&&answer.trim()?'text':typeof reasoning==='string'&&reasoning.trim()?'reasoning':'';
   if(!responseKind)throw new ProviderError('模型未返回文本；可换用对话模型重试');
   return {ok:true,model,responseKind,elapsedMs:Date.now()-start};
  }catch(error){
   if(error instanceof ProviderError)throw error;
   if(controller.signal.aborted)throw new ProviderError('检查已取消或超时，请重试');
   throw new ProviderError('连接失败，请检查地址与网络后重试');
  }finally{clearTimeout(timer);if(this.pending===controller)this.pending=null;}
 }
 cancel(){this.pending?.abort();return true;}
}
module.exports={endpoint,ProviderTools};
