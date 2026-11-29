// A direct file has no build API. Send only the visitor to the public entry point.
if (location.protocol === "file:") location.replace("https://agentverse-studio-demo.vercel.app/");
const $=id=>document.getElementById(id);
let approval="",currentPatch="",busy=false;
function status(message,error=false){$("status").textContent=message;$("status").dataset.error=String(error);}
function reset(){
  approval="";currentPatch="";$("approval").hidden=true;$("delivery").hidden=true;
  document.querySelector("iframe").src="about:blank";status("");
}
function lock(value){
  busy=value;
  for(const el of document.querySelectorAll("#request input,#request select,#request textarea,#plan-button,#build,#example,#revise"))el.disabled=value;
}
function itemList(el,items){
  el.replaceChildren(...items.map(text=>{const li=document.createElement("li");li.textContent=text;return li;}));
}
async function post(path,body){
  const res=await fetch("/api/"+path,{method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",body:JSON.stringify(body)});
  const data=await res.json().catch(()=>({error:"The hosted request timed out or the service is unavailable."}));
  if(!res.ok || data.error)throw Error(data.error || "Request failed.");return data;
}
$("request").addEventListener("input",reset);
$("revise").onclick=()=>{
  if(busy)return;
  reset();
  $("brief").focus();
};
$("provider").addEventListener("change",()=>{
  const byok=$("provider").value==="openai";$("key-section").hidden=!byok;$("key").required=byok;if(!byok)$("key").value="";
});
$("example").onclick=()=>{
  reset();$("repo").value="https://github.com/octocat/Spoon-Knife";$("entry").value="index.html";
  $("brief").value="Change the existing paragraph text to exactly 'Welcome aboard, crew!'. Keep the other elements and styling. Check the visible p text.";$("brief").focus();
};
$("request").onsubmit=async e=>{
  e.preventDefault();if(busy)return;reset();lock(true);status("Inspecting the repository and generating a plan. This can take a minute.");
  try{
    const data=await post("plan",{repo:$("repo").value,entry:$("entry").value,brief:$("brief").value,provider:$("provider").value,key:$("key").value});
    approval=data.approval;$("plan-title").textContent=data.plan.title;$("summary").textContent=data.plan.summary;
    $("source").textContent=data.slug+" @ "+data.head+" · "+data.plan.target;
    itemList($("checks"),data.plan.checks.map(c=>c.name+" — "+c.actions.map(a=>a.type+" "+a.selector+(a.type==="fill"?" with "+a.value:"")+", ").join("")+c.selector+" "+c.property+" equals “"+c.expected+"”"));
    $("approval").hidden=false;status("Plan ready for your approval.");$("approval").scrollIntoView({block:"start"});
  }catch(e){status(e.message,true);}finally{lock(false);}
};
function showRun(title,checks,error){
  const section=document.createElement("section"),label=document.createElement("strong"),list=document.createElement("ul");
  label.textContent=title;itemList(list,error?[error]:checks.map(c=>(c.passed?"PASS":"FAIL")+" · "+c.name+" · "+(c.observed || "(empty)")));
  section.append(label,list);$("history").append(section);
}
function preview(token){
  const form=document.createElement("form"),field=document.createElement("input");
  form.method="post";form.action="/api/preview";form.target="app-output";field.type="hidden";field.name="preview";field.value=token;
  form.append(field);document.body.append(form);form.submit();form.remove();
}
$("build").onclick=async()=>{
  if(busy || !approval)return;lock(true);$("delivery").hidden=true;status("Building the approved change and running browser checks. A repair may take a few minutes.");
  try{
    const r=await post("build",{approved:true,approval,key:$("key").value});$("history").replaceChildren();showRun("Original commit",r.baseline);
    for(const a of r.attempts)showRun((a.attempt===1?"Coding agent":"Repair agent")+(a.kept?" · retained":" · discarded"),a.results,a.error);
    currentPatch=r.patch;$("patch").textContent=r.patch;$("changes").hidden=!r.patch;
    $("outcome").textContent=r.verified?"All approved checks passed":"Build needs review";
    $("preview-box").hidden=!r.preview;$("delivery").hidden=false;if(r.preview)preview(r.preview);
    status(r.verified?"Build complete. The tested patch and preview are ready.":"The agents could not pass every approved check. Review the results.",!r.verified);
    $("delivery").scrollIntoView({block:"start"});approval="";$("key").value="";
  }catch(e){status(e.message,true);}finally{lock(false);$("build").disabled=!approval;}
};
$("download").onclick=()=>{
  const url=URL.createObjectURL(new Blob([currentPatch],{type:"text/x-diff"}));
  const a=document.createElement("a");a.href=url;a.download="agentverse.patch";a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
};
