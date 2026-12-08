'use strict';

function tarotMessage(context, materials = []) {
  if (!Array.isArray(materials) || materials.length > 4) throw Error('附件每轮最多 4 个');
  if (!materials.length) return context;
  const documents = [], images = [];
  let total = 0, characters = 0;
  for (const item of materials) {
    if (!item || typeof item.name !== 'string' || !item.name.trim() || item.name.length > 180 || !(item.bytes instanceof Uint8Array)) throw Error('附件格式无效，请重新选择');
    const bytes = Buffer.from(item.bytes.buffer, item.bytes.byteOffset, item.bytes.byteLength);
    total += bytes.length;
    if (!bytes.length || total > 12*1024*1024) throw Error('附件为空或合计超过 12 MB');
    if (['text/plain','text/markdown','text/csv'].includes(item.type)) {
      if (bytes.length > 65536) throw Error('附件文本每份最多 64 KB');
      let text;
      try { text = new TextDecoder('utf-8',{fatal:true}).decode(bytes); } catch { throw Error('附件文本请保存为 UTF-8 编码'); }
      if (!text.trim() || text.includes('\0')) throw Error('附件没有可读取的文字');
      characters += text.length;
      if (characters > 16000) throw Error('附件文本合计最多 16000 字，请缩短后重试');
      documents.push({name:item.name,text});
    } else {
      if (bytes.length > 8*1024*1024) throw Error('附件图片每张最多 8 MB');
      const valid = item.type==='image/png' && bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))
        || item.type==='image/jpeg' && bytes[0]===255 && bytes[1]===216 && bytes[2]===255
        || item.type==='image/webp' && bytes.toString('ascii',0,4)==='RIFF' && bytes.toString('ascii',8,12)==='WEBP';
      if (!valid) throw Error('附件图片需要有效的 PNG、JPG 或 WebP');
      images.push({type:'image_url',image_url:{url:'data:'+item.type+';base64,'+bytes.toString('base64')}});
    }
  }
  const text=JSON.stringify({...JSON.parse(context),documents});
  return images.length ? [{type:'text',text},...images] : text;
}
module.exports={tarotMessage};
