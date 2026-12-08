import { uiText } from './locale.mjs';
// Bounded DOM, complete data. Pages never change or truncate the task repository.
export function createPager(document){
 const positions=new Map();
 return {at(key,index,size){positions.set(key,Math.max(0,Math.floor(index/size)));},reset(key){positions.delete(key);},page(items,key,size,onChange,noun='任务'){
  const count=Math.max(1,Math.ceil(items.length/size)),index=Math.max(0,Math.min(count-1,positions.get(key)||0));positions.set(key,index);
  if(positions.size>80)positions.delete(positions.keys().next().value);
  const offset=index*size,result={items:items.slice(offset,offset+size),offset,controls:null};if(count===1)return result;
  const nav=document.createElement('nav');nav.className='task-pagination';nav.setAttribute('aria-label',noun+uiText('分页'));nav.dataset.pageKey=key;
  const change=n=>{positions.set(key,Math.max(0,Math.min(count-1,n)));onChange();const fresh=[...document.querySelectorAll('.task-pagination')].find(e=>e.dataset.pageKey===key);fresh?.querySelector('input')?.focus({preventScroll:true});};
  for(const [label,delta]of [['上一页',-1],['下一页',1]]){const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.pageStep=String(delta);b.disabled=index+delta<0||index+delta>=count;b.onclick=()=>change(index+delta);nav.append(b);}
  const label=document.createElement('label'),input=document.createElement('input');input.type='number';input.min='1';input.max=String(count);input.value=String(index+1);input.setAttribute('aria-label',noun+uiText('页码'));const jump=()=>{const value=Number(input.value);if(Number.isInteger(value)&&value>=1&&value<=count)change(value-1);else input.value=String(index+1);};input.onchange=jump;input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();jump();}};label.append(input,document.createTextNode(` / ${count}`));nav.insertBefore(label,nav.lastChild);
  const info=document.createElement('span');info.textContent=`${offset+1}–${Math.min(offset+size,items.length)} / ${items.length}`;info.title=uiText('仅分批显示，所有')+noun+uiText('仍保留');nav.append(info);result.controls=nav;return result;
 }};
}
