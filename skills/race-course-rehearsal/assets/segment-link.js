/* Embedded in <head> by package_segment.py. No directory listing or stored permissions. */
(function installRaceSegment(part) {
  "use strict";
  const probe = /^#race-check-([a-f0-9]{32})$/.exec(location.hash);
  if (probe && window.parent !== window) {
    window.__raceProbe = true;
    // Local sandboxed frames have opaque origins. Send only public route metadata.
    window.parent.postMessage({type:"race-segment-v1", token:probe[1], tag:part.tag}, "*");
    window.stop();
    return;
  }
  const next = part.next;
  let host = null, panel, label, go, retry, choose, input, hint;
  let controller = null, serial = 0, chosen = null;
  const local = location.protocol === "file:";
  const web = /^https?:$/.test(location.protocol);
  const sibling = next && (local || web) ? new URL(next.name, location.href) : null;
  const marker = next && '<meta name="race-segment" content="' + next.tag + '">';
  const inHeader = text => text.includes(marker) && !/<body\b/i.test(text.split(marker)[0]);

  async function webCheck(signal) {
    const response = await fetch(sibling.href, {
      method:"GET", mode:"same-origin", redirect:"error", cache:"no-store",
      headers:{Range:"bytes=0-2047"}, signal
    });
    const reader = response.body && response.body.getReader();
    try {
      if (response.status === 404 || response.status === 410) return "missing";
      if (response.status !== 200 && response.status !== 206) return "unknown";
      if (response.redirected || !reader) return "unknown";
      if (response.status === 206 && !/^bytes 0-/i.test(response.headers.get("Content-Range") || "")) return "unknown";
      if (!/^text\/html(?:;|$)/i.test(response.headers.get("Content-Type") || "")) return "wrong";
      // A static host may ignore Range or return its home page with HTTP 200.
      const buf = new Uint8Array(2048);
      let count = 0;
      while (count < buf.length) {
        const {done,value} = await reader.read();
        if (done) break;
        const slice = value.subarray(0, buf.length - count);
        buf.set(slice,count);
        count += slice.length;
        if (count >= 512) break;
      }
      return inHeader(new TextDecoder().decode(buf.subarray(0,count))) ? "ready" : "wrong";
    } finally {
      if (reader) reader.cancel().catch(()=>{});
    }
  }

  function fileCheck(signal) {
    return new Promise(resolve => {
      const token = Array.from(crypto.getRandomValues(new Uint8Array(16)), b=>b.toString(16).padStart(2,"0")).join("");
      const frame = document.createElement("iframe");
      frame.hidden = true;
      frame.setAttribute("aria-hidden","true");
      frame.setAttribute("sandbox","allow-scripts");
      frame.referrerPolicy = "no-referrer";
      const finish = result => {
        window.removeEventListener("message", onReply);
        signal.removeEventListener("abort", onAbort);
        frame.remove();
        resolve(result);
      };
      const onReply = event => {
        const data = event.data;
        if (event.source !== frame.contentWindow || event.origin !== "null" ||
            data?.type !== "race-segment-v1" || data.token !== token) return;
        finish(data.tag === next.tag ? "ready" : "wrong");
      };
      const onAbort = () => finish("unknown");
      window.addEventListener("message",onReply);
      signal.addEventListener("abort",onAbort,{once:true});
      // A failed navigation can also fire 'load'. Only a matching reply proves presence.
      frame.src = sibling.href + "#race-check-" + token;
      try { document.body.appendChild(frame); } catch (_) { finish("unknown"); }
    });
  }

  function cancel() {
    ++serial;
    controller?.abort();
    controller = null;
    chosen = null;
  }
  function show(state) {
    const ready = state === "ready", busy = state === "busy";
    const messages = {
      busy:"正在檢查下一段…", ready:"", missing:"尚未找到下一段",
      unknown:web ? "暫時無法確認下一段" : "未偵測到下一段，可手動選檔",
      wrong:"檔案與下一段不符", invalid:"請選擇完整且檔名正確的下一段"
    };
    panel.dataset.state = state;
    label.textContent = messages[state] + (busy || ready ? "" : " · " + next.range);
    label.hidden = ready;
    go.hidden = !ready;
    go.textContent = (chosen ? "開啟所選路段" : "繼續試跑") + "　" + next.range + " →";
    retry.hidden = busy || ready || !sibling;
    choose.hidden = web || busy || ready;
    hint.hidden = choose.hidden;
    input.value = "";
    panel.title = next.name;
  }
  async function check(navigate = false) {
    cancel();
    const id = serial;
    if (!sibling) { show("unknown"); return; }
    show("busy");
    const task = controller = new AbortController();
    const timer = setTimeout(()=>task.abort(), local ? 3000 : 6500);
    let status;
    try {
      status = await (local ? fileCheck(task.signal) : webCheck(task.signal));
    } catch (_) { status = "unknown"; }
    finally { clearTimeout(timer); }
    if (id !== serial || !host) return;
    controller = null;
    if (task.signal.aborted) status = "unknown";
    show(status);
    if (status === "ready" && navigate) {
      try { location.assign(globalThis.RacePrefsURL?.(sibling.href)||sibling.href); } catch (_) { show("unknown"); }
    }
  }
  async function select(file) {
    if (!file || !host) return;
    cancel();
    const id = serial;
    show("busy");
    try {
      if (file.name !== next.name) { show("invalid"); return; }
      const [head,tail] = await Promise.all([file.slice(0,2048).text(),file.slice(-256).text()]);
      if (id !== serial || !host) return;
      if (!inHeader(head) || !tail.trimEnd().endsWith("<!--end:" + next.tag + "-->")) {
        show("invalid"); return;
      }
      chosen = file;
      show("ready");
    } catch (_) { if (id === serial) show("invalid"); }
  }
  function setup() {
    panel = document.createElement("section");
    panel.className = "raceLink";
    panel.setAttribute("aria-label","賽段接續");
    label = document.createElement("span");
    label.setAttribute("role","status");
    panel.appendChild(label);
    if (!next) {
      label.textContent = "已到達全程終點";
      panel.dataset.state = "last";
      return;
    }
    const button = (text, fn) => {
      const b=document.createElement("button");
      b.type="button"; b.textContent=text; b.onclick=fn; b.hidden=true;
      panel.appendChild(b);
      return b;
    };
    go = button("", () => {
      if (!host || go.hidden) return;
      if (!chosen) { check(true); return; }
      const url = URL.createObjectURL(new Blob([chosen],{type:"text/html"}));
      try { location.assign(globalThis.RacePrefsURL?.(url)||url); }
      catch (_) { URL.revokeObjectURL(url); show("invalid"); }
    });
    go.className = "raceGo";
    retry = button("重新檢查",()=>check());
    choose = button("手動選檔",()=>input.click());
    input = document.createElement("input");
    input.type="file"; input.accept=".html,text/html"; input.hidden=true;
    input.onchange=()=>select(input.files?.[0]);
    panel.appendChild(input);
    hint = document.createElement("small");
    hint.textContent = next.name;
    panel.appendChild(hint);
  }
  function sync(target) {
    if (target === host) return;
    cancel();
    panel?.remove();
    host = target;
    if (!host) return;
    if (!panel) setup();
    host.appendChild(panel);
    if (next) check();
  }
  window.addEventListener("pageshow",e=>{if (e.persisted && host && next) check()});
  window.RaceSegment = Object.freeze({sync});
})(__RACE_PART__);
