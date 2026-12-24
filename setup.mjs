import fs from 'node:fs'
import {homedir} from 'node:os'
import path from 'node:path'
const root=path.join(homedir(),'.easyclaw'), file=path.join(root,'easyclaw.json')
const raw=fs.readFileSync(file,'utf8'), c=JSON.parse(raw), g=c.gateway
if(g.bind!=='loopback'||g.auth.mode!=='token'||!g.auth.token) throw Error('Need loopback + token')
for(const [id,model] of Object.entries({'magpie-local':'deepseek.deepseek-v4-flash','magpie-glm':'zai.glm-5.3-flash','magpie-mimo':'xiaomi.mimo-v2.6-flash'})){if(c.agents.list.some(a=>a.id===id))continue
c.agents.list.push({id,workspace:path.join(root,'workspace-'+id),tools:{deny:['*']},model:{primary:'easyclaw/'+model,fallbacks:[]}})
}
const staged=file+'.magpie-stage.json'
if(process.argv.includes('--apply')){
 if(fs.readFileSync(staged,'utf8')!==JSON.stringify(c,null,2))throw Error('Config changed')
 fs.copyFileSync(file,file+'.before-magpie-'+Date.now(),fs.constants.COPYFILE_EXCL)
 fs.renameSync(staged,file)
}else fs.writeFileSync(staged,JSON.stringify(c,null,2))

