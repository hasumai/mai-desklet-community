import { uiText } from './locale.mjs';
const MAX_CHARS = 12000;
const MAX_ROWS = 60;
const MAX_COLUMNS = 20;

export function attachmentFormat({name='',type=''}) {
  const mime=type.toLowerCase().split(';')[0].trim(),ext=name.toLowerCase().split('.').pop();
  if (['image/png','image/jpeg','image/webp'].includes(mime)) return 'image';
  if (ext==='tsv'||mime==='text/tab-separated-values') return 'tsv';
  if (ext==='csv'||mime==='text/csv') return 'csv';
  if (['txt','md','markdown','log','json'].includes(ext)||['text/plain','text/markdown','application/json'].includes(mime)) return 'text';
  return 'file';
}

function decode(bytes,partial) {
  const [a,b]=bytes;
  const encodings=a===255&&b===254?['utf-16le']:a===254&&b===255?['utf-16be']:['utf-8','gb18030'];
  for(const encoding of encodings){
    try{
      const text=new TextDecoder(encoding,{fatal:true}).decode(bytes,{stream:partial});
      if(!/[\u0000-\u0008\u000b\u000e-\u001f]/.test(text))return text;
    }catch{}
  }
  return null;
}

function delimiter(text) {
  let commas=0,semicolons=0,quoted=false;
  for(const c of text){
    if(c==='"')quoted=!quoted;
    else if(!quoted){
      if(c==='\n'||c==='\r')break;
      if(c===',')commas++;
      if(c===';')semicolons++;
    }
  }
  return semicolons>commas?';':',';
}

function tableRows(text,sep) {
  const rows=[];
  let row=[],cell='',quoted=false,partial=false;
  function finishCell(){
    if(row.length<MAX_COLUMNS)row.push(cell);
    else partial=true;
    cell='';
  }
  function finishRow(){finishCell();rows.push(row);row=[];}
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quoted){
      if(c!=='"')cell+=c;
      else if(text[i+1]==='"'){cell+='"';i++;}
      else quoted=false;
    }else if(c==='"'&&!cell)quoted=true;
    else if(c===sep)finishCell();
    else if(c==='\n'||c==='\r'){
      if(c==='\r'&&text[i+1]==='\n')i++;
      finishRow();
      if(rows.length===MAX_ROWS){partial||=i+1<text.length;break;}
    }else cell+=c;
  }
  if(rows.length<MAX_ROWS&&text.length&&(quoted||!/[\r\n]$/.test(text)))finishRow();
  return {rows,partial};
}

export function renderTextPreview(document,section,content,format) {
  const note=value=>{
    const p=document.createElement('p');p.className='ow-muted';p.textContent=value;section.append(p);
  };
  const bytes=content.bytes;
  const sampled=bytes.subarray(0,65536),clipped=Boolean(content.partial)||bytes.length>sampled.length;
  const decoded=decode(sampled,clipped);
  if(decoded===null){note(uiText('无法读取这种文本编码，可另存原文件'));return null;}
  if(!decoded){note(uiText('空文件'));return null;}
  let partial=clipped||decoded.length>MAX_CHARS;
  let text=decoded.slice(0,MAX_CHARS);
  if(partial&&/[\ud800-\udbff]$/.test(text))text=text.slice(0,-1);
  const view=document.createElement(format==='text'?'pre':'div');
  view.tabIndex=0;
  if(format==='text'){
    view.className='attachment-text';view.textContent=text;
  }else{
    const parsed=tableRows(text,format==='tsv'?'\t':delimiter(text));
    view.className='attachment-grid';
    const table=document.createElement('table');
    table.setAttribute('aria-label',uiText('附件表格'));
    const body=table.createTBody();
    for(const values of parsed.rows){
      const row=body.insertRow();
      for(const value of values)row.insertCell().textContent=value;
    }
    view.append(table);partial||=parsed.partial;
    if(partial)text=parsed.rows.map(row=>row.join('\t')).join('\n');
  }
  section.append(view);
  if(partial)note(uiText('仅显示部分内容 · 另存可取完整文件'));
  return {text,partial};
}
