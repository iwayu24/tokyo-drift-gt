import { readFileSync, writeFileSync } from 'node:fs';

const inventoryUrl = new URL('../docs/asset-inventory.json', import.meta.url);
const target = new URL('../docs/BLENDER-ASSET-CHECKLIST.md', import.meta.url);
const data = JSON.parse(readFileSync(inventoryUrl, 'utf8'));
const stages = {
  tokyo:'東京・丸の内', hakone:'箱根', shonan:'湘南', ginza:'銀座',
  wangan:'湾岸', fuji:'富士', stunt:'お台場', common:'全ステージ・横断',
};
const total = data.groups.flatMap(g => g.items);
const sections = [
  '# TOKYO DRIFT GT｜Blender素材制作チェックリスト',
  '',
  `**制作済み・配置済み ${total.filter(i => i.state === 'placed').length}型／制作済み・未配置 ${total.filter(i => i.state === 'modeled').length}型／未完了 ${Object.values(data.backlog).flat().length}項目。**`,
  '',
  'この一覧は [asset-inventory.json](./asset-inventory.json) から生成しています。対象は現在の7ステージで制作対象にしたオブジェクト。無限の候補すべてを網羅したという意味ではありません。',
  '',
  `- 数え方：${data.polygonNotes}`,
  '- [x] はBlenderで制作し、ゲーム側に配置したもの。生成済みでも未配置ならチェックしない。',
  '- 別エンジン用には、名前付き親ノード・メートル単位・GLB／編集用データを保存。既存の出所未確定モデルは同梱しない。',
  '',
  '## 制作台帳',
];
for (const group of data.groups) {
  sections.push('', `### ${group.label}`, '', `[ゲーム用GLB](../${group.gameGlb}) ／ [Blender生成ソース](../${group.source})`);
  for (const item of group.items) {
    sections.push(`- [${item.state === 'placed' ? 'x' : ' '}] ${item.label} — \`${item.root}\`｜${item.stages.map(s => stages[s]).join('・')}${item.note ? `（${item.note}）` : ''}`);
  }
}
if (data.completedChecklist?.length) {
  sections.push('', '## 今回完了したチェック項目', '');
  const assetLabels = new Map(data.groups.flatMap(g => g.items.map(x => [g.id+':'+x.root,x.label])));
  for (const item of data.completedChecklist) {
    sections.push(`- [x] ${stages[item.stage]}：${item.label} — ${item.assets.map(a => assetLabels.get(a) ?? a).join('、')}`);
  }
}
sections.push('', '## 未制作・未検証のチェックリスト', '', '近距離から見える物 → コース固有の目印 → 背景・LODの順に制作します。');
for (const [stage, items] of Object.entries(data.backlog)) {
  sections.push('', `### ${stages[stage]}`, ...items.map(item => `- [ ] ${item}`));
}
sections.push('', '## 再利用・受け入れチェック', '',
  '- [ ] 制作後、親ノード名・原点・大きさ・材質・出力ファイルを記録する。',
  '- [ ] 編集用Blenderファイルを開けること、GLBに外部テクスチャ参照がないことを確認する。',
  '- [ ] 対象ステージで描画、重なり、衝突範囲、昼夜の見え方を確認してから配置済みにする。',
  '- [ ] 使用条件が不明な素材を再利用セットに混ぜない。',
  '', '### 再利用セットに含めない既存ファイル',
  ...data.excluded.map(f => `- \`${f.path}\`：${f.reason}`), '');
const md = sections.join('\n');
if (process.argv.includes('--check')) {
  if (readFileSync(target, 'utf8') !== md) {
    console.error('Asset checklist needs regeneration: node tools/render-asset-checklist.mjs');
    process.exitCode = 1;
  }
} else {
  writeFileSync(target, md);
}
