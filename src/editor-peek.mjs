// Keep one overdue opportunity across an editor visit. Only the caller owns the current native handoff token.
export function createEditorPeek(interval=()=>(3+Math.random()*3)*60000){
 let due=0,pending=false;
 return {
  reset(){due=0;pending=false;},
  defer(){pending=true;},
  tick(now,{editing,away,eligible,resumePage}){
   if(!editing&&!away&&!pending){due=0;return false;}
   if(!due)due=now+interval();
   if(now>=due){
    due=now+interval();
    if(editing)pending=true;
    else if(!pending&&eligible&&!resumePage)return true;
   }
   if(pending&&!editing&&eligible){pending=false;due=now+interval();return true;}
   return false;
  }
 };
}
