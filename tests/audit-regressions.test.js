'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const AI = require('../ai');
const CV = require('../cvlib');
const FF = require('../formfill');
const S = require('../secrets');
const store = {
  cv: CV.normalizeCv({personal:{fullName:'Test Person',headline:'Product Manager',email:'test@example.invalid'},summary:'Built products.', experience:[{company:'Example Co',role:'Manager',period:'2020–2022',achievements:['Managed 5 employees.','Delivered a product.']}],skills:{hard:['Product Management']},languages:['English A2']}),
  conditions:{salaryMin:150000,relocation:true}, settings:{ai:{provider:'local'}}
};
test('real AI entry rejects added facts, restores source and keeps verified text', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({ok:true,text:async()=>JSON.stringify({choices:[{message:{content:JSON.stringify({
    title:'Expert CEO', headline:'CEO with 30 years', summary:'Led 125 people and saved $50 million',
    experience:[{company:'Example Co',role:'Manager',period:'2020–2022',bullets:['Led 125 people and saved $50 million','Delivered a product.']},{company:'Invented Co',role:'CFO',period:'2010–2018',bullets:['fake']}],
    skills:['Product Management','Kubernetes'],keywords:['Kubernetes'],matched:['Kubernetes']
  })}}]})});
  try {
    const r = await AI.runAI({task:'resume.tailor',input:{vacancy:{title:'Product Manager'}}},store);
    assert.equal(r._source,'ai');
    assert.equal(r.summary,'Built products.');
    assert.equal(r.headline,'Product Manager');
    assert.deepEqual(r.experience.map(x=>x.company),['Example Co']);
    assert.deepEqual(r.experience[0].bullets,['Delivered a product.']);
    assert.deepEqual(r.skills,['Product Management']);
    assert.ok(!JSON.stringify(r).includes('Kubernetes'));
  } finally {global.fetch=originalFetch}
});
test('real form entry never calls provider and does not fill consent, visa, salary currency or existing values', async () => {
  const originalFetch=global.fetch;
  global.fetch=async()=>{throw Error('network must not run')};
  try {
    const r=await AI.runAI({task:'form.fill',input:{lang:'en',fields:[
      {i:0,type:'text',label:'First name'}, {i:1,type:'radio',label:'Work authorization', options:['Yes','No']},
      {i:2,type:'checkbox',label:'I agree to terms'}, {i:3,type:'number',label:'Expected salary USD per month'},
      {i:4,type:'email',label:'Email',value:'already@example.invalid'}, {i:5,type:'textarea',label:'Why do you want this role?'},
      {i:6,type:'number',label:'Expected salary RUB per month'}, {i:7,type:'text',label:'Visa sponsorship email'}
    ]}},store);
    assert.deepEqual(r.answers.map(x=>[x.i,x.value]),[[0,'Test'],[6,'150000']]);
    assert.deepEqual(r.ask.map(x=>x.i),[1,2,3,5,7]);
    const q=await AI.runAI({task:'form.ask',input:{field:{type:'radio',label:'Work authorization'}}},store);
    assert.equal(q.answer,'');
  } finally {global.fetch=originalFetch}
});
test('same-currency monthly salaries filter; foreign currency and unknown remain unresolved', () => {
  const base={title:'Product Manager',salaryTo:2000,salaryCurrency:'USD',salaryPeriod:'month'};
  assert.equal(CV.filterReason(base,store.conditions),null);
  assert.ok(CV.matchVacancy(base,store.cv,[],store.conditions).eligibility.unknown.some(x=>/зарплата/.test(x)));
  assert.match(CV.filterReason({...base,salaryCurrency:'RUB'},store.conditions),/зарплата/);
  assert.equal(CV.filterReason({...base,salaryCurrency:'RUB',salaryPeriod:'hour'},store.conditions),null);
  assert.equal(FF.ruleFill([{i:0,type:'number',label:'Salary (RUB/year)'}],FF.profileFor(store.cv,'en',store.conditions)).length,0);
});
test('hard language criterion blocks explicitly below level; relocation does not verify work authorization / timezone', () => {
  const v={title:'Product Manager',snippet:'English C1. Work authorization required. CET time zone.', city:'Berlin',format:'office'};
  const r=CV.matchVacancy(v,store.cv,[],{...store.conditions,cities:['Moscow']});
  assert.equal(r.eligibility.status,'blocked');
  assert.match(r.filtered,/английский/);
  assert.ok(r.eligibility.unknown.some(x=>/право/.test(x)));
  assert.ok(r.eligibility.unknown.some(x=>/часовой/.test(x)));
});
test('dedupe only exact canonical advertisements and known job-specific apply URLs',()=>{
  const a={url:'https://example.invalid/jobs/123?ref=5&utm_source=ig#top'};
  const b={url:'https://example.invalid/jobs/123?ref=5'};
  assert.deepEqual(CV.vacancyIdentity(a),CV.vacancyIdentity(b));
  assert.notDeepEqual(CV.vacancyIdentity(b),CV.vacancyIdentity({...b,url:'https://example.invalid/jobs/123?ref=6'}));
  const official={url:'https://boards.greenhouse.io/binance/jobs/5086691101'};
  const aggregate={url:'https://aggregator.invalid/x',applyUrl:official.url+'?utm_source=feed'};
  assert.ok(CV.vacancyIdentity(aggregate).includes(CV.vacancyIdentity(official)[0]));
  assert.ok(!CV.vacancyIdentity({url:'https://t.me/a/1',applyUrl:'https://example.invalid/contact'}).includes('https://example.invalid/contact'));
});
test('secrets fail closed, preserve unavailable ciphertext, and migrate old plaintext when storage works',()=>{
  const no={isEncryptionAvailable:()=>false};
  const yes={isEncryptionAvailable:()=>true,encryptString:s=>Buffer.from('mock:'+s),decryptString:b=>b.toString().slice(5)};
  const data={settings:{ai:{apiKey:'synthetic-key',keys:{openai:'synthetic-key'}},sources:{joobleKey:'j'},update:{token:'t'}}};
  assert.throws(()=>S.encryptKey(data,no),/недоступно/);
  assert.throws(()=>S.encryptKey(data,{...yes,getSelectedStorageBackend:()=> 'basic_text'}),/недоступно/);
  const cipher=S.encryptKey(data,yes);
  assert.ok(cipher.settings.ai.apiKeyEnc && !cipher.settings.ai.apiKey);
  const locked=S.decryptKey(structuredClone(cipher),no);
  assert.equal(locked.settings.ai.apiKey,'');
  assert.equal(S.encryptKey(locked,no).settings.ai.apiKeyEnc,cipher.settings.ai.apiKeyEnc);
  assert.throws(()=>S.encryptKey({...locked,settings:{...locked.settings,ai:{...locked.settings.ai,apiKey:'other'}}},yes),/не заменён/);
  assert.deepEqual(S.decryptKey(cipher,yes),data);
});

test('unknown mandatory conditions require explicit per-vacancy review, changed facts invalidate it',()=>{
  let v={title:'Product Manager',snippet:'Work authorization required',url:'https://example.invalid/v'};
  assert.equal(CV.canAutoApply(v,store.cv,[],store.conditions),false);
  v.eligibilityReviewed=CV.eligibilityReviewKey(v,store.cv,store.conditions);
  assert.equal(CV.canAutoApply(v,store.cv,[],store.conditions),true);
  assert.equal(CV.canAutoApply({...v,snippet:'English C1 required'},store.cv,[],store.conditions),false);
  assert.equal(CV.canAutoApply(v,store.cv,[],{...store.conditions,salaryMin:200000}),false);
});
