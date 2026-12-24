import fs from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {randomUUID} from 'node:crypto'
const root=join(homedir(),'.easyclaw'),file=join(root,'easyclaw.json')
const config=()=>JSON.parse(fs.readFileSync(file,'utf8'))
const run=promisify(execFile)
const provider='easyclaw-local',base='http://127.0.0.1:10089/v1'
const pool=['magpie-local','magpie-glm','magpie-mimo']
const cooldown=new Map()
const quota=/insufficient_quota|quota (?:exceeded|exhausted)|rate.limit|\b429\b|额度(?:已)?(?:不足|用尽|耗尽)|积分不足|余额不足/i
const levels=['off','minimal','low','medium','high','xhigh','max','adaptive']
function catalog(){
 const entries=new Map()
 for(const m of config().models.providers.easyclaw.models){
  if(!/^[a-z0-9._-]+$/i.test(m.id))continue
  const options=levels.filter(level=>m.thinkingLevels?.includes(level))
  entries.set(m.id,{id:m.id,options,defaultLevel:m.thinkingDefault})
  for(const thinking of options)entries.set(m.id+'--'+thinking,{id:m.id,options,thinking})
 }
 return entries
}
function models(){
 const common={tool_call:false,limit:{context:14000,output:4096}}
 const out={auto:{...common,name:'EasyClaw Auto'}}
 try{
  for(const [key,m] of catalog()){
   out[key]={...common,name:m.id+' · '+(m.thinking||'默认 '+(m.defaultLevel||'')),reasoning:!m.thinking&&m.options.length>0}
  }
 }catch{/* Allow plugin discovery before EasyClaw installation. */}
 return out
}
async function ask(agent,message,signal,choice){
 const c=config(), a=c.agents.list.find(v=>v.id===agent)
 if(!a?.tools?.deny?.includes('*')||c.gateway.bind!=='loopback'||!a.model.primary.startsWith('easyclaw/'))throw Error('Agent configuration unavailable')
 const m=fs.readFileSync(join(root,'easyclaw.cmd'),'utf8').match(/"([^"]+easyclaw\.exe)"\s+"([^"]+openclaw\.mjs)"/i)
 if(!m)throw Error('EasyClaw CLI unavailable')
 const params={
  sessionKey:'agent:'+agent+':explicit:'+randomUUID(),
  idempotencyKey:randomUUID(),message,
  ...(choice?{model:'easyclaw/'+choice.id,thinking:choice.thinking||choice.defaultLevel}:{})
 }
 const encoded=JSON.stringify(params)
 if(encoded.length+(encoded.match(/["\\]/g)?.length||0)>30000)throw Error('Command line too long')
 const {stdout}=await run(m[1],[m[2],'gateway','call','agent','--json','--expect-final','--timeout','185000','--params',encoded],{windowsHide:true,timeout:195000,signal,maxBuffer:8388608,env:{...process.env,ELECTRON_RUN_AS_NODE:'1',OPENCLAW_STATE_DIR:root,OPENCLAW_CONFIG_PATH:file,OPENCLAW_BUNDLED_SKILLS_DIR:join(root,'bundled-skills')}})
 const data=JSON.parse(stdout.slice(stdout.search(/\{\s*"runId"/)))
 const result=data.result
 if(data.status!=='ok'||result?.meta?.error||result?.payloads?.some(p=>p.isError))throw Error(JSON.stringify(data))
 if(choice&&result.meta?.agentMeta?.model!==choice.id)throw Error('Gateway returned a different model')
 const answer=result?.payloads?.map(p=>p.text).filter(Boolean).join('\n')
 if(!answer)throw Error('Empty response')
 return answer
}
async function route(message,signal,invoke=ask){
 for(const id of pool){
  if(cooldown.get(id)>Date.now())continue
  try{return await invoke(id,message,signal)}
  catch(e){
   if(signal?.aborted||!quota.test(e.stderr||e.message.split('Command failed:')[0]))throw e
   cooldown.set(id,Date.now()+60000)
  }
 }
 return null
}
function reply(content,stream,model){
 const common={id:'chatcmpl-'+randomUUID(),model,created:Math.floor(Date.now()/1000)}
 const message={role:'assistant',content}
 if(!stream)return Response.json({...common,object:'chat.completion',choices:[{index:0,message,finish_reason:'stop'}]})
 const chunk=(delta,finish_reason)=>'data: '+JSON.stringify({...common,object:'chat.completion.chunk',choices:[{index:0,delta,finish_reason}]})+'\n\n'
 return new Response(chunk(message,null)+chunk({},'stop')+'data: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}})
}
const error=(status,message)=>Response.json({error:{message}},{status})
async function handle(input,init,invoke){
 try{
  const b=JSON.parse(init.body)
  if(b.tools?.length||!b.messages?.length)return error(400,'Text chat only')
  const messages=b.messages.map(({role,content})=>({role,content:Array.isArray(content)&&content.every(p=>p.type==='text')?content.map(p=>p.text).join(''):content}))
  if(messages.some(m=>typeof m.content!=='string'||!['system','developer','user','assistant'].includes(m.role)))return error(400,'Unsupported message')
  const prompt='Answer the last user request in this conversation. Return only the assistant response.\n'+JSON.stringify(messages)
  if(prompt.length>14000)return error(413,'EasyClaw CLI input too long')
  const model=(b.model??'auto').replace(/^easyclaw-local\//,'')
  let answer
  if(model==='auto'){
   answer=await route(prompt,init.signal,invoke)
  }else{
   const choice=catalog().get(model)
   if(!choice)return error(400,'Unknown EasyClaw model')
   const effort=b.reasoning_effort??b.reasoning?.effort
   if(!choice.thinking&&effort&&effort!=='auto'){
    choice.thinking=effort==='none'?'off':effort
    if(!choice.options.includes(choice.thinking))return error(400,'Supported efforts: '+choice.options.join(', '))
   }
   try{answer=await (invoke||ask)(pool[0],prompt,init.signal,choice)}
   catch(e){
    if(quota.test(e.stderr||e.message.split('Command failed:')[0]))return error(429,'Selected model quota exhausted')
    throw e
   }
  }
  return answer===null?error(429,'EasyClaw model pool exhausted'):reply(answer,b.stream,model)
 }catch{return error(502,'EasyClaw local request failed. Check desktop gateway and agent configuration.')}
}
export const EasyClawPlugin=async()=>({
 config:async cfg=>{cfg.provider??={};cfg.provider[provider]={name:'EasyClaw Local',npm:'@ai-sdk/openai-compatible',api:base,models:models()}},
 auth:{provider,methods:[{type:'api',label:'Local CLI (enter local)'}],async loader(getAuth){
 if((await getAuth())?.type!=='api')return {}
 return {baseURL:base,fetch:(input,init)=>handle(input,init)}
 }}
})
