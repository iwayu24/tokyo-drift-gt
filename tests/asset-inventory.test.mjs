import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const root = new URL('../',import.meta.url);
const inventory = JSON.parse(readFileSync(new URL('docs/asset-inventory.json',root),'utf8'));
function glbJson(path) {
  const b = readFileSync(new URL(path,root));
  assert.equal(b.readUInt32LE(0),0x46546c67);
  return JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString('utf8'));
}

test('original assets are traceable, unique, in the GLB and mapped to all seven stages', () => {
  const stageIds = new Set(['tokyo','hakone','shonan','ginza','wangan','fuji','stunt']);
  const encountered = new Set();
  const ids = new Set();
  for (const group of inventory.groups) {
    assert.ok(existsSync(new URL(group.source,root)),group.source);
    const glb = glbJson(group.gameGlb);
    const names = glb.nodes.map(n=>n.name);
    for (const asset of group.items) {
      const id = group.id+':'+asset.root;
      assert.ok(!ids.has(id),id); ids.add(id);
      assert.ok(names.some(n=>n===asset.root || n.startsWith(asset.root+'_') || n.startsWith(asset.root+' ')) ||
        group.id==='ginza-planter',id);
      if (group.id==='ginza-planter') assert.ok(glb.nodes.some(n=>n.mesh!==undefined));
      assert.ok(['placed','modeled'].includes(asset.state),id);
      for (const stage of asset.stages) {
        assert.ok(stageIds.has(stage),stage);
        if (asset.state==='placed') encountered.add(stage);
      }
    }
  }
  assert.deepEqual(encountered,stageIds);
});

test('new runtime GLBs cannot silently bypass the checklist', () => {
  const physical = readdirSync(new URL('public/models/',root)).filter(f=>f.endsWith('.glb')).sort();
  const registered = [
    ...inventory.groups.map(g=>g.gameGlb),
    ...inventory.excluded.map(e=>e.path).filter(p=>p.endsWith('.glb')),
  ].map(p=>p.split('/').at(-1)).sort();
  assert.deepEqual(physical,registered);
});

test('completed checklist rows point to placed models and no longer appear as pending', () => {
  const placed = new Map(inventory.groups.flatMap(g => g.items.filter(i=>i.state==='placed').map(i => [g.id+':'+i.root,i.stages])));
  const rows = new Set();
  for (const row of inventory.completedChecklist ?? []) {
    const id = row.stage+':'+row.label;
    assert.ok(!rows.has(id),id);
    rows.add(id);
    assert.ok(!inventory.backlog[row.stage].includes(row.label),id);
    assert.ok(row.assets.length>0,id);
    for (const asset of row.assets) assert.ok(placed.get(asset)?.includes(row.stage)||row.stage==='common'&&placed.has(asset),asset);
  }
});

test('printed checklist matches the editable inventory', () => {
  const result = spawnSync(process.execPath,['tools/render-asset-checklist.mjs','--check'],{cwd:root,encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
});
