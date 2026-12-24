import assert from 'node:assert/strict'
import fs from 'node:fs'
const source=fs.readFileSync(new URL('./index.mjs',import.meta.url),'utf8')
const {handle,cooldown}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {handle,cooldown}').toString('base64'))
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
console.log('PASS')
