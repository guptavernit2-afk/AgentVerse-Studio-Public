import { posix } from "node:path";
import { parse, serialize } from "parse5";

const limit = 24000;
async function readUrl(url, max) {
  const res = await fetch(url, { headers: { "User-Agent": "AgentVerse-builder" }, redirect: "error", signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw Error(res.status === 403 || res.status === 429 ? "GitHub's anonymous read quota is busy. Try again later." : "GitHub could not read the public repository or file.");
  let bytes = 0;
  const chunks = [];
  for await (const chunk of res.body) {
    bytes += chunk.length;
    if (bytes > max) throw Error("This repository or file exceeds the hosted builder's size limit.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
function walk(node, fn) {
  fn(node);
  for (const child of node.childNodes || []) walk(child, fn);
}
function attr(node, name) { return node.attrs?.find(a => a.name === name)?.value; }
export function textSelectors(html) {
  const choices=new Set();
  walk(parse(html),node=>{
    if(!node.tagName || !node.childNodes?.some(c=>c.nodeName==="#text" && c.value.trim()))return;
    if(["script","style","title","head","template","noscript","option"].includes(node.tagName))return;
    choices.add(node.tagName);
    const id=attr(node,"id");
    if(id && /^[a-z_][\w-]*$/i.test(id))choices.add("#"+id);
    for(const cls of (attr(node,"class") || "").split(/\s+/))if(/^[a-z_][\w-]*$/i.test(cls))choices.add("."+cls);
  });
  return [...choices].slice(0,100);
}
function references(html, entry) {
  const doc = parse(html), refs = [];
  walk(doc, node => {
    const script = node.tagName === "script" && attr(node, "src");
    const style = node.tagName === "link" && attr(node, "rel")?.toLowerCase() === "stylesheet" && attr(node, "href");
    if (!script && !style) return;
    const file = script || style;
    if (!/^[a-z\d_./-]+\.(css|js)(?:\?[\w.=-]*)?$/i.test(file) || file.startsWith("//") || attr(node,"type") === "module")
      throw Error("This version supports plain HTML with local CSS and classic JavaScript. External packages and module builds need a different runner.");
    const relative = file.split("?")[0];
    const path = posix.normalize(relative.startsWith("/") ? relative.slice(1) : posix.join(posix.dirname(entry),relative));
    if (path.startsWith("../") || path.startsWith("/")) throw Error("Invalid asset path.");
    refs.push({node, path, script: Boolean(script)});
  });
  return {doc,refs};
}
export async function inspectRepo(url, entry = "index.html", revision) {
  const match = /^https:\/\/github\.com\/([a-z\d-]+)\/([a-z\d_.-]+?)\/?$/i.exec(String(url).trim());
  if (!match) throw Error("Enter a public github.com owner/repository URL.");
  const slug = match[1] + "/" + match[2].replace(/\.git$/i,"");
  if (!/^[a-z\d_-][a-z\d_./-]*\.html?$/i.test(entry) || entry.includes("..") || entry.includes("//") || entry.length>150)
    throw Error("Enter a repository-relative HTML entry such as index.html.");
  const api = "https://api.github.com/repos/" + slug;
  const head = revision || JSON.parse(await readUrl(api + "/commits/HEAD", 350000)).sha;
  if (!/^[a-f0-9]{40}$/.test(head)) throw Error("A committed public repository is required.");
  const tree = JSON.parse(await readUrl(api + "/git/trees/" + head + "?recursive=1", 700000));
  if (tree.truncated) throw Error("Repository tree is too large for this release.");
  const files = Object.create(null);
  async function load(path) {
    const obj = tree.tree.find(f => f.path === path);
    if (!obj || !["100644","100755"].includes(obj.mode) || obj.size > limit) throw Error("Missing, linked or oversized page asset: " + path);
    files[path] = (await readUrl("https://raw.githubusercontent.com/"+slug+"/"+head+"/"+path.split("/").map(encodeURIComponent).join("/"),limit)).toString("utf8");
  }
  const exists = tree.tree.some(f => f.path === entry);
  if (exists) await load(entry);
  else {
    if (tree.tree.some(f => f.type === "blob" && !/^(README(?:\.\w+)?|LICEN[CS]E(?:\.\w+)?|\.gitignore)$/i.test(f.path)))
      throw Error("The HTML entry was not found. Point to the existing page, or use a starter repo containing a README.");
    files[entry]="";
  }
  const paths = [...new Set(references(files[entry],entry).refs.map(r=>r.path))];
  if(paths.length>8) throw Error("Use a page with at most eight linked scripts and styles.");
  await Promise.all(paths.map(load));
  if(Object.values(files).join("").length>40000) throw Error("The page and its assets exceed the small-app limit.");
  return {slug,head,entry,files,exists};
}
export const previewCsp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'; connect-src 'none'; frame-src 'none'; object-src 'none'";
export function previewHtml(repo, files) {
  const {doc,refs}=references(files[repo.entry],repo.entry);
  for(const {node,path,script} of refs) {
    if(!Object.hasOwn(files,path)) throw Error("The edit introduced an unavailable asset: "+path);
    node.tagName=node.nodeName=script?"script":"style";node.attrs=[];
    const tag=node.tagName;
    node.childNodes=[{nodeName:"#text",value:files[path].replace(new RegExp("</"+tag,"gi"),"<\\/"+tag),parentNode:node}];
  }
  let head;
  walk(doc,node=>{
    if(node.tagName==="meta" && attr(node,"http-equiv") || node.tagName==="base") node.attrs=[];
    if(node.tagName==="head") head=node;
  });
  head.childNodes.unshift({nodeName:"meta",tagName:"meta",namespaceURI:"http://www.w3.org/1999/xhtml",attrs:[{name:"http-equiv",value:"Content-Security-Policy"},{name:"content",value:previewCsp}],childNodes:[],parentNode:head});
  return serialize(doc);
}
