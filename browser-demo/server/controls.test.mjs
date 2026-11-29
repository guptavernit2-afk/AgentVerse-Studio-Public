import assert from "node:assert/strict";
import test from "node:test";
import {applyPatch} from "diff";
import {createTwoFilesPatch} from "diff";
import {applyEdits,buildApproved,planBuild,validatePlan} from "./build.mjs";
import {endpoint,openTicket,ticket} from "./http.mjs";
import {inspectRepo,previewHtml,textSelectors} from "./repository.mjs";
import {generate} from "./worker.mjs";
process.env.AGENTVERSE_PLAN_SECRET="local-test-fixture";
test("edited, expired and wrong-purpose approvals are rejected",()=>{
  const t=ticket("plan",{rev:"test"});assert.deepEqual(openTicket("plan",t),{rev:"test"});
  assert.throws(()=>openTicket("plan","X"+t));assert.throws(()=>openTicket("preview",t));
  const now=Date.now;try{Date.now=()=>now()+31*60_000;assert.throws(()=>openTicket("plan",t));}finally{Date.now=now;}
});
test("approval required before remote reads or inference",async()=>{
  await assert.rejects(()=>buildApproved({approved:false}));await assert.rejects(()=>buildApproved({approved:true,approval:"bad"}));
});
test("opaque iframe origin is accepted for a signed preview and rejected for JSON jobs",async()=>{
  const token=ticket("preview","<p>Verified</p>");
  const res={setHeader(){},status(n){this.code=n;return this;},send(v){this.body=v;},json(v){this.body=v;}};
  const req={method:"POST",headers:{origin:"null",host:"example.org","content-type":"application/x-www-form-urlencoded"},body:{preview:token}};
  await endpoint(body=>({html:openTicket("preview",body.preview),csp:"sandbox"}),"form")(req,res);
  assert.equal(res.code,200);assert.equal(res.body,"<p>Verified</p>");
  req.headers["content-type"]="application/json";await endpoint(()=>{throw Error("unexpected call");})(req,res);
  assert.equal(res.code,400);assert.match(res.body.error,/own tab/);
});
test("rejects malformed provider credentials and external repo hosts before work",async()=>{
  await assert.rejects(()=>planBuild({provider:"openai",key:"fake",brief:"edit"}),/key/);
  await assert.rejects(()=>inspectRepo("https://elsewhere.example/a/b"),/github/);
});
test("edits must be unique and actual, including for a new file",()=>{
  assert.throws(()=>applyEdits("aa",{edits:[{before:"a",after:"b"}]}));
  assert.throws(()=>applyEdits("a",{edits:[{before:"a",after:"a"}]}));
  const edits={edits:[{before:"",after:"<p>Hello</p>"}]};
  assert.equal(applyEdits("",edits),"<p>Hello</p>");
  assert.equal(applyPatch("",createTwoFilesPatch("/dev/null","b/index.html","","<p>Hello</p>")),"<p>Hello</p>");
});
test("checks for existing wording are grounded in the page being edited",()=>{
  const choices=textSelectors('<title>Page</title><script>void 0</script><p id="notice" class="message">Old wording</p>');
  assert.deepEqual(choices,["p","#notice",".message"]);
});
test("rejects conflicting results for the same click and allows a second click to flip back",()=>{
  const repo={files:{"index.html":""}};
  const click={type:"click",selector:"#flip",value:""};
  const check={name:"Reveal",actions:[click],selector:"#card",property:"text",expected:"Tokyo"};
  const back={...check,name:"Reverse",expected:"Question",actions:[{...click,value:"unused"}]};
  const plan={title:"Flashcard",summary:"Flip between the question and answer.",target:"index.html",checks:[check,back]};
  assert.throws(()=>validatePlan(plan,repo),/different results from the same steps/);
  back.actions.push(click);
  assert.equal(validatePlan(plan,repo).checks.length,2);
  check.actions=[{type:"fill",selector:"#city",value:"Tokyo"}];
  back.actions=[{type:"fill",selector:"#city",value:"Paris"}];
  assert.equal(validatePlan(plan,repo).checks.length,2);
});
test("preview bundles the submitted files and rejects unresolved or network assets",()=>{
  const repo={entry:"index.html"},files={"index.html":'<p>go</p><script src="app.js"></script>',"app.js":"void 0"};
  const html=previewHtml(repo,files);assert.match(html,/Content-Security-Policy/);assert.match(html,/<script>void 0<\/script>/);
  assert.throws(()=>previewHtml(repo,{"index.html":files["index.html"]}),/unavailable/);
  assert.throws(()=>previewHtml(repo,{"index.html":'<script src="https://example.org/app.js"></script>'}),/local CSS/);
});
test("MOCK optional provider sends the key only in the authorization header",async()=>{
  const original=globalThis.fetch;
  const key="sk-MOCK-agentverse-user-owned";
  const call=(status)=>{globalThis.fetch=async(url,options)=>{
    assert.equal(url,"https://api.openai.com/v1/chat/completions");
    assert.equal(options.headers.Authorization,"Bearer "+key);
    assert.equal(options.body.includes(key),false);
    return new Response(JSON.stringify({choices:[{message:{content:'{"ok":true}'}}]}),{status});
  };};
  try{
    call(200);assert.deepEqual(await generate(null,key,"system","public page",{},50),{ok:true});
    call(401);await assert.rejects(()=>generate(null,key,"system","public page",{},50),e=>e.message.includes("401") && !e.message.includes(key));
  }finally{globalThis.fetch=original;}
});
