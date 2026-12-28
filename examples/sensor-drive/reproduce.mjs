// Run from the repository root with Node 24 after npm ci.
import { init, Sim } from '../../sim.js'
import { fit, examples } from '../../policy/fit.js'
import { installCity } from '../../city.js'
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import { join } from 'node:path'

const out = process.argv[2] || 'sensor-drive-run'
if (existsSync(out)) throw Error('Choose a fresh output directory.')
mkdirSync(out, { recursive: true })
const save = (name, obj) => writeFileSync(join(out,name), typeof obj === 'string' ? obj : JSON.stringify(obj))
installCity(readFileSync(new URL('../../citydata/seoul.bin',import.meta.url)))
await init()

function scene() {
  const s = new Sim('seoul',890)
  s.crowd(0)
  s.spawn('antbot',6,-10,0)
  for (const item of [['barrier',2.5,-17],['cone',.83,-16.7],['cone',4.14,-16.7],
                      ['crate',3,-22],['person',-5,-22]]) assert.ok(s.place(...item))
  s.crowd(12)
  for (let i=0; i<60; i++) s.step(0,0)
  return s
}

const turns = [[.5,0],[2,-.35],[4,0],[5.5,.35],[10,0],[11.6,.32],[13,0],
               [14.6,-.32],[17,0],[18,.28],[19,-.28],[22,0]]
const demo = scene(), logs = []
for (let i=0; i<1320; i++) {
  const t=i/60
  demo.step(t<21 ? .56 : 0, turns.find(([end])=>t<end)[1])
  if (i%6===5) logs.push(demo.sample())
}
demo.world.free()
const model=fit(examples(logs),'ROAM-MyDrive')
save('drive.jsonl',logs.map(r=>JSON.stringify(r)).join('\n'))
save('model.json',model)

const sim=scene(), test=[]
sim.policy=model
assert.ok(sim.routeTo({x:6,z:-26}))
for (let i=0; i<2200 && sim.job; i++) {
  sim.step()
  if (i%2===1) test.push(sim.sample())
}
assert.ok(sim.result)
save('test.json',test)
save('result.json',sim.result)
console.log(model.samples,sim.result)
sim.world.free()
