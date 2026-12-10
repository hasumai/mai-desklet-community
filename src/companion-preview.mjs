const paths=document.querySelectorAll('svg path');
window.companion.onPose(({path})=>{
 if(typeof path==='string')for(const outline of paths)outline.setAttribute('d',path);
});
