import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const repo=process.argv[2]
if (repo && !/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9][\w.-]{0,99}$/.test(repo))
  throw Error('请使用 GitHub 的 owner/repo 格式')
const file='package.json'
const pkg=JSON.parse(readFileSync(file,'utf8'))
const out=resolve('dist')
mkdirSync(out,{recursive:true})
if (repo) {
  pkg.repository={type:'git',url:'git+https://github.com/'+repo+'.git'}
  pkg.homepage='https://github.com/'+repo+'#readme'
  writeFileSync(file, JSON.stringify(pkg,null,2)+'\n')
}
function node(args, capture=false) {
  const result=spawnSync(process.execPath,args,{encoding:'utf8',stdio:capture?'pipe':'inherit'})
  if(result.status!==0) throw Error(result.stderr || '发布检查失败')
  return result.stdout
}
node(['scripts/check.mjs'])
node(['--test'])
if(!process.env.npm_execpath)throw Error('请使用 npm run release 执行')
const pack=['pack','--json','--ignore-scripts','--pack-destination',out]
const report=JSON.parse(node([process.env.npm_execpath,...pack,'--dry-run'],true))[0]
const expected=['LICENSE','README.md','CHANGELOG.md','icon.svg','locale/en.json','locale/zh.json','package.json','lib/client.js','lib/index.js','lib/health.js','lib/rules.js','lib/report.js','cordis.patch.yml']
assert.deepEqual(report.files.map(f=>f.path).sort(),expected.sort())
const actual=JSON.parse(node([process.env.npm_execpath,...pack],true))[0]
assert.deepEqual(actual.files.map(f=>f.path).sort(), expected)
const sum=createHash('sha256').update(readFileSync(join(out,actual.filename))).digest('hex')
writeFileSync(join(out,actual.filename+'.sha256'),sum+'  '+actual.filename+'\n')
const id=repo || 'zhanghuafenggit/dsh-subagent-model-manager'
const link='https://github.com/'+id
const yaml=[
  'url: '+link,
  'name: '+id,
  'category: model',
  'icon: https://raw.githubusercontent.com/'+id+'/main/docs/icon.png',
  'description:',
  '  en: Keep reused subagents in sync with the main model or route by member and task keywords, with fallback or stop on failure.',
  '  zh: 让复用的子智能体持续跟随主模型，或按成员与任务关键词指定模型和推理强度，不可用时可回退或停止。',
  'tarball: '+link+'/releases/download/v'+pkg.version+'/'+actual.filename,
].join('\n')+'\n'
const submission=join(out,id.replace('/','__')+'.yml')
writeFileSync(submission,yaml)
console.log('Verified',actual.filename,sum,submission)
