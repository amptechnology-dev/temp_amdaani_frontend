(async()=>{
const targets=await (await fetch('http://localhost:9223/json/list')).json();
const ws=new WebSocket(targets[0].webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id===1){console.log(JSON.stringify(m.result));ws.close();}};
ws.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{expression:`JSON.stringify({y:scrollY,h:innerHeight,root:document.scrollingElement.tagName,n:document.querySelectorAll('.page').length,paper:document.body.dataset.paper,els:['html','body','#invoice-preview-stage','#invoice-preview-content'].map(s=>{const e=document.querySelector(s);return {s,h:e.clientHeight,scroll:e.scrollHeight,y:e.scrollTop,css:getComputedStyle(e).overflow,rect:e.getBoundingClientRect().toJSON()}})})`,returnByValue:true}}));
})()
