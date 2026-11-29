// Serialized into a disposable Node process with its own offline Chromium.
export async function verifyPage(){
  const {readFileSync}=require("node:fs");
  const {html,checks}=JSON.parse(readFileSync("trial.json","utf8"));
  const {default: chromium}=await import("@sparticuz/chromium");
  const {default: puppeteer}=await import("puppeteer-core");
  const browser=await puppeteer.launch({args:chromium.args,executablePath:await chromium.executablePath(),headless:true});
  const results=[];
  try {
    for(const check of checks){
      const page=await browser.newPage();
      let observed="",passed=false;
      try {
        await page.setRequestInterception(true);
        page.on("request",req=>req.abort().catch(()=>{}));
        page.setDefaultTimeout(2500);
        let scriptError=false;
        page.on("pageerror",()=>{scriptError=true;});
        await page.setContent(html,{waitUntil:"domcontentloaded",timeout:4000});
        for(const action of check.actions){
          if(action.type==="click")await page.click(action.selector);
          else{
            await page.focus(action.selector);
            await page.keyboard.press("Control+a");await page.keyboard.press("Backspace");
            await page.keyboard.type(action.value);
          }
        }
        await new Promise(resolve=>setTimeout(resolve,100));
        const actual=await page.mainFrame().isolatedRealm().evaluate((selector,property)=>{
          const el=document.querySelector(selector);
          if(!el || !el.getClientRects().length || getComputedStyle(el).visibility==="hidden")return null;
          if(property==="value" && !el.matches("input:not([type=button]):not([type=submit]), textarea, select"))return null;
          return String(property==="value" ? el.value : el.innerText).trim();
        },check.selector,check.property);
        observed=scriptError?"Page script error":actual===null?"Element missing or hidden":actual.slice(0,250);
        passed=!scriptError && actual!==null && actual===check.expected;
      }catch{observed="Browser action or selector failed";}
      results.push({name:check.name,passed,observed});
      await page.close();
    }
  }finally{await browser.close();}
  process.stdout.write(JSON.stringify(results));
}
