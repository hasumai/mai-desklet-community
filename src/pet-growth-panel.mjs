import { uiText } from './locale.mjs';
const categories={stroke:'抚摸',play:'玩耍',focus:'专注'};
const percentage=value=>Number((100*value).toFixed(2))+'%';

export function petGrowthPanel(doc,service,onBackup){
  const section=doc.createElement('section');section.className='pet-growth-section';section.setAttribute('aria-label',uiText('本地养成'));
  const make=(tag,text,cls)=>{const e=doc.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
  const button=(label,action)=>{const b=make('button',label,'ow-button');b.type='button';b.onclick=()=>attempt(action);return b;};
  function toggle(label,key,action){
    const row=make('label',null,'pet-pref-toggle'),input=make('input');
    input.type='checkbox';input.dataset.growth=key;
    input.onchange=()=>attempt(()=>action(input.checked));row.append(input,doc.createTextNode(label));return {row,input};
  }
  let preview=null,active=false;
  const enable=toggle('本地养成','enable',on=>service.enable(on));
  const details=make('details',null,'pet-growth-detail'),summary=make('summary',uiText('成长详情'));
  const focus=toggle('完成专注也计入','focus',on=>service.focusOpt(on));
  const meters=make('div',null,'pet-growth-meters'),meterBoxes={};
  for(const [key,title] of [['growth','成长'],['affinity','好感']]){
    const row=make('div',null,'pet-growth-meter'),text=make('span',title),value=make('output'),meter=make('progress');
    meter.max=1;meter.setAttribute('aria-label',title);row.append(text,value,meter);meters.append(row);meterBoxes[key]={meter,value};
  }
  const week=make('div',null,'pet-growth-week'),counts={};
  for(const [key,title] of Object.entries(categories)){const cell=make('span'),count=make('b');cell.append(doc.createTextNode(title+' '),count);week.append(cell);counts[key]=count;}
  const bar=make('div',null,'pet-actions');
  const clear=button(uiText('清除养成'),()=>{preview=service.get();draw();cancel.focus();});
  const undo=button(uiText('撤销清除'),()=>{service.undo();preview=null;});
  const backup=button(uiText('备份与恢复'),onBackup);
  bar.append(backup,clear,undo);
  const confirmBox=make('div',null,'pet-growth-confirm'),confirmText=make('p'),controls=make('div',null,'pet-actions');
  const cancel=button(uiText('取消'),()=>{preview=null;draw();clear.focus();});
  const confirm=button(uiText('确认清除'),()=>{
    const current=service.get();
    if(!preview||JSON.stringify(current)!==JSON.stringify(preview)){
      preview=current;draw();message.textContent=uiText('成长已有变化，请重新确认');return;
    }
    service.clear(preview);preview=null;draw();undo.focus();
  });
  controls.append(cancel,confirm);confirmBox.append(confirmText,controls);
  const message=make('span',null,'ow-settings-status');message.setAttribute('role','status');
  const hint=make('p',uiText('仅在本机累计，离线期间保持原进度。'),'ow-muted');
  const weeklyTitle=make('h4',uiText('本周互动'));weeklyTitle.title=uiText('本机每天最多计 8 次；抚摸和玩耍共用 15 秒间隔。');
  details.append(summary,meters,weeklyTitle,week,focus.row,hint,bar,confirmBox,message);
  section.append(enable.row,details);
  function attempt(fn){
    try{message.textContent='';fn();}catch(error){message.textContent=error?.message||uiText('本机保存失败');}
    draw();
  }
  function draw(){
    const s=service.get();
    enable.input.checked=s.enabled;enable.input.disabled=!!s.unavailable;focus.input.checked=s.focusEnabled;focus.input.disabled=!s.enabled||!!s.unavailable;
    for(const [key,{meter,value}] of Object.entries(meterBoxes)){meter.value=s[key];value.textContent=percentage(s[key]);}
    for(const [key,count] of Object.entries(counts))count.textContent=String(s.week[key]);
    undo.hidden=!s.canUndo;clear.disabled=s.total===0||!!s.unavailable;bar.hidden=!!preview;confirmBox.hidden=!preview;
    if(s.unavailable)message.textContent=uiText('本机养成档案暂时无法读取');
    if(preview)confirmText.textContent=uiText('清除成长 ')+percentage(preview.growth)+uiText('、好感 ')+percentage(preview.affinity)+uiText(' 及 ')+preview.total+uiText(' 次互动记录？下一次有效互动或导入前可撤销。');
  }
  details.ontoggle=()=>{if(!details.open)preview=null;draw();};
  function setActive(on){
    if(active===on)return;active=on;
    if(on){doc.defaultView.addEventListener('island-pet-growth',draw);draw();}
    else{doc.defaultView.removeEventListener('island-pet-growth',draw);preview=null;}
  }
  return {section,setActive};
}
