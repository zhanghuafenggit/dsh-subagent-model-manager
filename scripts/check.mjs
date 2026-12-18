import fs from 'node:fs'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
const read = path => fs.readFileSync(path, 'utf8')
const pkg = JSON.parse(read('package.json'))
for (const key of ['.', './client', './icon', './cordis.patch.yml']) assert.ok(fs.existsSync(pkg.exports[key]), key)
assert.ok(read(pkg.dsh.bundle.patch).includes('name: ' + pkg.name))
for (const lang of ['en', 'zh']) assert.ok(JSON.parse(read('locale/' + lang + '.json')).meta.title)
for (const file of ['lib/index.js', 'lib/client.js','lib/health.js','lib/rules.js','lib/report.js']) {
  const test = spawnSync(process.execPath, ['--check',file], { encoding: 'utf8' })
  assert.equal(test.status, 0, test.stderr)
  assert.doesNotMatch(read(file), /(?:[a-z]:[\\/](?:Users|IdeaProjects)|sk-[a-zA-Z0-9_-]{16,}|Bearer [\w.-]{10,}|https?:\/\/|fetch\((?!'\/_dsh\/subagent-model-manager\/(?:status|members)')|XMLHttpRequest)/i)
}
for(const key of ['preinstall','install','postinstall','prepare'])assert.ok(!pkg.scripts[key])
console.log('Manifest, entry points, locales, syntax and package privacy checks passed.')
