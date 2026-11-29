#!/bin/sh
# Run once inside a fresh Vercel Linux x86-64 sandbox with network access.
# Save the stopped sandbox as a snapshot only after this script succeeds.
set -eu
mkdir -p /vercel/sandbox/worker
cd /vercel/sandbox/worker
mkdir -p bin os
curl -fsSL --retry 2 'https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF/resolve/f86cb2c1fa58255f8052cc32aeede1b7482d436933bb046/qwen2.5-coder-1.5b-instruct-q4_k_m.gguf' -o model.gguf
echo 'cc324af070c2ecbfd324a30884d2f951a7ff756aba85cb811a6ec436933bb046  model.gguf' | sha256sum -c -
curl -fsSL --retry 2 'https://github.com/ggml-org/llama.cpp/releases/download/b12811/llama-b12811-bin-ubuntu-x64.tar.gz' -o /tmp/agentverse-llama.tgz
echo 'd6129b610ad889c80545177a462f49b7960fbddecccdb82a176150a9f0cfede0  /tmp/agentverse-llama.tgz' | sha256sum -c -
tar xzf /tmp/agentverse-llama.tgz -C bin --strip-components=1
npm install --save-exact --no-audit --no-fund puppeteer-core@24.39.0 @sparticuz/chromium@143.0.4
node -e "require('fs').createReadStream('node_modules/@sparticuz/chromium/bin/al2023.tar.br').pipe(require('zlib').createBrotliDecompress()).pipe(process.stdout)" | tar xf - -C os
curl -fsSL --retry 2 'https://deb.debian.org/debian/pool/main/g/gcc-12/libgomp1_12.2.0-14+deb12u1_amd64.deb' -o /tmp/agentverse-gomp.deb
dpkg-deb -x /tmp/agentverse-gomp.deb os
export LD_LIBRARY_PATH="$PWD/os/lib:$PWD/os/usr/lib/x86_64-linux-gnu:$PWD/bin"
export FONTCONFIG_PATH=/tmp/fonts
./bin/llama-completion --version
node --input-type=module -e 'import chromium from "@sparticuz/chromium"; import p from "puppeteer-core"; const b=await p.launch({args:chromium.args,executablePath:await chromium.executablePath(),headless:true}); const page=await b.newPage(); await page.setContent("<p>Readable</p>"); if(await page.$eval("p",el=>el.innerText)!=="Readable") throw Error("Chromium could not render text"); console.log(await b.version()); await b.close()'
