import fs from 'node:fs'
const source=fs.readFileSync(new URL('./index.mjs',import.meta.url),'utf8')
const {ask,pool}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {ask,pool}').toString('base64'))
await Promise.all(pool.slice(1).map(async id=>{
 try{const text=await ask(id,'Reply only OK'); console.log(id,text.trim()==='OK'?'OK':'Unexpected reply')}
 catch{console.log(id,'Failed')}
}))
