import { Sandbox } from "./sandbox-sdk.mjs";
import { PublicError } from "./http.mjs";
import { verifyPage } from "./verify-page.mjs";

const cwd="/vercel/sandbox/worker";
const env={LD_LIBRARY_PATH:[cwd+"/os/lib",cwd+"/os/usr/lib/x86_64-linux-gnu",cwd+"/bin"].join(":"),FONTCONFIG_PATH:"/tmp/fonts"};
export async function withWorker(fn) {
  const snapshotId=process.env.AGENTVERSE_WORKER_SNAPSHOT?.trim();
  if(!snapshotId)throw new PublicError("The hosted worker has not been configured.",503);
  let box;
  try {
    box=await Sandbox.create({name:"agentverse-public-"+Math.floor(Date.now()/300000),persistent:false,
      source:{type:"snapshot",snapshotId},networkPolicy:"deny-all",resources:{vcpus:4},timeout:265000});
  }catch(e){
    const status=e.status || e.statusCode || e.response?.status;
    throw new PublicError(status===409?"The free worker is serving another visitor. Try again shortly.":"The free worker is unavailable. Check the Hobby quota or try again later. ("+(Number(status)||"worker")+")",503);
  }
  try{return await fn(box);}finally{await box.delete({deleteOrphanSnapshots:true}).catch(()=>{});}
}
const clean=text=>text.replaceAll("<|","< |");
export async function generate(box, key, system, request, schema, tokens) {
  const user=typeof request==="string"?request:JSON.stringify(request);
  if(key){
    let response;
    try {
      response=await fetch("https://api.openai.com/v1/chat/completions",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},
        body:JSON.stringify({model:"gpt-4.1-mini",temperature:0,max_completion_tokens:tokens,...(schema?{response_format:{type:"json_object"}}:{}),
          messages:[{role:"system",content:schema?system+" Return JSON matching "+JSON.stringify(schema):system},{role:"user",content:user}]}),signal:AbortSignal.timeout(75000),redirect:"error"});
    }catch{throw new PublicError("The OpenAI request timed out or could not connect.",502);}
    if(!response.ok)throw new PublicError("OpenAI declined the request (HTTP "+response.status+"). Check your key, access and billing.",502);
    try{const content=(await response.json()).choices[0].message.content;return schema?JSON.parse(content):content;}catch{throw new PublicError("OpenAI returned an incomplete response. Try a smaller request.",502);}
  }
  const prompt="<|im_start|>system\n"+system+"<|im_end|>\n<|im_start|>user\n"+clean(user)+"<|im_end|>\n<|im_start|>assistant\n";
  const run=await box.runCommand({cmd:"./bin/llama-completion",cwd,env,args:["-m","model.gguf","--offline","--no-conversation","--no-display-prompt",
    "--no-warmup","-ngl","0","-t","4","-c","8192","-n",String(tokens),"--seed","42","--temp","0",...(schema?["--json-schema",JSON.stringify(schema)]:[]),"-p",prompt]});
  if(run.exitCode!==0)throw new PublicError("The free model could not process this request. Try a smaller page.",502);
  try{const content=(await run.stdout()).replace(/\s*\[end of text\]\s*$/i,"").trim();return schema?JSON.parse(content):content;}catch{throw new PublicError("The free model returned an incomplete edit. Try a smaller change.",422);}
}
export async function verify(box, html,checks){
  await box.writeFiles([
    {path:cwd+"/trial.json",content:Buffer.from(JSON.stringify({html,checks}))},
    {path:cwd+"/verify.cjs",content:Buffer.from("("+verifyPage.toString()+")().catch(()=>process.exit(1))")}
  ]);
  const run=await box.runCommand({cmd:"timeout",args:["30","node","verify.cjs"],cwd,env});
  if(run.exitCode!==0)throw new PublicError("The independent browser check timed out or could not start.",502);
  try{return JSON.parse(await run.stdout());}catch{throw new PublicError("The browser returned no usable test results.",502);}
}
