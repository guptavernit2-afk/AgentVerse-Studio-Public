import { createHmac, timingSafeEqual } from "node:crypto";

export function ticket(kind, payload) {
  const data = Buffer.from(JSON.stringify({kind, expires:Date.now()+30*60_000, payload})).toString("base64url");
  return data+"."+signature(data);
}
function signature(data) {
  if (!process.env.AGENTVERSE_PLAN_SECRET?.trim()) throw Error("The approval service is unavailable.");
  return createHmac("sha256", process.env.AGENTVERSE_PLAN_SECRET.trim()).update(data).digest("base64url");
}
export function openTicket(kind, token) {
  const [data, mac, extra] = String(token || "").split(".");
  const expected = Buffer.from(signature(data));
  const supplied = Buffer.from(mac || "");
  if (extra !== undefined || supplied.length!==expected.length || !timingSafeEqual(expected,supplied)) throw Error("Invalid approval or preview link.");
  const result = JSON.parse(Buffer.from(data,"base64url"));
  if (result.kind!==kind || result.expires<Date.now()) throw Error("This approval or preview expired. Create a new plan.");
  return result.payload;
}
export function endpoint(handler, format="json") {
  return async (req,res) => {
    res.setHeader("Cache-Control","private, no-store");
    res.setHeader("X-Content-Type-Options","nosniff");
    if(req.method!=="POST") {res.setHeader("Allow","POST");return res.status(405).end();}
    try {
      const origin=req.headers.origin;
      // A form targeting an opaque sandboxed iframe can send Origin: null.
      // Only the read-only, signed preview endpoint accepts that origin.
      const isolatedPreview=format==="form" && origin==="null";
      if(origin && !isolatedPreview && origin!=="https://"+req.headers.host && origin!=="http://"+req.headers.host)
        throw new PublicError("Open the builder in its own tab.");
      const type = format==="json" ? "application/json" : "application/x-www-form-urlencoded";
      if(req.headers["content-type"]?.split(";")[0]!==type) throw Error("Unsupported request format.");
      if(Number(req.headers["content-length"] || 0)>180000) throw Error("Request is too large.");
      let body=req.body;
      if(typeof body==="string") body=format==="json"?JSON.parse(body):Object.fromEntries(new URLSearchParams(body));
      if(!body || JSON.stringify(body).length>180000) throw Error("Invalid request body.");
      const result=await handler(body);
      if(format==="json") return res.status(200).json(result);
      res.setHeader("Content-Type","text/html; charset=utf-8");
      res.setHeader("Content-Security-Policy",result.csp);
      return res.status(200).send(result.html);
    } catch(e) {
      const message=e instanceof PublicError ? e.message : "The worker could not finish this request. Please try again.";
      return res.status(e instanceof PublicError ? e.status : 400).json({error:message});
    }
  };
}
export class PublicError extends Error {
  constructor(message,status=400){super(message);this.status=status;}
}
export function requireInput(ok,message){if(!ok)throw new PublicError(message);}
export async function checked(fn) {
  try {return await fn();} catch(e){throw new PublicError(e.message);}
}
