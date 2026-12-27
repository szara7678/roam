import assert from 'node:assert/strict';
import {translate, matchLocation} from './locale.js';
import districts from './citydata/districts.json' with {type:'json'};
import words from './translations.json' with {type:'json'};
for(const [source,targets] of Object.entries(words)){
  assert.equal(translate(source,'ko'),source);
  for(const [i,lang] of ['en','ja'].entries()){
    const dest=translate(source,lang);
    assert.equal(dest,targets[i],source);
    assert(!/[가-힣]/.test(dest),source);
  }
}
for(const d of districts)for(const label of [d.n,d.station]){
  assert(words[label],label);
  for(const name of [label,...words[label]])assert(matchLocation(name,d.n,d.station));
}
assert(matchLocation('GANGNAM GU','강남구'));
assert(matchLocation('光化門','광화문광장'));
assert.equal(translate('시범 257개로 학습을 마쳤습니다.','en'),'Trained on 257 examples.');
assert.equal(translate('보행자 배치 완료','en'),'Pedestrian placed');
assert.equal(translate('보행자 배치 완료','ja'),'歩行者を配置しました');
console.log('Locale checks passed for',Object.keys(words).length,'messages and',districts.length,'districts');
