import assert from 'node:assert/strict'
import fs from 'node:fs'
const source=fs.readFileSync(new URL('./index.mjs',import.meta.url),'utf8')
const {handle,cooldown,refreshModels,quotaSummary,streamReply}=await import('data:text/javascript;base64,'+Buffer.from(source.replace('config().models.providers.easyclaw.models',JSON.stringify([{id:'demo',thinkingLevels:['off','high'],thinkingDefault:'high',contextWindow:262144,maxTokens:32768}]))+'\nexport {handle,cooldown,refreshModels,quotaSummary,streamReply}').toString('base64'))
const request=(fn,stream=false)=>handle('',{body:JSON.stringify({messages:[{role:'user',content:'hello'}],stream})},fn)
let calls=[]
const mock=id=>{calls.push(id); if(id==='magpie-local')throw Error('quota exceeded');return 'ok'}
assert.equal((await (await request(mock)).json()).choices[0].message.content,'ok')
assert.match(await (await request(mock,true)).text(),/\[DONE\]/)
assert.deepEqual(calls,['magpie-local','magpie-glm','magpie-glm'])
cooldown.clear()
let count=0
assert.equal((await request(()=>{count++;throw Error('invalid input')})).status,502)
assert.equal(count,1)
assert.equal((await request(()=>{count++;throw Error('429')})).status,429)
assert.equal(count,4)
assert.equal((await request(mock)).status,429)
assert.equal(calls.length,3)

const manual=(model,reasoning_effort,fn)=>handle('',{body:JSON.stringify({
 model,reasoning_effort,messages:[{role:'user',content:'test'}]
})},fn)
const report=(_,msg,signal,c)=>c.id+':'+c.thinking
const content=async response=>(await response.json()).choices[0].message.content
assert.equal(await content(await manual('easyclaw-local/demo--off','high',report)),'demo:off')
assert.equal(await content(await manual('demo','high',report)),'demo:high')
assert.equal((await manual('demo','low',report)).status,400)
assert.equal((await manual('unknown','high',report)).status,400)
cooldown.clear()
let attempts=0
assert.equal((await manual('demo','off',()=>{attempts++;throw Error('429')})).status,429)
assert.equal(attempts,1)
const list=await refreshModels({models:{}})
assert.deepEqual(Object.keys(list),['auto','demo'])
assert.deepEqual(Object.keys(list.demo.variants),['none','high'])
 assert.deepEqual(list.demo.limit,{context:262144,output:32768})
 assert.deepEqual(list.auto.limit,{context:262144,output:32768})
const summary=quotaSummary({providers:[{provider:'easyclaw',plan:'Pro',windows:[{label:'daily',usedPercent:32}]}]})
assert.deepEqual(summary,{plan:'Pro',windows:[{name:'daily',used:32}]})
const ide=(extra,fn)=>handle('',{body:JSON.stringify({
 tools:[{type:'function',function:{name:'demo'}}],messages:[{role:'user',content:'hello'}],...extra
})},fn)
assert.equal(await content(await ide({},()=> 'ok')),'ok')
assert.equal((await ide({tool_choice:'required'},()=> 'bad')).status,400)
assert.equal((await ide({messages:[{role:'user',content:[{type:'image_url'}]}]},()=> 'bad')).status,400)
assert.equal(await content(await ide({messages:[
 {role:'assistant',content:null,tool_calls:[{id:'a'}]},
 {role:'tool',tool_call_id:'a',content:'result'},
 {role:'user',content:[{type:'text',text:'x'.repeat(35000)}]}
]},(_,prompt)=>prompt.includes('result')?'ok':'bad')),'ok')
const large='context '.repeat(40000)+'end-marker'
assert.equal(await content(await ide({messages:[{role:'system',content:large},{role:'user',content:'question'}]},
 (_,prompt)=>prompt.includes(large)&&prompt.includes('question')?'ok':'bad')),'ok')
assert.equal(await content(await ide({messages:[{role:'user',content:'中'.repeat(350000)}]},
 (_,prompt)=>Buffer.byteLength(prompt,'utf8')>1000000?'ok':'bad')),'ok')
const native=await request(()=>{throw Error('HTTP 413: EasyClaw native limit')})
 assert.equal(native.status,413)
 assert.match((await native.json()).error.message,/EasyClaw native limit/)
 const sse=await streamReply(async push=>{push('he');push('llo');return 'hello'},'demo')
 const sseText=await sse.text()
 assert.match(sseText,/"content":"he".*"content":"llo"/s)
 assert.match(sseText,/\[DONE\]/)
 console.log('PASS')
