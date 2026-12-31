const test=require('node:test');
const assert=require('node:assert/strict');

function luminance(hex){
 const value=hex.slice(1);
 const channels=[0,2,4].map(i=>parseInt(value.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return .2126*channels[0]+.7152*channels[1]+.0722*channels[2];
}
function ratio(fg,bg){
 const a=luminance(fg),b=luminance(bg);
 return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
}

test('Los banners semánticos de presupuesto cumplen contraste AA en claro y oscuro',()=>{
 const pairs=[
  ['normal claro','#193d2b','#e9f3ec'],
  ['aviso claro','#65400a','#fff4df'],
  ['crítico claro','#762b31','#ffebec'],
  ['aviso oscuro','#ffe4b0','#49391f'],
  ['crítico oscuro','#ffd9dc','#49272c'],
  ['informativo oscuro','#dce8ff','#243654']
 ];
 for(const [name,fg,bg] of pairs)assert.ok(ratio(fg,bg)>=4.5,name+' debe alcanzar 4,5:1');
});
